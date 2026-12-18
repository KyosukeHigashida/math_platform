import assert from "node:assert/strict";
import { Storage } from "../studio/storage.js";
import { ReviewStorage, sampleName } from "../studio/review-storage.js";
let doc = { version: 2, blocks: [] },
  notifications = [],
  writes = [],
  release;
const storage = new Storage(
  () => doc,
  (...args) => notifications.push(args),
);
storage.adopt("a.json", "r0", "a.json");
storage.request = async (url, options) => {
  const body = JSON.parse(options.body);
  writes.push(body);
  if (writes.length === 1) await new Promise((resolve) => (release = resolve));
  return { revision: "r" + writes.length, path: "a.json" };
};
storage.edited();
const saving = storage.save();
doc = { version: 2, blocks: [{ id: "new" }] };
storage.edited();
assert(storage.dirty);
release();
await saving;
assert.equal(writes.length, 2);
assert.equal(writes[1].revision, "r1");
assert.equal(writes[1].document.blocks[0].id, "new");
assert(!storage.dirty);
assert.equal(notifications.at(-1)[0], "保存済み");
storage.composing = true;
storage.edited();
await storage.save();
assert(storage.dirty);
assert.equal(writes.length, 2);
storage.composing = false;
storage.request = async () => {
  throw Object.assign(Error("offline"), { status: 500 });
};
await storage.save();
assert(storage.dirty);
assert.equal(notifications.at(-1)[0], "保存失敗");
const oldName = storage.name;
await storage.saveAs("existing.json");
assert.equal(storage.name, oldName);
assert(storage.dirty);
storage.request = async () => {
  throw Object.assign(Error("conflict"), { status: 409 });
};
await storage.save();
assert(storage.conflict);
assert.equal(notifications.at(-1)[0], "競合");
clearTimeout(storage.timer);
console.log(
  "PASS save serialization, later edit remains dirty, composition pause, failure, save-as failure, conflict",
);

// Several save-as calls can be waiting for the same in-flight save.
{
  const requests = [];
  const draft = { version: 2, blocks: [] };
  const store = new Storage(() => draft, () => {});
  store.adopt("old.json", "r0", "old.json");
  store.request = (url, options) => {
    const { promise, resolve, reject } = Promise.withResolvers();
    requests.push({ url, ...JSON.parse(options.body), resolve, reject });
    return promise;
  };
  store.edited();
  const saving = store.save();
  const existing = store.saveAs("existing.json");
  const copy = store.saveAs("copy.json");
  assert.equal(requests.length, 1);
  requests[0].resolve({ revision: "r1", path: "old.json" });
  await saving;
  assert.equal(requests.length, 2);
  assert.equal(requests[1].url, "/api/drafts/existing.json");
  assert.equal(requests[1].revision, null);
  draft.blocks.push({ id: "during-first" });
  store.edited();
  requests[1].reject(Object.assign(Error("occupied"), { status: 409 }));
  assert.equal(await existing, false);
  assert.equal(store.name, "old.json");
  assert.equal(store.revision, "r1");
  assert(store.busy && store.dirty && !store.conflict);
  assert.equal(requests.length, 3);
  assert.equal(requests[2].url, "/api/drafts/copy.json");
  assert.equal(requests[2].revision, null);
  assert.deepEqual(requests[2].document, draft);
  draft.blocks.push({ id: "during-second" });
  store.edited();
  requests[2].resolve({ revision: "copy1", path: "copy.json" });
  assert.equal(await copy, true);
  assert.equal(store.busy, null);
  assert.equal(store.name, "copy.json");
  assert(store.dirty);
  const flush = store.save();
  assert.equal(requests[3].url, "/api/drafts/copy.json");
  assert.equal(requests[3].revision, "copy1");
  assert.deepEqual(requests[3].document, draft);
  requests[3].resolve({ revision: "copy2", path: "copy.json" });
  await flush;
  assert(!store.dirty);
  console.log("PASS ordered save-as, recovery after collision, later edit saved to new draft");
}

{
  const fetch = globalThis.fetch;
  const sample = { version: 2, blocks: [] };
  globalThis.fetch = async () => Response.json(sample);
  try {
    const store = new ReviewStorage(() => sample, () => {});
    const initial = await store.load(sampleName);
    store.adopt(sampleName, initial.revision, initial.path);
    await assert.rejects(store.backup(sampleName));
    for (let i = 1; i <= 3; i++) {
      const previous = await store.load(sampleName);
      sample.blocks.push({ id: String(i) });
      store.edited();
      await store.save();
      assert.deepEqual(await store.backup(sampleName), previous);
      assert.deepEqual((await store.load(sampleName)).document, sample);
    }
    console.log("PASS review storage restores the immediately preceding version");
  } finally {
    globalThis.fetch = fetch;
  }
}
