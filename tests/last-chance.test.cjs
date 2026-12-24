const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const room = { id: 'chance', host: ids[0], mode: 'garden', members: ids.map((id, i) => ({ id, slot: i + 1, ready: true })) };

function garden(options = {}, coop) {
  const h = loadGame({ __randomSeed: 77 }), g = h.game;
  g.resetRogueRun('CHANCE', { classId: 'mech', difficulty: 'medium', ...options });
  if (coop) g.beginCoop(coop);
  g.initRunStage(); g.runElapsed = g.rogueRun.worldElapsed = 60; g.floatKrek = []; g.seedPickups = []; g.gardenSeeds = 0;
  Object.assign(g.P, { y: g.surfaceY(g.P.x), vx: 0, vy: 0, grounded: true, wet: false, st: 'free' });
  g.gardenPlots = [plot({ id: 1, x: g.P.x + 40, growth: .8, moisture: .8 })];
  return h;
}
const leftSeeds = g => g.seedPickups.filter(q => !q.id);
// A wave in full swing: two of its pests are on the last plant.
function wave(g, number = 2) {
  g.gardenWave = number; g.gardenRaidActive = true; g.rogueRun.raidRemaining = 3; g.rogueRun.raidTotal = 8;
  g.floatKrek = [0, 1].map(kind => Object.assign(g.makeKrek(1, false, kind), { x: g.gardenPlots[0].x, y: g.P.y - 14, raid: true }));
}
function fall(g) { const p = g.gardenPlots[0]; p.health = 0; assert.equal(g.plantFalls(p), true); g.updateGardenFun(.01); return p; }
function pass(g, seconds) { for (let t = 0; t < seconds - 1e-9; t += .1) { g.updateSeedPickups(.1); g.updateGarden(.1); g.updateGardenFun(.1); g.updateRunCompetition(.1); g.updateRunDirector(.1); g.updateKrek(.1); } }

test('the fall of the last plant breaks the wave off, leaves a seed and gives twelve seconds to sow again', () => {
  const { game: g } = garden(); wave(g); const threat = g.runTimeThreat(), p = fall(g);
  assert.equal(g.rogueRun.ended, false); assert.equal(g.gardenRaidActive, false); assert.equal(g.gardenWave, 1, 'the wave starts over');
  assert.ok(g.lastChance() > 11.9 && g.lastChance() <= 12);
  assert.equal(leftSeeds(g).length, 1); assert.ok(Math.abs(leftSeeds(g)[0].x - p.x) < 8);
  assert.ok(g.floatKrek.every(k => !k.raid)); assert.ok(g.runTimeThreat() < threat, 'the garden\'s clock starts afresh'); pass(g, 11.5);
  assert.equal(g.floatKrek.length, 0, 'its pests are gone and no others came'); assert.equal(g.rogueRun.ended, false);
  const sown = plot({ id: 2, x: g.P.x, growth: .05, moisture: .8 }); g.gardenPlots.push(sown);
  for (let t = 0; t < 40 && !g.gardenRaidActive; t++) { sown.health = 1; pass(g, 1); }
  assert.equal(g.rogueRun.ended, false); assert.equal(g.gardenWave, 2); assert.equal(g.gardenRaidActive, true);
});

test('nobody who lets the twelve seconds pass, or loses the garden once more later on, gets another chance there', () => {
  const late = garden().game; fall(late); pass(late, 11.9); assert.equal(late.rogueRun.ended, false); pass(late, .3); assert.equal(late.rogueRun.ended, true);
  const { game: g } = garden(); fall(g); pass(g, 3); g.gardenPlots = [plot({ id: 2, x: g.P.x, growth: .5, moisture: .8 })]; pass(g, 5);
  fall(g); assert.equal(g.rogueRun.ended, false, 'still within the same twelve seconds'); assert.equal(leftSeeds(g).length, 1, 'one seed, not one for each');
  g.gardenPlots = [plot({ id: 3, x: g.P.x, growth: .5, moisture: .8 })]; pass(g, 5); fall(g); assert.equal(g.rogueRun.ended, true);
  const next = garden().game; fall(next); next.gardenPlots = [plot({ id: 2, x: next.P.x, growth: 1 })]; next.enterLevel(2, 'local', true); next.P.st = 'free'; pass(next, 20);
  next.gardenPlots = [plot({ id: 3, x: next.P.x, growth: .5 })]; next.floatKrek = []; fall(next); assert.equal(next.rogueRun.ended, false, 'every garden has its own');
});

