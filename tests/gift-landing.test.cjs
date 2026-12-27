'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { plot } = require('./game-harness.cjs');
const { enter } = require('./light-trail-walker.cjs');
const { follow, DT } = require('./guide-walker.cjs');

function offer(world, offset, classId = 'bulwark', seed = 1281637085, plantOffset = offset) {
  const { h, g, L, S } = enter(world, { seed, classId });
  const origin = g.levelOriginX(world), x = origin + offset, y = g.surfaceY(x);
  Object.assign(g.P, { x, y, grounded: true, wet: false, st: 'free', vx: 0, vy: 0, platform: null });
  Object.assign(g, { IW: 146, IH: 195, camX: x - 73, camY: y - 134, tSec: 11,
    runLoot: [], runEncounters: [], floatKrek: [], gardenRaidT: 18, gardenWave: 1,
    gardenPlots: [plot({ x: origin + plantOffset, id: 1, moisture: .9 })] });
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

function acrossGardenTwo() {
  const { g, L } = enter(2, { seed: 1281637085 });
  const home = g.P.x, x = home + 1026;
  const shelf = L.platforms.find(p => p.x <= x && x < p.x + p.w && p.y === -111);
  assert.ok(shelf);
  g.runLoot = [];
  g.gardenPlots = [plot({ id: 1, x: home, growth: 1, moisture: .9 })];
  g.gardenRaidT = 15;
  return { g, home, x, shelf };
}

test('walking out to the far platforms of garden 2 keeps the plant, wave choice and light trail in the guide', () => {
  const { g, home, x, shelf } = acrossGardenTwo();
  assert.ok(follow(g, { x, y: shelf.y }) < 35);
  assert.ok(g.P.x - home > 999 && g.P.grounded);
  assert.equal(g.levelGuideObjective().id, 'prepare', 'the plot is still alive across the garden');
  const group = { n: 0, i: 0 };
  assert.equal(g.waveKrek(g.WAVES.thieves, group, -1, false).x, home - 110, 'thieves visit the plant');
  assert.equal(g.waveKrek(g.WAVES.divers, group, -1, false).x, g.P.x - 110, 'divers still visit the player');

  Object.assign(g, { gardenWave: 1, gardenRaidActive: true, floatKrek: [], IW: 146, IH: 195 });
  g.rogueRun.raidRemaining = 0;
  g.updateGardenFun(DT);
  g.updateRunDirector(DT);
  const gifts = g.runLoot.filter(q => q.choiceGroup);
  assert.equal(gifts.length, 3);
  assert.ok(gifts.every(q => q.home === home && Math.abs(q.x - g.P.x) < 70));
  assert.equal(g.levelGuideObjective().id, 'choice');
  assert.ok(reach(g, gifts.find(q => q.type === 'embers')) < 5);
  assert.equal(g.rogueRun.traits.embers, 1);
  assert.equal(g.levelGuideObjective().id, 'firefly');
  assert.equal(g.rogueRun.firefly.home, home);
});

test('a distant co-op gardener gets a personal choice even when only the host is near the plant', () => {
  const { g, home, x, shelf } = acrossGardenTwo();
  const guest = { id: 'guest', avatar: { x, y: shelf.y, world: 2, grounded: true, platform: shelf.id } };
  g.coop = { me: 'host', host: true, members: { host: { id: 'host' }, guest } };
  g.gardenPlots.push(plot({ id: 2, x: x - 30, dead: 1 }));
  g.gardenWave = 1;
  g.dropRaidReward();
  g.dropRaidReward();
  for (const [owner, at] of [['host', home], ['guest', x]]) {
    const gifts = g.runLoot.filter(q => q.owner === owner);
    assert.equal(gifts.length, 3, owner);
    assert.ok(gifts.every(q => q.home === home && Math.abs(q.x - at) < 70));
  }
});

test('a narrow bank across the garden offers nearby gifts and keeps the lights tied to the plant', () => {
  for (const type of ['feathers', 'dew', 'embers']) {
    const { g } = offer(5, 868, 'bulwark', 1281637085, -168);
    const home = g.gardenPlots[0].x;
    assert.equal(g.P.x - home, 1036);
    assert.ok(g.runLoot.every(q => q.approach && Math.abs(q.x - g.P.x) < 100));
    assert.ok(reach(g, g.runLoot.find(q => q.type === type)) < 6);
    assert.equal(g.rogueRun.traits[type], 1);
    assert.equal(g.rogueRun.firefly.home, home);
  }
});

function ledgeOffer(world, id) {
  const { g, L } = enter(world, { seed: 1281637085 });
  const room = L.platforms.find(p => p.id === id);
  g.gardenPlots = [plot({ id: 1, x: g.P.x, moisture: .9 })];
  Object.assign(g.P, { x: room.x + room.w / 2, y: room.y, platform: room.id });
  Object.assign(g, { gardenRaidT: 15, gardenWave: 1, runLoot: [] });
  g.growGuideMap();
  g.dropRaidReward();
  return { g, room };
}

test('crossing a gap beside an expedition room keeps the gift on the far lip for a later jump', () => {
  const { g, room } = ledgeOffer(1, 'exp:1:room1');
  const dew = g.runLoot.find(q => q.type === 'dew'), ember = g.runLoot.find(q => q.type === 'embers');
  assert.ok(ember.x < room.x && room.x - ember.x < 18, 'the nearest choice is across the gap');
  assert.ok(reach(g, dew) < 6);
  assert.equal(g.rogueRun.traits.embers, 0);
  assert.equal(g.rogueRun.traits.dew, 1);
});

test('the dry landing below a narrow perch in Garden 6 beats a long climb or a walk back across the room', () => {
  for (const id of ['6:p4', 'exp:6:nook0']) for (const type of ['feathers', 'dew', 'embers']) {
    const { g, room } = ledgeOffer(6, id);
    const gift = g.runLoot.find(q => q.type === type);
    assert.ok(gift.approach && gift.y + 38 > room.y, id);
    assert.ok(reach(g, gift) < 6, id + ' ' + type);
    assert.equal(g.rogueRun.traits[type], 1);
    assert.equal(g.rogueRun.firefly.home, g.gardenPlots[0].x);
  }
});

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
