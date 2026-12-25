'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');
const MaxBuilds = require('../build-paths.js');

const CLASSES = ['mech', 'runner', 'bulwark', 'herbalist', 'polge', 'sligo'];

// A quiet garden with one grown plant in the guardian's court.
function settle(g, stage) {
  Object.assign(g.rogueRun, { world: stage, clearedWorld: 0, bossDefeated: false, plantedThisWorld: true });
  Object.assign(g, { activeStageLayout: null, runActive: true, menuPaused: false, gardenRaidActive: false, floatKrek: [], runHazards: [], runEncounters: [], seedPickups: [], bossEvent: null });
  g.stageLayout(); g.initBossEvent();
  const x = g.bossEvent.courtX; g.gardenPlots = [plot({ id: 901, x, growth: .9, moisture: 1, health: 1 })];
  Object.assign(g.P, { x, y: g.surfaceY(x), vx: 0, vy: 0, st: 'free', grounded: true, platform: null });
  return g;
}
function garden(stage, selection) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('PACE', { classId: 'mech', difficulty: 'medium', ...selection });
  return settle(g, stage);
}
// The last pest of wave n is gone.
function clearWave(g, n) {
  Object.assign(g, { gardenWave: n, gardenRaidActive: true, floatKrek: [] }); Object.assign(g.rogueRun, { raidTotal: 5, raidRemaining: 0 });
  g.updateGardenFun(1); assert.equal(g.gardenRaidActive, false);
}
function beatGuardian(g) { g.gardenWave = 3; assert.ok(g.startGardenGuardian()); beat(g, g.floatKrek.find(k => k.boss)); }
function beat(g, k) { k.hp = 0; g.floatKrek = g.floatKrek.filter(q => q !== k); g.burstKrek(k); }
const taken = g => Object.values(g.rogueRun.perks).reduce((a, b) => a + b, 0);
const choose = (g, i = 0) => g.chooseRoguePerk(g.rogueRun.choice[i % g.rogueRun.choice.length].id);

test('each of the three waves and the guardian bring one boon, late in the run too, without any experience', () => {
  for (const [stage, difficulty] of [[1, 'medium'], [9, 'easy'], [17, 'insane']]) {
    const g = garden(stage, { difficulty }), start = taken(g); g.rogueRun.next = 1e9;
    for (const n of [1, 2, 3]) { clearWave(g, n); assert.equal(g.rogueRun.level, 1 + n, `garden ${stage}, wave ${n}`); choose(g); }
    beatGuardian(g); assert.equal(g.rogueRun.level, 5, `garden ${stage}, guardian`); choose(g);
    assert.equal(taken(g) - start, 4); assert.equal(g.rogueRun.choice, null); assert.equal(g.rogueRun.next, 1e9, 'and make no later one dearer');
  }
});

test('boons that come while the cards are still open wait their turn, and none is lost', () => {
  const g = garden(4); g.rogueRun.next = 1e9;
  clearWave(g, 2); const offered = g.rogueRun.choice.map(p => p.id); clearWave(g, 3); beatGuardian(g);
  assert.deepEqual(g.rogueRun.choice.map(p => p.id), offered, 'the open cards stay'); assert.equal(g.rogueRun.level, 2, 'a boon counts once it can be chosen');
  choose(g); assert.equal(g.rogueRun.level, 3); choose(g); assert.equal(g.rogueRun.level, 4); choose(g); assert.equal(g.rogueRun.choice, null);
  // A new run starts without the old one's boons.
  settle(g, 5); clearWave(g, 1); clearWave(g, 2); g.resetRogueRun('NEXT', { classId: 'mech' }); g.grantRogueXP(0); assert.equal(g.rogueRun.level, 1); assert.equal(g.rogueRun.choice, null);
});