test('a roaming guardian leaves with the rest and only comes back after a full stay', () => {
  const { game: g } = garden(); const k = Object.assign(g.makeStageBoss(5, true), { guardianStage: -1, overstay: true }); g.floatKrek = [k];
  g.runHazards = [{ id: 1, type: 'root', guardianOwner: k.ph, x: 0, y: 0, tell: 1, life: 1 }]; g.rogueRun.overstay = { stage: 1, count: 1, at: 61, pending: true, tell: 3 };
  fall(g); assert.equal(g.floatKrek.length, 0); assert.equal(g.runHazards.length, 0);
  g.updateOverstay(.1); assert.equal(g.rogueRun.overstay.at, 110); assert.equal(g.rogueRun.overstay.pending, false);
});

test('a guardian stays where it is, and the word on screen counts the seconds down to the seed and the soil', () => {
  const { game: g } = garden(); const e = g.bossEvent; g.gardenPlots[0].x = e.courtX; g.gardenWave = 3;
  g.startGardenGuardian(); const boss = g.liveBoss(); fall(g);
  assert.equal(g.liveBoss(), boss); assert.equal(g.gardenRaidActive, true); assert.equal(g.gardenWave, 3); assert.equal(e.status, 'active');
  let word = g.levelGuideObjective(); assert.equal(word.id, 'chance'); assert.match(word.text, /^PICK UP A SEED +12$/); assert.equal(word.target, g.seedPickups[0]);
  g.gardenSeeds = 1; g.rogueRun.worldElapsed += 4.5; word = g.levelGuideObjective(); assert.match(word.text, /^SOW AGAIN +8$/); assert.notEqual(word.target, boss);
  g.gardenPlots = [plot({ id: 2, x: g.P.x })]; assert.equal(g.levelGuideObjective().id, 'fight');
});

test('whoever still beats the guardian gets the full twelve seconds to sow the plant that leads out', () => {
  const { game: g } = garden(); g.gardenPlots[0].x = g.bossEvent.courtX; g.gardenWave = 3; g.startGardenGuardian(); const boss = g.liveBoss(); fall(g); pass(g, 11);
  Object.assign(boss, { hp: .01, phase: 3, exposed: 1 }); g.damagePest(boss, 5, boss.x, {}); assert.equal(g.rogueRun.clearedWorld, 1);
  pass(g, 11.5); assert.equal(g.rogueRun.ended, false); assert.equal(g.levelGuideObjective().id, 'chance');
  g.gardenPlots.push(plot({ id: 2, x: g.P.x })); pass(g, 1); assert.equal(g.rogueRun.ended, false); assert.ok(g.gardenPlots.at(-1).stalk); assert.equal(g.levelGuideObjective().id, 'exit');
});

test('a run lost in the countdown is remembered with the wave that took the last plant', () => {
  const h = garden(), g = h.game, saved = []; h.window.MaxRunRecords = { uuid: () => 'run', save: run => { saved.push(run.wave); return { record: { id: 'run' }, persisted: true }; } };
  wave(g, 1); fall(g); pass(g, 12.2); assert.equal(g.rogueRun.ended, true); assert.deepEqual(saved, [1]);
  const [host, friend] = ids.map((id, i) => garden({}, { room, user: { id }, host: i === 0, action() { return true; }, tick() {} }).game);
  wave(host, 3); fall(host); friend.coopState(JSON.parse(JSON.stringify(host.coopCapture()))); friend.coopRoster({ ...room, host: ids[1], members: [room.members[1]] }); friend.P.st = 'free';
  pass(friend, 12.2); assert.equal(friend.rogueRun.ended, true); assert.equal(friend.gardenWave, 3);
});

test('friends see the same countdown, and whoever becomes host counts on instead of starting over', () => {
  const [g, q] = ids.map((id, i) => garden({}, { room, user: { id }, host: i === 0, action() { return true; }, tick() {} }).game);
  wave(g); fall(g); pass(g, 4); q.coopState(JSON.parse(JSON.stringify(g.coopCapture())));
  assert.ok(Math.abs(q.lastChance() - g.lastChance()) < .01); assert.equal(q.levelGuideObjective().id, 'chance');
  q.coopRoster({ ...room, host: ids[1], members: [room.members[1]] }); q.P.st = 'free';
  pass(q, 7); assert.equal(q.rogueRun.ended, false); pass(q, 1.5); assert.equal(q.rogueRun.ended, true);
});

test('the relic modes keep their own end', () => {
  const { game: g } = garden({ mode: 'last-seed' }); assert.equal(g.lastChance(), 0);
  g.updateGardenFun(.1); assert.equal(g.rogueRun.fell | 0, 0);
});
