const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot, fakeAudio } = require('./game-harness.cjs');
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

test('the fall of the last plant breaks the wave off, puts its seed back into the pocket and leaves time to plant again', () => {
  const { game: g } = garden(); wave(g); g.gardenRaidT = .5; const threat = g.runTimeThreat(); fall(g);
  assert.equal(g.rogueRun.ended, false); assert.equal(g.gardenRaidActive, false); assert.equal(g.gardenWave, 1, 'the wave starts over'); assert.ok(g.gardenRaidT >= 9);
  assert.equal(g.chanceSeconds(), g.CHANCE); assert.equal(g.gardenSeeds, 1); assert.equal(leftSeeds(g).length, 0, 'nobody has to fetch it');
  assert.ok(g.floatKrek.every(k => !k.raid)); assert.ok(g.runTimeThreat() < threat, 'the garden\'s clock starts afresh'); pass(g, g.CHANCE - .5);
  assert.equal(g.floatKrek.length, 0, 'its pests are gone and no others came'); assert.equal(g.rogueRun.ended, false);
  const sown = plot({ id: 2, x: g.P.x, growth: .05, moisture: .8 }); g.gardenPlots.push(sown);
  for (let t = 0; t < 40 && !g.gardenRaidActive; t++) { sown.health = 1; pass(g, 1); }
  assert.equal(g.rogueRun.ended, false); assert.equal(g.gardenWave, 2); assert.equal(g.gardenRaidActive, true);
});

test('nobody who lets the countdown pass, or loses the garden once more later on, gets another chance there', () => {
  const late = garden().game; fall(late); pass(late, late.CHANCE + .5); assert.equal(late.chanceSeconds(), 0); assert.equal(late.rogueRun.ended, false); pass(late, .7); assert.equal(late.rogueRun.ended, true);
  const { game: g } = garden(); fall(g); pass(g, 3); g.gardenPlots = [plot({ id: 2, x: g.P.x, growth: .5, moisture: .8 })]; pass(g, 5);
  fall(g); assert.equal(g.rogueRun.ended, false, 'still within the same countdown'); assert.equal(g.gardenSeeds, 1, 'one seed, not one for each');
  g.gardenPlots = [plot({ id: 3, x: g.P.x, growth: .5, moisture: .8 })]; pass(g, 13.5); fall(g); assert.equal(g.rogueRun.ended, true);
  const next = garden().game; fall(next); next.gardenPlots = [plot({ id: 2, x: next.P.x, growth: 1 })]; next.enterLevel(2, 'local', true); next.P.st = 'free'; pass(next, 28);
  next.gardenPlots = [plot({ id: 3, x: next.P.x, growth: .5 })]; next.floatKrek = []; fall(next); assert.equal(next.rogueRun.ended, false, 'every garden has its own');
});

test('a roaming guardian leaves with the rest and only comes back after a full stay', () => {
  const { game: g } = garden(); const k = Object.assign(g.makeStageBoss(5, true), { guardianStage: -1, overstay: true }); g.floatKrek = [k];
  g.runHazards = [{ id: 1, type: 'root', guardianOwner: k.ph, x: 0, y: 0, tell: 1, life: 1 }]; g.rogueRun.overstay = { stage: 1, count: 1, at: 61, pending: true, tell: 3 };
  fall(g); assert.equal(g.floatKrek.length, 0); assert.equal(g.runHazards.length, 0);
  g.updateOverstay(.1); assert.equal(g.rogueRun.overstay.at, 110); assert.equal(g.rogueRun.overstay.pending, false);
});

test('the sparks and the tune of a beaten guardian are for a beaten one, not for one that leaves or is left behind', () => {
  const gold = after => {
    const { game: g } = garden(); g.runActive = true; g.floatKrek = [Object.assign(g.makeStageBoss(5, true), { guardianStage: -1, overstay: true })];
    g.drawBossBar(.1); g.parts.length = 0; after(g); g.drawBossBar(.1); return g.parts.filter(q => q.c === '245,210,90').length;
  };
  assert.equal(gold(g => { g.floatKrek = []; }), 20); assert.equal(gold(fall), 0); assert.equal(gold(g => { g.enterLevel(2, 'local', true); }), 0);
});

