import assert from "node:assert/strict";
import { migrate } from "../studio/model.js";
const old = {
  version: 1,
  blocks: [
    { id: "a", type: "paragraph", text: String.raw`集合 \(A\) と **強調**` },
  ],
  triggers: [],
};
const original = JSON.stringify(old);
const doc = migrate(old);
assert.equal(JSON.stringify(old), original);
assert.equal(doc.version, 2);
assert.deepEqual(doc.blocks[0].content, [
  { type: "text", text: "集合 " },
  { type: "math", text: "A" },
  { type: "text", text: " と " },
  { type: "strong", text: "強調" },
]);
assert.deepEqual(migrate(doc), doc);
assert.throws(() =>
  migrate({
    version: 2,
    blocks: [
      {
        id: "a",
        type: "paragraph",
        content: [{ type: "trigger", text: "unknown" }],
      },
    ],
  }),
);
console.log("PASS non-destructive v1 migration and unsupported node rejection");

const legacyRows = {
  version: 2,
  blocks: [
    { id: "left", type: "image", layout: "third" },
    { id: "right", type: "interactive", layout: "two-thirds" },
    { id: "separate", type: "reservation", layout: "third" },
  ],
};
const { layoutPositions } = await import("../studio/model.js");
const paired = migrate(legacyRows);
assert.equal(legacyRows.blocks[0].rowId, undefined);
assert.deepEqual(
  layoutPositions(paired.blocks).map(({ row }) => row),
  [1, 1, 2],
);
const unrelated = { id: "new", type: "image", layout: "third", rowId: "" };
assert.deepEqual(
  layoutPositions([paired.blocks[0], unrelated, paired.blocks[1]]).map(
    ({ row }) => row,
  ),
  [1, 2, 3],
);
