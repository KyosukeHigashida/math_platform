import assert from "node:assert/strict";
import { categories, entities } from "../assets/examples/school/model.js";
import * as puzzle from "../assets/examples/slide-puzzle/model.js";
import * as robot from "../assets/examples/robot-space/model.js";
for (const [key, count] of Object.entries({
  students: 6,
  teachers: 3,
  subjects: 4,
  rooms: 5,
})) {
  assert.equal(entities(key).length, count);
  assert.equal(new Set(entities(key)).size, count);
}
assert.equal(new Set(Object.keys(categories).flatMap(entities)).size, 18);
const states = puzzle.permutations();
assert.equal(states.length, 24);
assert.equal(new Set(states.map(puzzle.key)).size, 24);
const reachable = puzzle.reachable();
assert.equal(reachable.size, 12);
assert.equal(puzzle.edges().length, 24);
for (const state of states) {
  assert.equal(puzzle.legalMoves(state).length, 2);
  for (const index of puzzle.legalMoves(state)) {
    const next = puzzle.move(state, index);
    assert.deepEqual(puzzle.move(next, state.indexOf(0)), state);
  }
  assert.deepEqual(puzzle.move(state, state.indexOf(0)), state);
}
assert.equal(
  puzzle.reachable(states.find((s) => !reachable.has(puzzle.key(s)))).size,
  12,
);
assert(robot.isAllowed(robot.initial));
assert(!robot.isAllowed({ x: 0.4, y: 1, r: 0.4 }));
assert(robot.isAllowed({ x: 0.40001, y: 1, r: 0.4 }));
assert(!robot.isAllowed({ x: 1.4, y: 2, r: 0.4 }));
assert(robot.isAllowed({ x: 1.39999, y: 2, r: 0.4 }));
const o = robot.obstacles[0];
assert(
  !robot.isAllowed({
    x: o.x - 0.4 / Math.sqrt(2),
    y: o.y - 0.4 / Math.sqrt(2),
    r: 0.4,
  }),
);
assert(
  robot.isAllowed({
    x: o.x - 0.401 / Math.sqrt(2),
    y: o.y - 0.401 / Math.sqrt(2),
    r: 0.4,
  }),
);
for (let x = 0; x <= 6; x += 0.1)
  for (let y = 0; y <= 5; y += 0.1)
    for (let r = 0.1; r < 0.8; r += 0.1) {
      if (robot.isAllowed({ x, y, r: r + 0.1 }))
        assert(robot.isAllowed({ x, y, r }));
    }
for (const r of [0.1, 0.4, 0.8])
  for (const [i, box] of robot.forbiddenGeometry(r).rounded.entries()) {
    assert.equal(box.radius, r);
    assert.equal(box.width, robot.obstacles[i].width + 2 * r);
  }
console.log(
  "PASS school identities; puzzle 24 states/two reversible 12-cycles; robot contact/corners/monotonicity.",
);
import * as railway from "../assets/examples/railway/model.js";
import * as hanoi from "../assets/examples/hanoi/model.js";
import { position } from "../assets/examples/hanoi/view.js";
import { colors, groups } from "../assets/examples/color-classes/model.js";
import { motions, sample } from "../assets/examples/motion-functions/model.js";
assert.deepEqual(railway.edges, ["AB", "BC", "CD", "DE", "FC", "CG"]);
assert.equal(railway.stations.length, 7);
for (const edge of railway.edges)
  assert([...edge].every((id) => railway.stations.includes(id)));
for (const n of [1, 2, 3]) {
  const all = hanoi.states(n);
  assert.equal(all.length, 3 ** n);
  assert.equal(hanoi.edges(n).length, (3 ** (n + 1) - 3) / 2);
  assert.equal(
    new Set(all.map((s) => position(s).join(","))).size,
    all.length,
    "drawing positions must be distinct",
  );
  const seen = new Set(),
    pending = [Array(n).fill(0)];
  for (let i = 0; i < pending.length; i++) {
    const s = pending[i];
    if (seen.has(hanoi.key(s))) continue;
    seen.add(hanoi.key(s));
    for (const t of hanoi.moves(s)) {
      const changed = s
        .map((p, j) => (p !== t[j] ? j : -1))
        .filter((j) => j >= 0);
      assert.equal(changed.length, 1);
      const disk = changed[0];
      assert(!s.slice(0, disk).includes(s[disk]));
      assert(!s.slice(0, disk).includes(t[disk]));
      assert(hanoi.moves(t).some((u) => hanoi.key(u) === hanoi.key(s)));
      pending.push(t);
    }
  }
  assert.equal(seen.size, 3 ** n);
  assert.equal(
    hanoi.shortestDistance(Array(n).fill(0), Array(n).fill(2)),
    2 ** n - 1,
  );
}
for (const precise of [true, false]) {
  const partition = groups(precise);
  const flat = partition.flatMap((g) => g.ids);
  assert.equal(new Set(flat).size, 5);
  assert.deepEqual(
    flat.slice().sort(),
    colors.map((c) => c.id),
  );
  assert.equal(partition.length, precise ? 5 : 3);
}
assert.deepEqual(
  groups(false).map((g) => g.ids),
  [["a", "b"], ["c", "d"], ["e"]],
);
for (const m of motions) {
  assert.equal(m.value(0), 0);
  assert.equal(sample(m).length, 81);
  assert(sample(m).every(([t, x]) => t >= 0 && t <= 1 && x >= 0 && x <= 1));
}
assert.equal(motions[2].value(0.5), 1);
assert.equal(motions[2].value(0.8), 1);
assert.equal(motions[3].value(1), 0);
assert.equal(motions[3].value(0.5), 1);
console.log(
  "PASS railway edges; Hanoi 3^n states/legal edges/connectivity/shortest paths/distinct layout; partitions; motion functions.",
);