test('a guardian stays where it is, and the word on screen counts the seconds down to the seed and the soil', () => {
  const { game: g } = garden(); const e = g.bossEvent; g.gardenPlots[0].x = e.courtX; g.gardenWave = 3;
  g.startGardenGuardian(); const boss = g.liveBoss(); fall(g);
  assert.equal(g.liveBoss(), boss); assert.equal(g.gardenRaidActive, true); assert.equal(g.gardenWave, 3); assert.equal(e.status, 'active');
  let word = g.levelGuideObjective(); assert.equal(word.text, 'LAST PLANT FELL'); g.rogueRun.worldElapsed += 4.5;
  word = g.levelGuideObjective(); assert.equal(word.text, 'PLANT AGAIN 16'); assert.equal(word.target, undefined);
  const ledge = g.stageLayout().platforms.find(p => !p.solid && p.w > 20 && g.surfaceY(p.x + p.w / 2) - p.y > 20); Object.assign(g.P, { x: ledge.x + ledge.w / 2, y: ledge.y });
  word = g.levelGuideObjective(); assert.equal(word.text, 'FIND SOIL 16'); assert.equal(word.target.y, g.surfaceY(word.target.x));
  g.gardenSeeds = 0; g.spawnLooseSeeds(g.P.x, g.P.y, 1, true); word = g.levelGuideObjective(); assert.equal(word.text, 'PICK UP A SEED 16'); assert.equal(word.target, g.seedPickups[0]);
  g.gardenPlots = [plot({ id: 2, x: g.P.x })]; assert.equal(g.levelGuideObjective().id, 'fight');
});

test('whoever still beats the guardian gets the full countdown to sow the plant that leads out', () => {
  const { game: g } = garden(); g.gardenPlots[0].x = g.bossEvent.courtX; g.gardenWave = 3; g.startGardenGuardian(); const boss = g.liveBoss(); fall(g); pass(g, g.CHANCE - 1);
  Object.assign(boss, { hp: .01, phase: 3, exposed: 1 }); g.damagePest(boss, 5, boss.x, {}); assert.equal(g.rogueRun.clearedWorld, 1);
  assert.equal(g.levelGuideObjective().text, 'PLANT AGAIN 20', 'nothing fell just now');
  pass(g, g.CHANCE - .5); assert.equal(g.rogueRun.ended, false); assert.equal(g.levelGuideObjective().text, 'PLANT AGAIN 1');
  g.gardenPlots.push(plot({ id: 2, x: g.P.x })); pass(g, 1); assert.equal(g.rogueRun.ended, false); assert.ok(g.gardenPlots.at(-1).stalk); assert.equal(g.levelGuideObjective().id, 'exit');
});

test('a run lost in the countdown is remembered with the wave that took the last plant', () => {
  const h = garden(), g = h.game, saved = []; h.window.MaxRunRecords = { uuid: () => 'run', save: run => { saved.push(run.wave); return { record: { id: 'run' }, persisted: true }; } };
  wave(g, 1); fall(g); pass(g, g.CHANCE + 1.2); assert.equal(g.rogueRun.ended, true); assert.deepEqual(saved, [1]);
  const [host, friend] = ids.map((id, i) => garden({}, { room, user: { id }, host: i === 0, action() { return true; }, tick() {} }).game);
  wave(host, 3); fall(host); friend.coopState(JSON.parse(JSON.stringify(host.coopCapture()))); friend.coopRoster({ ...room, host: ids[1], members: [room.members[1]] }); friend.P.st = 'free';
  pass(friend, friend.CHANCE + 1.2); assert.equal(friend.rogueRun.ended, true); assert.equal(friend.gardenWave, 3);
});

