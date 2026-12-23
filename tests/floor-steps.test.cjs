'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const dt = 1 / 60;

function enter(stage, classId) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('test', { classId });
  g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null; g.started = false;
  return { h, g, L: g.stageLayout(), S: h.window.MaxStageLayout };
}

// Neighbouring ledges whose tops differ by 1–6 px, walked from the lower one onto the higher one.
function smallSteps({ g, L, S }) {
  const found = [], ps = L.platforms.filter(p => p.id !== 'base' && !/^room/.test(p.id));
  for (const from of ps) for (const to of ps) for (const dir of [1, -1]) {
    const rise = from.y - to.y, gap = dir > 0 ? to.x - (from.x + from.w) : from.x - (to.x + to.w);
    if (from === to || to.solid || rise < 1 || rise > 6 || gap > 5 || gap < -4) continue;
    const edge = dir > 0 ? from.x + from.w : from.x, x = edge - dir * Math.min(10, from.w / 2);
    if (S.solid(L, x, from.y, x, from.y) || S.solid(L, edge + dir * 8, to.y, edge + dir * 8, to.y) || from.y > g.surfaceY(x) - 4) continue;
    found.push({ from, to, dir, edge, x });
  }
  return found;
}

test('a painted floor that rises a few pixels carries every walking gardener onward', () => {
  const steps = { 2: 0, 3: 0, 4: 0, 7: 0, 8: 0, 10: 0, 12: 0 };
  for (const classId of ['mech', 'herbalist', 'runner']) for (const stage of Object.keys(steps).map(Number)) {
    const room = enter(stage, classId), { h, g } = room;
    for (const { from, to, dir, edge, x } of smallSteps(room)) {
      Object.assign(g.P, { x, y: from.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: from.id });
      const where = `garden ${stage}, ${classId}: ${from.id} to ${to.id}`;
      for (let t = 0; t < .7 && dir * (g.P.x - edge) < Math.min(12, to.w / 2); t += dt) {
        h.advance(dt * 1000); g.updatePlayer(dt, { axis: dir, top: 48 });
        assert.ok(g.P.y <= from.y + 1e-6, `${where} drops the gardener through the floor`);
      }
      assert.ok(g.P.grounded && g.P.y <= to.y + 1e-6, `${where} leaves the gardener on the higher ledge`);
      steps[stage]++;
    }
  }
  for (const [stage, count] of Object.entries(steps)) assert.ok(count > 0, `garden ${stage} still has a floor that rises in small steps`);
});

test('a gardener who stops at the very edge of a rock block can jump or falls off, never hangs in between', () => {
  for (const classId of ['mech', 'herbalist', 'runner']) {
    const { h, g, L, S } = enter(5, classId), stops = [];
    for (const p of L.platforms.filter(p => p.solid && p.h > 20 && !/^room/.test(p.id))) for (const dir of [-1, 1]) for (let past = 2.5; past < 5; past += .25) {
      const edge = dir > 0 ? p.x + p.w : p.x, x = edge + dir * past, below = Math.min(g.surfaceY(edge + dir * 8), ...L.platforms.filter(q => q !== p && x > q.x - 4 && x < q.x + q.w + 4 && q.y > p.y - 1).map(q => q.y));
      if (g.surfaceY(edge) < p.y || below < p.y + 12 || S.solid(L, x, p.y, x, p.y)) continue;
      Object.assign(g.P, { x, y: p.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: 0, ladderId: null, platform: p.id });
      for (let t = 0; t < .5; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: 0, top: 48 }); }
      assert.ok(g.P.grounded || g.P.y > p.y + 6, `${classId} hangs ${past} px past the edge of ${p.id}`);
      stops.push(p.id);
    }
    assert.ok(stops.length > 10, 'the depot has free block edges to stop on');
  }
});
