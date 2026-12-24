const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

test('the floor under a point is the first ledge or block below it, else the soil', () => {
  const g = loadGame({ __randomSeed: 42 }).game; g.resetRogueRun('test', { classId: 'mech' });
  const x = Math.round(g.P.x), soil = g.bodyFloorY(x, g.P.y);
  Object.assign(g.stageLayout(), { platforms: [{ id: 'high', x: x - 20, y: soil - 90, w: 40, depth: 6 }, { id: 'low', x: x - 20, y: soil - 40, w: 40, depth: 6 }, { id: 'rock', x: x + 60, y: soil - 30, w: 30, h: 30, solid: true, depth: 6 }] });
  assert.equal(g.floorUnder(x, soil - 120), soil - 90);
  assert.equal(g.floorUnder(x, soil - 90), soil - 90, 'feet on a ledge stand on it');
  assert.equal(g.floorUnder(x, soil - 89), soil - 40, 'below its top the next one counts');
  assert.equal(g.floorUnder(x, soil - 10), soil); assert.equal(g.floorUnder(x + 40, soil - 120), g.bodyFloorY(x + 40, soil - 120));
  assert.equal(g.floorUnder(x + 75, soil - 60), soil - 30, 'the top of a block');
});

test('every garden has a light, a middle and a dark colour of its ground', () => {
  const g = loadGame({ __randomSeed: 42 }).game, seen = new Set(), lum = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).reduce((a, v, i) => a + v * [.3, .59, .11][i], 0);
  g.resetRogueRun('test', { classId: 'mech' });
  for (let world = 1; world <= 20; world++) {
    g.rogueRun.world = world; const [light, mid, dark] = g.groundInk();
    assert.ok(lum(light) > lum(mid) && lum(mid) > lum(dark), `garden ${world}`); seen.add(light);
  }
  assert.equal(seen.size, 20);
});