// The same garden on the host's screen and on a friend's.
function pair(options) { return ids.map((id, i) => { const h = garden(options, { room: { ...room, members: room.members.map(m => ({ ...m, ...options })) }, user: { id }, host: i === 0, action() { return true; }, tick() {} }); return Object.assign(h.game, { window: h.window }); }); }
const share = (g, q) => q.coopState(JSON.parse(JSON.stringify(g.coopCapture())));
function promote(q) { q.coopRoster({ ...room, host: ids[1], members: [room.members[1]] }); q.P.st = 'free'; }

test('a run left in a later garden before its first wave is remembered, one left at the very start is not', () => {
  const h = garden(), g = h.game, saved = []; h.window.MaxRunRecords = { uuid: () => 'run', save: run => { saved.push([run.world, run.wave]); return { record: { id: 'run' }, persisted: true }; } };
  g.resetRogueRun('left', { difficulty: 'medium' }); saved.length = 0;
  g.resetRogueRun('left', { difficulty: 'medium' }); assert.deepEqual(saved, []);
  g.enterLevel(4, 'left'); g.resetRogueRun('left', { difficulty: 'medium' }); assert.deepEqual(saved, [[4, 0]]);
});

test('friends see the same countdown, and whoever becomes host counts on instead of starting over', () => {
  for (const at of [4, 12]) { // The withered plant itself is gone after eight seconds.
    const [g, q] = pair(); wave(g); fall(g); pass(g, at + .05); share(g, q);
    assert.ok(Math.abs(q.lastChance() - g.lastChance()) < .01); assert.equal(q.levelGuideObjective().text, 'PLANT AGAIN ' + (20 - at)); assert.equal(q.gardenSeeds, 1);
    promote(q); pass(q, 20 - at); assert.equal(q.rogueRun.ended, false); assert.equal(q.floatKrek.length, 0, 'nobody came'); pass(q, 1.5); assert.equal(q.rogueRun.ended, true, 'host changed after ' + at + ' s');
  }
});

test('a new host keeps the quiet after a wave and on arriving', () => {
  const [g, q] = pair(); g.gardenPlots[0].growth = .5; g.gardenRaidActive = true; g.gardenWave = 1; g.gardenRaidT = 0; g.gardenRaidSpawn = 0; g.gardenRaidGrace = 0; g.rogueRun.raidRemaining = 0; g.rogueRun.raidTotal = 5; g.floatKrek = [];
  pass(g, 2.1); assert.equal(g.gardenRaidActive, false); assert.ok(g.krekSpawnT > 9); const left = g.krekSpawnT; share(g, q); promote(q); assert.ok(Math.abs(q.krekSpawnT - left) < .01, String(q.krekSpawnT));
});

test('friends see a roaming guardian leave with the rest, not fall', () => {
  const [g, q] = pair(), fallen = []; g.rogueRun.overstay = null; g.rogueRun.world = q.rogueRun.world = 6; g.activeStageLayout = q.activeStageLayout = null;
  const roamer = Object.assign(g.makeStageBoss(g.P.x + 60, g.P.y - 40, 'mossback', 6), { overstay: true }); g.floatKrek = [roamer]; share(g, q); assert.equal(q.floatKrek.length, 1);
  q.window.MaxNativeArt = { enemyDefeated: k => fallen.push(k.bossId) }; fall(g); assert.equal(g.floatKrek.length, 0); share(g, q); assert.equal(q.floatKrek.length, 0); assert.deepEqual(fallen, []);
});

test('a pest that flees is only gone once nobody can see it any more', () => {
  const [g] = pair(), friend = g.coop.members[ids[1]], k = Object.assign(g.makeKrek(1, false, 0), { x: g.P.x + 400, flee: 5 }); g.floatKrek = [k];
  friend.avatar = { ...g.coopAvatar(), x: g.P.x + 400 }; g.updateKrek(.1); assert.equal(g.floatKrek.length, 1); friend.avatar.x = g.P.x; g.updateKrek(.1); assert.equal(g.floatKrek.length, 0);
});

