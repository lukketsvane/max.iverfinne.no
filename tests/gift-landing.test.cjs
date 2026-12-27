'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { plot } = require('./game-harness.cjs');
const { enter } = require('./light-trail-walker.cjs');
const { follow, DT } = require('./guide-walker.cjs');

function offer(world, offset, classId = 'bulwark', seed = 1281637085) {
  const { h, g, L, S } = enter(world, { seed, classId });
  const x = g.levelOriginX(world) + offset, y = g.surfaceY(x);
  Object.assign(g.P, { x, y, grounded: true, wet: false, st: 'free', vx: 0, vy: 0, platform: null });
  Object.assign(g, { IW: 146, IH: 195, camX: x - 73, camY: y - 134, tSec: 11,
    runLoot: [], runEncounters: [], floatKrek: [], gardenRaidT: 18, gardenWave: 1,
    gardenPlots: [plot({ x, id: 1, moisture: .9 })] });
  g.growGuideMap();
  g.dropRaidReward();
  g.updateRunDirector(DT);
  assert.equal(g.runLoot.length, 3);
  return { h, g, L, S };
}

function reach(g, gift) {
  return follow(g, () => {
    g.updateRunDirector(DT);
    if (g.runLoot.length) return { x: gift.x, y: gift.y + 38, jump: true };
  });
}

test('a hop out of the short starting patch in Garden 9 leaves all three choices for the landing', () => {
  for (const classId of ['mech', 'runner', 'bulwark', 'herbalist', 'polge', 'sligo']) {
    const { h, g } = offer(9, 0, classId), dew = g.runLoot.find(q => q.type === 'dew');
    assert.ok(g.runLoot.every(q => !q.choiceArmed));
    const near = g.levelGuideObjective();
    assert.equal(near.id, 'choice');
    assert.ok(near.step && near.step.y < near.step.fy, 'the guide sees the raised lip');
    const x = (near.target.x - g.camX) * 960 / g.IW, y = (near.target.y - 2 - g.camY) * 540 / g.IH;
    h.pointer('pointerdown', x, y); h.pointer('pointerup', x, y);
    g.tSec += 2.5;
    assert.equal(g.levelGuideObjective().text, 'JUMP LEFT');
    const t = reach(g, dew);
    assert.equal(typeof t, 'number', classId);
    assert.equal(g.rogueRun.traits.dew, 1, classId);
    assert.equal(g.rogueRun.traits.feathers + g.rogueRun.traits.embers, 0);
  }
});

test('the guide uses the pool crossing, avoids the underside of a shelf and accepts landings on steps', () => {
  for (const [world, offset, type] of [[5, 325, 'dew'], [7, 835, 'embers'], [7, 852, 'dew'], [10, 232, 'embers']]) {
    const { g } = offer(world, offset, 'bulwark', 1);
    const gift = g.runLoot.find(q => q.type === type);
    if (world === 5) assert.ok(gift.x < g.P.x, 'walk away from the cliff, towards the nearer crossing');
    const time = reach(g, gift);
    assert.ok(time < 12, 'reached garden ' + world + ' gift in ' + time);
    assert.equal(g.rogueRun.traits[type], 1);
    assert.equal(g.runLoot.length, 0);
  }
});

test('a ladder shorter than the gift height leaves the jump input free for any choice', () => {
  for (const type of ['feathers', 'dew', 'embers']) {
    const { g, L } = offer(5, 631, 'bulwark', 1);
    const ladder = L.ladders.find(q => Math.abs(q.x - g.P.x) <= 8 && q.bottom === g.P.y);
    assert.ok(ladder && ladder.bottom - ladder.top < 38);
    const gift = g.runLoot.find(q => q.type === type);
    assert.ok(Math.abs(gift.x - ladder.x) > 12);
    assert.ok(reach(g, gift) < 5);
    assert.equal(g.rogueRun.traits[type], 1);
  }
});

test('narrow banks, water and room edges lead to three dry, separated and reachable jump sites', () => {
  for (const [world, offset] of [[4, 226], [5, 138], [5, 308], [7, 818], [9, -506], [9, 548],
    [10, -776], [10, 278], [11, 243], [12, -112], [13, 249], [15, 949], [17, 106], [18, -46]]) {
    const { g, L, S } = offer(world, offset);
    const xs = g.runLoot.map(q => q.x).sort((a, b) => a - b);
    assert.ok(xs[1] - xs[0] >= 28 && xs[2] - xs[1] >= 28, String(world));
    for (const q of g.runLoot) {
      const floor = q.y + 38;
      assert.ok(!S.inRock(L, q.x, q.y) && !g.playerWetAt(q.x, floor));
      assert.ok(floor <= g.bodyFloorY(q.x, floor) + 1, 'no ledge buried under the scene');
      assert.ok(g.guideWay(q.x, floor), 'no isolated shelf in garden ' + world);
    }
    if (g.runLoot.every(q => Math.abs(q.x - g.P.x) > g.IW / 2)) {
      const cue = g.levelGuideObjective();
      assert.equal(cue.id, 'choice');
      assert.ok(g.guideArrow(cue, 15), 'the next landing is signposted even with every gift offscreen');
      g.gardenRaidT = 2;
      assert.equal(g.levelGuideObjective().id, 'warning');
    }
  }
});
