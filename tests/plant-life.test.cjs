const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const plant = (g, dx, more) => ({ id: 1, x: g.P.x + dx, kind: 3, growth: 1.2, moisture: .6, health: 1, pulse: 0, hit: 0, age: 30, dead: 0, seed: 5, ...more });

test('a sick plant turns brown step by step and stays as bright as it was', () => {
  const g = loadGame().game, green = [70, 132, 74], bright = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
  assert.deepEqual([1, .9, .7, .5, .2, 0].map(g.sickLevel), [0, 0, 1, 2, 3, 3]);
  assert.deepEqual([...g.sickColour(...green, 0)], green);
  const steps = [1, 2, 3].map(level => [...g.sickColour(...green, level)]);
  for (const [i, c] of steps.entries()) {
    assert.ok(c[0] - c[1] > (i ? steps[i - 1] : green)[0] - (i ? steps[i - 1] : green)[1], `redder than before: ${c}`);
    assert.ok(Math.abs(bright(c) - bright(green)) < 24, `${bright(c)} against ${bright(green)}`);
  }
  assert.ok(steps[2][0] > steps[2][1] && steps[2][1] > steps[2][2], `brown in the end: ${steps[2]}`);
});

test('a plant bends with whoever brushes past and away from a blast, then stands still again', () => {
  const g = loadGame({ __randomSeed: 42 }).game; g.resetRogueRun('test', { classId: 'mech' }); g.floatKrek.length = g.booms.length = 0;
  const p = plant(g, 2), soil = g.surfaceY(p.x), push = () => g.plantPush(p, soil, 50); Object.assign(g.P, { y: soil, vx: 0 });
  assert.equal(push(), 0, 'nobody moves'); g.P.vx = 80; assert.ok(push() > 1.5); g.P.vx = -80; assert.ok(push() < -1.5);
  g.P.y = soil - 80; assert.equal(push(), 0, 'over its top'); g.P.y = soil; g.P.x += 40; assert.equal(push(), 0, 'too far');
  g.booms.push({ x: p.x + 20, y: soil - 4, t: 0, radius: 22 }); assert.ok(push() < -3); g.booms[0].x = p.x - 20; assert.ok(push() > 3);
  g.booms[0].t = 1.4; assert.ok(Math.abs(push()) < .2); g.booms[0] = { x: p.x + 20, y: soil - 4, t: 0, poof: true }; assert.equal(push(), 0);
});

test('bending is only drawn: what climbs, bites or aims at a plant finds it where it was', () => {
  const { game: g } = loadGame({ __randomSeed: 42 }); g.resetRogueRun('test', { classId: 'mech' });
  const p = plant(g, 2), dying = plant(g, 30, { id: 2, dead: 7.6, health: 0 }); g.P.vx = 80;
  g.booms.push({ x: p.x + 12, y: g.surfaceY(p.x) - 4, t: 0, radius: 22 }); Object.assign(g, { camX: g.P.x - 60, camY: g.surfaceY(p.x) - 120, IW: 130, IH: 173 });
  const before = g.plantLean(p, 40, 3);
  for (const plots of [[p], [dying]]) { g.gardenPlots = plots; g.drawGardenPlots(3); assert.equal(g.plantLean(p, 40, 3), before); }
});