test('fighting and growing bring a few more, each at twice the price of the last, and a find costs nothing', () => {
  const g = garden(2), prices = [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
  prices.forEach((price, i) => {
    assert.equal(g.rogueRun.next, price); g.grantRogueXP(price - 1); assert.equal(g.rogueRun.level, 1 + i);
    g.grantRogueXP(1); assert.equal(g.rogueRun.level, 2 + i); assert.equal(g.rogueRun.xp, 0); choose(g);
  });
  const { xp, next } = g.rogueRun; g.grantRogueLevel(); assert.equal(g.rogueRun.level, prices.length + 2); assert.deepEqual([g.rogueRun.xp, g.rogueRun.next], [xp, next], 'a find makes no later boon dearer');
});

test('a roaming guardian pays seeds and experience, so that lingering is no way to collect boons', () => {
  const g = garden(5); g.rogueRun.next = 1e9;
  for (let i = 0; i < 3; i++) { const k = Object.assign(g.makeStageBoss(5, true), { x: g.P.x + 40, y: g.P.y - 20, overstay: true, guardianStage: -1, finalBoss: false }); g.floatKrek = [k]; beat(g, k); }
  assert.equal(g.rogueRun.level, 1); assert.equal(g.rogueRun.choice, null); assert.ok(g.rogueRun.xp >= 21); assert.ok(g.seedPickups.length >= 9);
});

test('a wave pays also when it cost a plant or was fought in the last garden, and one that starts over pays when it is won', () => {
  let g = garden(4); g.gardenStats.lost = 5; clearWave(g, 2); assert.equal(g.rogueRun.level, 2);
  g = garden(20); clearWave(g, 1); assert.equal(g.rogueRun.level, 2);
  g = garden(4); Object.assign(g, { gardenWave: 2, gardenRaidActive: true }); Object.assign(g.rogueRun, { raidTotal: 5, raidRemaining: 3 }); g.gardenPlots[0].dead = 1; g.updateGardenFun(.1);
  assert.equal(g.rogueRun.fell, 4); assert.equal(g.gardenWave, 1); assert.equal(g.rogueRun.level, 1, 'not for its first half');
  g.gardenPlots[0].dead = 0; clearWave(g, 2); assert.equal(g.rogueRun.level, 2);
});

test('some finds bring boons of their own: a crown two, an echo none, a wish one or three seeds', () => {
  for (const [pz, boons] of [['crown', 2], ['echo', 0]]) {
    const g = garden(4); g.rogueRun.next = 1e9; g.updateWonders(0); Object.assign(g.wonders, { pz, pzx: g.P.x, pzy: g.P.y, pzd: 0 });
    for (let i = 0; i < 50; i++) { if (pz === 'echo') g.wonders.hop = 1; g.updatePuzzle(.1); }
    assert.ok(g.wonders.pzd, `the ${pz} is found`); while (g.rogueRun.choice) choose(g); assert.equal(g.rogueRun.level, 1 + boons, pz);
  }
  const wishes = { 0: 0, 1: 0 }, g = garden(4); g.rogueRun.next = 1e9;
  for (let seed = 1; seed <= 40; seed++) {
    const { level } = g.rogueRun; g.seedPickups = []; Object.assign(g.secrets, { seed, world: 4, t: 21, star: 20, wished: 0 }); assert.ok(g.grantWish(g.P));
    const boons = g.rogueRun.level - level; wishes[boons]++; assert.equal(g.seedPickups.length, boons ? 0 : 3); if (boons) choose(g);
  }
  assert.ok(wishes[0] > 10 && wishes[1] > 10, JSON.stringify(wishes));
});

// A whole run with the experience the test players earned in each garden on Medium. Every boon is taken; offer() sees each
// one that a wave or a guardian brings.
function climb(g, offer) {
  const earned = [92, 144, 158, 190, 300, 262, 354, 334, 360, 494, 461, 577, 629, 707, 955, 865, 1064, 1009, 1136, 1123];
  return earned.map((xp, i) => {
    const from = g.rogueRun.level, last = i < 19 ? 4 : 3; g.rogueRun.world = i + 1;
    for (let n = 1; n <= last; n++) {
      for (let part = 0; part < 3; part++) { g.grantRogueXP(xp / last / 3); while (g.rogueRun.choice) choose(g, i + part); }
      g.grantRogueLevel(); offer(i + 1, n); if (g.rogueRun.choice) choose(g, i * 3 + n);
    }
    return g.rogueRun.level - from;
  });
}

test('the boons last for all twenty gardens: every class still picks from three in the last one', () => {
  for (const classId of CLASSES) {
    const g = garden(1, { classId }), counts = climb(g, (world, n) => {
      assert.ok(g.rogueRun.choice, `${classId}, garden ${world}: something is left to choose`);
      if (world < 20 || n === 1) assert.equal(g.rogueRun.choice.length, 3, `${classId}, garden ${world}`);
    });
    assert.ok(counts[0] >= 7 && counts[0] <= 9, `${classId}: ${counts[0]} in the first garden`);
    assert.ok(counts.slice(1, 19).every(n => n === 4 || n === 5), `${classId}: ${counts}`);
  }
});

test('the pests toughen in step with the boons: a hit is worth most around the sixth garden and a little less in each after that', () => {
  const g = garden(1), worth = [];
  climb(g, (world, n) => {
    if (n !== 2) return;
    // Half-way through a garden, when three minutes went by in each one before.
    g.rogueRun.worldElapsed = 90; g.runElapsed = (world - 1) * 178 + 90;
    const k = Object.assign(g.makeKrek(1, false, 0), { hp: 1e6, maxHp: 1e6 }); g.damagePest(k, 1, k.x - 10); worth.push(1e6 - k.hp);
  });
  const told = worth.map(w => w.toFixed(2)).join(' ');
  assert.ok(worth[0] > 1 && worth[0] < 1.3, told); assert.ok(Math.max(...worth) < 2, told); assert.ok(worth[19] > .95, told);
  for (let i = 7; i < 20; i++) assert.ok(worth[i] < worth[i - 1] * 1.01 && worth[i] > worth[i - 1] * .92, `garden ${i + 1}: ${told}`);
});

test('the relic modes keep their own pace', () => {
  for (const mode of ['last-seed', 'high-tide', 'night-relay']) {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 7 }), g = h.game, prices = []; g.resetRogueRun('RELIC', { classId: 'mech', mode });
    for (let i = 0; i < 14; i++) { prices.push(g.rogueRun.next); if (i % 2) g.grantRogueLevel(); else g.grantRogueXP(g.rogueRun.next); assert.equal(g.rogueRun.level, 2 + i); choose(g); }
    assert.deepEqual(prices, [4, 7, 10, 14, 19, 24, 30, 37, 45, 45, 45, 45, 45, 45], mode);
  }
});