test('on Hard the countdown also shows beside a friend who is down', () => {
  const [g] = pair({ difficulty: 'hard' }); fall(g); pass(g, 3); const friend = g.coop.members[ids[1]]; friend.avatar = { ...g.coopAvatar(), x: g.P.x + 6 }; g.seedVital(friend).hp = 0;
  g.beginGuideLabels(); g.drawRunHud(); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); assert.ok(g.seedReviveNearby()); assert.ok(text.includes('PLANT AGAIN 17'), text.join());
});

test('the countdown stays on screen over open boon cards and in the fight with the Crown', () => {
  const words = g => { g.beginGuideLabels(); g.drawRunHud(); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); return text; };
  const h = garden(), g = h.game; wave(g); fall(g); pass(g, 3); g.rogueRun.choice = ['sap', 'blast', 'growth']; assert.deepEqual(words(g), ['PLANT AGAIN 17']);
  // Beside the cards where they hang from the top right, as on a phone on its side, and below them where they fill the top.
  const cards = h.window.document.getElementById('perkMenu'), box = () => { g.beginGuideLabels(); g.drawRunHud(); const { x, y, w } = g.guideLabelQueue[0].box; g.flushGuideLabels(); return { x, y, w }; };
  cards.getBoundingClientRect = () => ({ left: 560, top: 8, width: 390, height: 200 }); assert.ok(box().x > 0 && box().x + box().w <= 560 / 4, JSON.stringify(box()));
  cards.getBoundingClientRect = () => ({ left: 200, top: 8, width: 500, height: 200 }); assert.ok(box().y >= 208 / 4, JSON.stringify(box()));
  cards.getBoundingClientRect = () => ({ left: 200, top: 400, width: 500, height: 130 }); assert.ok(box().y < 30, JSON.stringify(box()));
  g.gardenPlots.push(plot({ id: 2, x: g.P.x })); assert.equal(words(g).length, 1); cards.getBoundingClientRect = () => ({ left: 200, top: 8, width: 500, height: 200 }); assert.deepEqual(words(g), [], 'other words wait behind cards at the top');
  const crown = garden().game; crown.enterLevel(20, 'local', true); crown.P.st = 'free'; crown.P.y = crown.surfaceY(crown.P.x); crown.gardenSeeds = 0; crown.floatKrek = [];
  crown.gardenPlots = [plot({ id: 1, x: crown.bossEvent.courtX, growth: 1, moisture: .8 })]; crown.gardenWave = 3; crown.startGardenGuardian(); assert.equal(crown.liveBoss().bossId, 'hollow-crown');
  assert.deepEqual(words(crown), []); fall(crown); crown.rogueRun.worldElapsed += 3; assert.match(words(crown).join(), /^(PLANT AGAIN|FIND SOIL) 17$/);
});

test('the arrow keeps to the part of the picture that open boon cards leave free', () => {
  const h = garden(), g = h.game; fall(g); pass(g, 3); g.camX = Math.round(g.P.x) - g.IW / 2; g.camY = Math.round(g.P.y) - 90; const far = { id: 'soil', text: 'FIND SOIL 17', urgent: true, target: { x: g.P.x, y: g.P.y + 400 } }, plain = g.guideArrow(far, 20);
  const cards = h.window.document.getElementById('perkMenu'), at = (box, q = far) => { cards.getBoundingClientRect = () => box; g.rogueRun.choice = ['sap', 'blast', 'growth']; return g.guideArrow(q, 20); };
  const low = at({ left: 200, top: 400, width: 500, height: 130 }); assert.equal(plain.y, g.IH - 28); assert.equal(low.dir, 'down'); assert.ok(low.y + 8 <= 400 / 4, 'above cards at the bottom: ' + JSON.stringify(low));
  const high = { ...far, target: { x: g.P.x, y: g.P.y - 400 } }, aside = at({ left: 560, top: 8, width: 390, height: 130 }, high), under = at({ left: 200, top: 8, width: 500, height: 130 }, high);
  assert.equal(aside.dir, 'up'); assert.equal(aside.y, 35, 'beside cards that leave the middle free'); assert.ok(under.y >= 138 / 4 + 17, 'below cards at the top and the label under them: ' + JSON.stringify(under));
  const right = at({ left: 560, top: 8, width: 390, height: 130 }, { ...far, target: { x: g.P.x + 900, y: g.P.y - 400 } }); assert.equal(right.dir, 'right'); assert.ok(right.y >= 138 / 4 + 4, JSON.stringify(right));
});

