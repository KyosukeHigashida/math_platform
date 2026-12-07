import assert from "node:assert/strict";
import { Storage } from "../studio/storage.js";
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