test('friends each get the same boons, one queue per gardener, and a new host goes on with the same price', () => {
  const { host, guest, sync, room, ids } = pair(6); settle(host, 6); sync(); host.rogueRun.next = 512; const [mine, theirs] = ids.map(id => host.coop.members[id]);
  clearWave(host, 1); clearWave(host, 2); sync();
  assert.equal(host.rogueRun.level, 3); for (const m of [mine, theirs]) { assert.equal(m.owed, 2); assert.equal(m.choices.length, 3); }
  assert.deepEqual([...guest.rogueRun.choice.map(p => p.id)], [...theirs.choices]); assert.equal(guest.rogueRun.level, 3);
  beatGuardian(host); assert.equal(mine.owed, 3); assert.equal(theirs.owed, 3); sync();
  guest.coopRoster({ ...room, host: ids[1] }); assert.ok(guest.coop.host); assert.equal(guest.rogueRun.next, 512); assert.equal(guest.coop.members[ids[1]].owed, 3);
  settle(guest, 6); clearWave(guest, 1); assert.equal(guest.rogueRun.level, 5); assert.equal(guest.coop.members[ids[0]].owed, 4);
});

test('a friend with a complete build holds nobody up', () => {
  const { host, ids } = pair(4), [mine, theirs] = ids.map(id => host.coop.members[id]);
  MaxBuilds.catalogue(theirs.classId).forEach(q => { theirs.perks[q.id] = MaxBuilds.max(q.id); });
  host.grantRogueLevel(); assert.equal(mine.choices.length, 3); assert.equal(theirs.choices.length, 0); assert.equal(theirs.owed, 0);
});

test('a friend who joins late gets two boons at a time until both are even', () => {
  // Erasmus comes late, then Max, who starts with a rover. That is no boon anybody chose.
  for (const late of [1, 0]) {
    const { host, ids } = pair(10), mine = host.coop.members[ids[1 - late]], theirs = host.coop.members[ids[late]];
    const own = m => Object.values(m.perks).reduce((a, b) => a + b, 0) - (m.classId === 'mech' ? 1 : 0), all = m => { while (m.choices.length) host.coopChoose(m.id, m.choices[0], m.round); };
    // The first has been here from the start: thirty boons, all chosen.
    delete host.coop.members[theirs.id]; for (let i = 0; i < 30; i++) { host.grantRogueLevel(); all(mine); } assert.equal(own(mine), 30);
    host.coop.members[theirs.id] = theirs; assert.equal(own(theirs), 0);
    for (let i = 1; i <= 29; i++) { host.grantRogueLevel(); all(mine); assert.equal(own(mine), 30 + i, 'one at a time for whoever is even'); all(theirs); assert.equal(own(theirs), 2 * i); }
    for (let i = 1; i <= 4; i++) { host.grantRogueLevel(); all(mine); all(theirs); } assert.equal(own(mine), 63); assert.equal(own(theirs), 63, 'then the same as everybody');
    // Whoever only leaves the cards lying has them waiting and gets no more than the others.
    for (let i = 1; i <= 3; i++) host.grantRogueLevel(); assert.equal(mine.owed, 3); assert.equal(theirs.owed, 3);
  }
  // In a relic mode everybody gets one, as always.
  const relic = pair(1), late = relic.host.coop.members[relic.ids[1]]; Object.assign(relic.host.rogueRun, { mode: 'last-seed', level: 30 }); relic.host.grantRogueLevel(); assert.equal(relic.host.rogueRun.level, 31); assert.equal(late.owed, 1);
});