test('altars that do not answer say nothing while the countdown runs', () => {
  const { game: g } = garden(), e = Object.assign(g.runEncounters[0], { x: g.P.x, y: g.P.y, cost: 1, done: false, locked: false, active: false, floor: null }); g.gardenSeeds = 3;
  Object.assign(g.bossEvent, { x: g.P.x + 30, y: g.P.y, status: 'ready' }); const words = () => { g.beginGuideLabels(); g.drawRunExploration(0); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); return text; };
  assert.ok(words().includes('TRIAL'), words().join()); fall(g); assert.deepEqual(words().filter(w => w !== 'PLANT'), []); assert.ok(e);
});

test('on a phone too slow for the full pace the countdown waits for the gardener', () => {
  const { game: g } = garden(); g.runActive = true; g.updateRunCompetition(.5, .05); assert.equal(g.rogueRun.worldElapsed, 60.5); fall(g); g.updateRunCompetition(.5, .05);
  assert.equal(g.rogueRun.worldElapsed, .05); assert.equal(g.runElapsed, 61, 'the run itself is timed by the clock on the wall');
});

test('a host cut off from the server does not end the run, because friends may have saved the garden', () => {
  const [g] = pair(); g.coop.network.adrift = true; fall(g); pass(g, g.CHANCE + 6); assert.equal(g.rogueRun.ended, false);
  g.coop.network.adrift = false; pass(g, .1); assert.equal(g.rogueRun.ended, true, 'the server answers and nobody took over');
});

test('whoever saw the run end while cut off joins the friends who saved it at once', () => {
  for (const behind of [1, 9]) {
    const [g, q] = pair(), theirs = { ...room, host: ids[1] }; let shown = 0; g.window.MaxRunResults = { show() { shown++; }, hide() { shown = 0; } };
    fall(g); share(g, q); pass(g, g.CHANCE + 1.5); assert.equal(g.rogueRun.ended, true); assert.equal(g.rogueRun.finalized, true); for (let i = 0; i < 200; i++) g.coopCapture();
    q.coopRoster(theirs); q.P.st = 'free'; q.gardenPlots = [plot({ id: 2, x: q.P.x, growth: .4 })]; q.runElapsed = g.runElapsed - behind; shown = 1;
    g.coopRoster(theirs); share(q, g); assert.equal(g.rogueRun.ended, false, behind + ' s behind'); assert.equal(g.gardenPlots.filter(p => !p.dead).length, 1);
    assert.equal(shown, 0, 'the lost screen closes'); assert.equal(g.rogueRun.finalized, false, 'the real end will be recorded');
  }
});

test('whoever becomes host as the countdown runs out still has time for one more Tend', () => {
  const [g, q] = pair(); fall(g); pass(g, g.CHANCE - .5); share(g, q); promote(q); assert.equal(q.chanceSeconds(), 5);
  const [h, r] = pair(); share(h, r); promote(r); assert.equal(r.rogueRun.worldElapsed, h.rogueRun.worldElapsed, 'any other clock runs on');
});

