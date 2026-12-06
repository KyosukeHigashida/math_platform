import assert from 'node:assert/strict';
import {categories,entities} from '../assets/examples/school/model.js';
import * as puzzle from '../assets/examples/slide-puzzle/model.js';
import * as robot from '../assets/examples/robot-space/model.js';
for(const [key,count] of Object.entries({students:6,teachers:3,subjects:4,rooms:5})){assert.equal(entities(key).length,count);assert.equal(new Set(entities(key)).size,count);}
assert.equal(new Set(Object.keys(categories).flatMap(entities)).size,18);
const states=puzzle.permutations();assert.equal(states.length,24);assert.equal(new Set(states.map(puzzle.key)).size,24);
const reachable=puzzle.reachable();assert.equal(reachable.size,12);assert.equal(puzzle.edges().length,24);
for(const state of states){assert.equal(puzzle.legalMoves(state).length,2);for(const index of puzzle.legalMoves(state)){const next=puzzle.move(state,index);assert.deepEqual(puzzle.move(next,state.indexOf(0)),state);}assert.deepEqual(puzzle.move(state,state.indexOf(0)),state);}
assert.equal(puzzle.reachable(states.find(s=>!reachable.has(puzzle.key(s)))).size,12);
assert(robot.isAllowed(robot.initial));assert(!robot.isAllowed({x:.4,y:1,r:.4}));assert(robot.isAllowed({x:.40001,y:1,r:.4}));
assert(!robot.isAllowed({x:1.4,y:2,r:.4}));assert(robot.isAllowed({x:1.39999,y:2,r:.4}));
const o=robot.obstacles[0];assert(!robot.isAllowed({x:o.x-.4/Math.sqrt(2),y:o.y-.4/Math.sqrt(2),r:.4}));
assert(robot.isAllowed({x:o.x-.401/Math.sqrt(2),y:o.y-.401/Math.sqrt(2),r:.4}));
for(let x=0;x<=6;x+=.1)for(let y=0;y<=5;y+=.1)for(let r=.1;r<.8;r+=.1){if(robot.isAllowed({x,y,r:r+.1}))assert(robot.isAllowed({x,y,r}));}
for(const r of [.1,.4,.8])for(const [i,box] of robot.forbiddenGeometry(r).rounded.entries()){assert.equal(box.radius,r);assert.equal(box.width,robot.obstacles[i].width+2*r);}
console.log('PASS school identities; puzzle 24 states/two reversible 12-cycles; robot contact/corners/monotonicity.');