test('what was sent away stays away however far apart two gardeners stand, and nobody sees it blink out', () => {
  for (const apart of [0, 120, 250, 450]) for (const wide of [146, 300]) {
    const [g] = pair(), friend = g.coop.members[ids[1]]; g.rogueRun.world = 12; g.IW = wide; wave(g); const x = g.gardenPlots[0].x;
    g.floatKrek = [0, 1, 3, 5, 10, 8, 8].map((kind, i) => Object.assign(g.makeKrek(1, false, kind), { x: x - 9 + i * 3, y: kind === 8 ? g.surfaceY(x) - 5 : g.P.y - 14 - i * 3, raid: true }));
    friend.avatar = { ...g.coopAvatar(), x: g.P.x + apart }; fall(g);
    for (let t = 0; t < 13; t += .1) {
      const before = [...g.floatKrek]; pass(g, .1); friend.last = 1e9;
      for (const k of before) if (!g.floatKrek.includes(k)) assert.ok(Math.min(Math.abs(k.x - g.P.x), Math.abs(k.x - friend.avatar.x)) > 330 || [...g.booms].some(b => b.poof && b.x === k.x), `kind ${k.kind}, friend ${apart} px away`);
    }
    assert.equal(g.floatKrek.length, 0, `friend ${apart} px away, picture ${wide} px`);
  }
});

test('nobody calls new pests while the garden waits for a new plant', () => {
  const calls = (en, waiting) => {
    const { game: g } = garden(); g.runActive = true; g.updateWonders(0); if (waiting) fall(g); g.floatKrek = [];
    Object.assign(g.wonders, { t: 1, en, enx: g.P.x, eny: g.surfaceY(g.P.x), enf: g.P.x + 60, ens: 0, end: 0, keeperRemaining: 0 }); g.P.vx = en === 'beetle' ? g.WALK_V * 2 : 0;
    for (let i = 0; i < 40; i++) g.updateMeeting(.1); return g.wonders.ens;
  };
  for (const en of ['keeper', 'beetle']) { assert.equal(calls(en, true), 0, en); assert.ok(calls(en, false) > 0, en + ' otherwise'); }
});

test('a friend who presses at an altar just as the last plant falls keeps the seed in the pocket', () => {
  for (const fallen of [true, false]) {
    const [g] = pair(), e = Object.assign(g.runEncounters[0], { x: g.P.x, y: g.P.y, cost: 1, done: false, locked: false, active: false, floor: null });
    if (fallen) fall(g); g.gardenSeeds = 1; g.coopInput(ids[1], { avatar: { ...g.coopAvatar() }, actions: [{ id: 1, type: 'encounter', world: 1 }] });
    assert.equal(e.active, !fallen); assert.equal(g.gardenSeeds, fallen ? 1 : 0);
  }
});

test('nothing takes the last seed out of the pocket while the countdown runs, and a Tend begun in time still counts', () => {
  const h = garden(), g = h.game; fall(g); g.sheet2Ready = false;
  const e = Object.assign(g.runEncounters[0], { x: g.P.x, y: g.P.y, cost: 1, done: false, locked: false, active: false, floor: null }); g.crouchGardenAction();
  assert.equal(e.active, false, 'the altar waits'); assert.equal(g.gardenPlots.filter(p => !p.dead).length, 1, 'the same Tend plants the seed'); assert.equal(g.gardenSeeds, 0);
  const w = garden().game; fall(w); w.gardenSeeds = 5; w.updateWonders(.1);
  Object.assign(w.wonders, { pz: 'offering', pzx: w.P.x, pzy: w.P.y, pzd: 0 }); for (let i = 0; i < 30; i++) w.updatePuzzle(.1);
  Object.assign(w.wonders, { t: 1, en: 'trader', enx: w.P.x, eny: w.P.y, end: 0 }); for (let i = 0; i < 30; i++) w.updateMeeting(.1); assert.equal(w.gardenSeeds, 5);
  const late = garden(), q = late.game; fall(q); q.sheet2Ready = true; q.runActive = true; q.menuPaused = false; for (let i = 0; i < 30; i++) late.tick(16);
  q.rogueRun.worldElapsed = q.CHANCE + .7; late.key('keydown', ' '); for (let i = 0; i < 70; i++) late.tick(16); assert.equal(q.rogueRun.ended, false); assert.equal(q.gardenPlots.filter(p => !p.dead).length, 1);
});

test('what came for the plant runs off facing the way it goes, on the widest screen too, and does not come back', () => {
  for (const wide of [240, 480]) for (const side of [-20, 20]) {
    const { game: g } = garden(); g.rogueRun.world = 12; g.IW = wide; wave(g); const p = g.gardenPlots[0];
    g.floatKrek = [0, 1, 3, 5, 10, 8, 8].map((kind, i) => { const k = g.makeKrek(1, false, kind); return Object.assign(k, { x: p.x + side, y: kind === 8 ? g.surfaceY(p.x + side) - 5 : g.P.y - 14 - i * 3, raid: true }); });
    fall(g); g.updateKrek(.1); g.floatKrek.forEach(k => { g.updateRat(k, .1); assert.equal(k.face, Math.sign(k.x - g.P.x), `kind ${k.kind}`); if (k.kind === 8) assert.equal(k.ratState, 'run'); });
    pass(g, 12); assert.equal(g.floatKrek.length, 0, `${wide} px`);
  }
});

test('whoever guards something stays: a shrine guard, and the keepers of a cache, whose gift can still be won', () => {
  const { game: g } = garden(); wave(g); const guard = Object.assign(g.makeKrek(1, false, 0), { eventId: 4 });
  Object.assign(g.wonders, { t: 1, en: 'keeper', enx: g.P.x, eny: g.P.y, ens: 1, ent: 1, end: 0, keeperRemaining: 0, keeperKills: 0 });
  const keepers = [0, 1].map(kind => Object.assign(g.makeKrek(1, false, kind), { keeperWorld: 1 })); g.floatKrek.push(guard, ...keepers); fall(g);
  assert.equal(guard.flee, 0); for (const k of keepers) { assert.equal(k.flee, 0); k.hp = .1; g.damagePest(k, 1, k.x); } assert.equal(g.wonders.keeperKills, 2);
});

test('one chime for the fall, a tick for every second and one last chime where the run ends', () => {
  const h = garden(), g = h.game, tones = [], FALL = 466, farewell = list => list.filter((q, i) => q === 311 && list[i + 1] === 262).length; h.window.AudioContext = fakeAudio(tones); Object.assign(g, { runActive: true, menuPaused: false }); h.key('keydown', 'ArrowLeft'); h.key('keyup', 'ArrowLeft');
  const listen = seconds => { tones.length = 0; for (let t = 0; t < seconds; t += .05) h.tick(50); return [...tones]; };
  listen(1); const p = g.gardenPlots[0]; p.health = 0; g.plantFalls(p); g.krekSpawnT = 99; let heard = listen(1); assert.ok(heard.includes(FALL)); assert.equal(farewell(heard), 0);
  heard = listen(10); assert.equal(farewell(heard), 0, 'the plant is counted as lost without a second one'); assert.ok(Math.abs(heard.filter(q => q === 196).length - 10) <= 1, String(heard));
  heard = listen(11); assert.equal(g.rogueRun.ended, true); assert.equal(farewell(heard), 1, 'the run closes with a sound'); g.showRunResult(); assert.equal(farewell(listen(2)), 0);
});

test('the relic modes keep their own end', () => {
  for (const mode of ['last-seed', 'high-tide']) {
    const { game: g } = garden({ mode }), p = g.gardenPlots[0]; p.health = 0; assert.equal(g.plantFalls(p), true); g.updateGardenFun(.1);
    assert.equal(g.lastChance(), 0, mode); assert.equal(g.chanceSeconds(), null); assert.equal(g.rogueRun.fell | 0, 0); assert.equal(g.gardenSeeds, 0);
  }
});
