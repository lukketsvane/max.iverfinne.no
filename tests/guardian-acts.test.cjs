'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot, fakeAudio } = require('./game-harness.cjs');

function fight(stage, difficulty = 'medium') {
  const h = loadGame({ __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('ACTS', { classId: 'mech', difficulty }); g.rogueRun.seed = 260926;
  if (stage > 1) g.enterLevel(stage, 'local', true);
  const e = g.bossEvent; g.floatKrek = []; g.runEncounters = []; g.gardenWave = 3;
  g.gardenPlots = [plot({ id: 1, x: e.courtX, growth: .6, moisture: .8 })];
  Object.assign(g.P, { x: e.x, y: e.y, vx: 0, vy: 0, grounded: true, wet: false, st: 'free' });
  assert.equal(g.interactBossEvent(), true);
  return { h, g, e, k: g.liveBoss() };
}

test('every garden guardian fights three acts, and each one ends only on a hit into an opening', () => {
  for (let stage = 1; stage < 20; stage++) {
    const { g, k } = fight(stage), full = k.maxHp, label = `garden ${stage}: ${k.bossId}`, hit = () => g.damagePest(k, 1e6, k.x);
    for (let act = 1; act <= 3; act++) {
      const notch = full * (3 - act) / 3; k.exposed = 0; hit();
      assert.ok(k.hp > notch && k.hp <= notch + full * .021, `${label}, act ${act}: a closed guard holds at the notch, ${k.hp} of ${full}`);
      g.updateKrek(1 / 60); assert.equal(k.phase, act, label);
      k.exposed = 3; hit(); if (act === 3) break;
      assert.equal(k.hp, notch, `${label}, act ${act}: the opening breaks it, and nothing carries over`);
      assert.equal(k.exposed, 0, `${label} closes its guard`); assert.ok(k.cool <= .8, `${label} answers at once`);
      hit(); assert.equal(k.hp, notch, `${label}: a second hit in the same moment changes nothing`);
      g.updateKrek(1 / 60); assert.equal(k.phase, act + 1, label);
    }
    assert.equal(g.liveBoss(), null, label); assert.equal(g.rogueRun.clearedWorld, stage, label);
  }
});

test('burning follows the acts, and a broken objective still opens the guardian after one', () => {
  const { g, k } = fight(7), notch = k.maxHp * 2 / 3, burn = exposed => { k.exposed = exposed; k.burn = 1; k.burnRate = 1000; g.updateKrek(1 / 60); return k.hp; };
  assert.ok(burn(0) > notch); assert.equal(burn(3), notch);
  const hermit = fight(9), wick = hermit.k; assert.equal(wick.pattern, 'wick');
  wick.hp = wick.maxHp * 2 / 3 + .01; wick.nodes.forEach(n => hermit.g.guardianBlast(n.x, n.y, 12));
  assert.equal(wick.hp, wick.maxHp * 2 / 3); assert.ok(wick.exposed >= 3.4);
});

test('the glass shell cracks once per attack, however fast the fists', () => {
  const { g, k } = fight(8), front = () => { for (let i = 0; i < 6; i++) g.damagePest(k, .001, k.x + k.face * 4); };
  assert.equal(k.pattern, 'shell'); k.exposed = 0;
  const attack = () => { const n = k.attack; for (let i = 0; i < 900 && k.attack === n; i++) { g.floatKrek = [k]; g.updateKrek(1 / 60); } assert.equal(k.attack, n + 1); };
  attack(); front(); assert.ok(k.exposed >= 3.4, 'two hits crack it');
  g.damagePest(k, 1e6, k.x); assert.equal(k.exposed, 0); g.updateKrek(1 / 60); front(); assert.equal(k.exposed, 0, 'it stays shut until it attacks again');
  attack(); front(); assert.ok(k.exposed >= 3.4);
});

test('a gardener at the far end of the court draws every strike off the plant; an empty court turns them on it', () => {
  let alone = 0;
  for (let stage = 1; stage < 20; stage++) for (const [left, near] of [[true, true], [false, true], [true, false]]) {
    const { g, e, k } = fight(stage), ends = [e.courtLeft + 10, e.courtRight - 10], plant = g.gardenPlots[0], seen = new Set();
    // The spindle widow strikes from her spindles, wherever the gardener stands; breaking them is the answer.
    if (k.pattern === 'spindle') continue;
    plant.x = ends[left ? 0 : 1]; g.P.x = near ? ends[left ? 1 : 0] : e.courtRight + 60; g.P.y = g.surfaceY(g.P.x);
    let hits = 0;
    for (let i = 0; i < 60 * 40 && k.attack < 4; i++) {
      g.floatKrek = [k]; g.updateKrek(1 / 60); g.updateRunHazards(1 / 60); plant.health = 1; plant.dead = false;
      for (const h of g.runHazards) if (h.guardianOwner === k.ph && !seen.has(h)) { seen.add(h); if (h.power > 0 && Math.abs(h.x - plant.x) < h.r) hits++; }
    }
    assert.equal(k.attack, 4); if (near) assert.equal(hits, 0, `garden ${stage}, ${k.bossId}`); else alone += hits;
  }
  assert.ok(alone > 25, `${alone} strikes on the plant while nobody was there`);
});

test('no single hit takes more than a quarter of a plant, up to a third in the last gardens, or a third of a gardener on Hard, with a guardian awake or not', () => {
  const { g, k } = fight(15), plant = g.gardenPlots[0], hurt = act => { plant.health = 1; plant.dead = 0; act(); return 1 - plant.health; };
  g.runElapsed = 2600; const guard = g.makeKrek(1, false, 5); Object.assign(guard, { x: plant.x, y: g.surfaceY(plant.x) - 16 });
  const bite = () => g.biteGarden(guard, plant, 1), strike = () => { g.runHazards = [{ id: 1, type: 'spore', x: plant.x, y: g.surfaceY(plant.x), r: 12, tell: 0, total: 1, life: .45, hit: false, power: .7, sx: plant.x, sy: 0, guardianStage: 15, guardianOwner: k.ph }]; g.updateRunHazards(1 / 60); };
  for (const status of ['active', 'ready']) { g.bossEvent.status = status;
    for (const [name, act] of Object.entries({ bite, strike })) { const lost = hurt(act); assert.ok(lost > .22 && lost <= 1 / 4 + 1e-9, `${status}, ${name}: ${lost}`); } }
  for (const [world, most] of [[4, 1 / 4], [18, .3], [20, 1 / 3], [15, 1 / 4]]) { g.rogueRun.world = world; for (const [name, act] of Object.entries({ bite, strike })) { const lost = hurt(act); assert.ok(lost > most - .04 && lost <= most + 1e-9, `garden ${world}, ${name}: ${lost}`); } }
  // Lingering must become untenable: from about the fifth minute in a garden the shelter fades, after fifteen it is gone.
  for (const [seconds, most] of [[220, 1 / 4], [300, 1 / 3], [600, 2 / 3], [900, 1]]) { g.rogueRun.worldElapsed = seconds; const lost = hurt(bite); assert.ok(lost > most - .04 && lost <= most + 1e-9, `after ${seconds} s: ${lost}`); }
  const hard = fight(3, 'hard').g, left = []; hard.runElapsed = 2600;
  for (let i = 0; i < 3; i++) { hard.seedVital().shield = 0; hard.damageGardener(null, 24 * hard.runDamageScale()); left.push(Math.round(hard.seedVital().hp)); }
  assert.deepEqual(left, [67, 33, 0], 'a gardener on Hard falls at the third hit too');
});

test('the end of an act rings out and a blow on the held guard only thuds, while the bar dims', () => {
  const { h, g, k } = fight(3), tones = [], fills = [], BREAK = 784;
  h.window.AudioContext = fakeAudio(tones); g.runActive = true; h.key('keydown', 'ArrowLeft'); h.key('keyup', 'ArrowLeft');
  const heard = () => { tones.length = 0; g.floatKrek = [k]; k.windup = 0; k.cool = 9; h.tick(16); return [...tones]; };
  const bar = () => { k.flash = 0; fills.length = 0; g.ctx.fillRect = () => fills.push(g.ctx.fillStyle); g.drawBossBar(0); g.ctx.fillRect = () => {}; return fills[2]; };
  heard(); k.exposed = 0; g.damagePest(k, .01, k.x); heard(); assert.equal(bar(), '#e0b54f');
  g.damagePest(k, 1e6, k.x); heard(); assert.equal(bar(), '#8a6f3c'); heard();
  g.damagePest(k, 1e6, k.x); const blocked = heard(); assert.ok(blocked.some(pitch => Math.abs(pitch - 175) < 12), `thud: ${blocked}`); assert.ok(!blocked.includes(BREAK));
  k.exposed = 3; assert.equal(bar(), '#89c5cd'); heard();
  g.damagePest(k, 1e6, k.x); const broken = heard(); assert.ok(broken.includes(BREAK), `break: ${broken}`); assert.equal(bar(), '#e0b54f', 'the next act starts with a fresh guard');
});

test('roaming guardians keep their old rules', () => {
  const { g } = fight(3); g.floatKrek = [];
  g.rogueRun.overstay = { stage: 3, count: 0, at: 0, pending: true, tell: 0, bossStage: 5, x: g.P.x + 40, y: g.P.y - 20 };
  g.bossEvent.status = 'ready'; g.gardenRaidActive = false; g.rogueRun.worldElapsed = 1; g.updateRunDirector(1 / 60);
  const k = g.floatKrek.find(q => q.overstay); assert.ok(k);
  g.damagePest(k, 1e6, k.x); assert.equal(g.floatKrek.includes(k), false);
});

test('while a wave runs the shrine does not answer, because the guardian would end it without its boon', () => {
  const { game: g } = loadGame({ __randomSeed: 42 }); g.resetRogueRun('WAVE', { classId: 'mech', difficulty: 'medium' }); g.rogueRun.seed = 260926; g.enterLevel(3, 'local', true); Object.assign(g.bossEvent, { y: g.bossEvent.y - 40 }); Object.assign(g, { camX: g.bossEvent.x - g.IW / 2, camY: g.bossEvent.y - g.IH / 2 });
  const e = g.bossEvent, words = () => { g.beginGuideLabels(); g.drawRunExploration(0); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); return text.filter(q => ['TEND', 'CLEAR PESTS'].includes(q)); };
  Object.assign(g, { floatKrek: [], runEncounters: [], runLoot: [], gardenSeeds: 0, gardenWave: 2, gardenRaidActive: true, gardenPlots: [plot({ id: 1, x: e.courtX, growth: .6, moisture: .8 })] });
  Object.assign(g.P, { x: e.x, y: e.y, vx: 0, vy: 0, grounded: true, wet: false, st: 'free' });
  assert.equal(g.interactBossEvent(), true); assert.equal(e.status, 'ready'); assert.ok(!g.liveBoss()); assert.deepEqual(words(), ['CLEAR PESTS']);
  g.gardenRaidActive = false; assert.deepEqual(words(), ['TEND']); assert.equal(g.interactBossEvent(), true); assert.equal(e.status, 'active'); assert.ok(g.liveBoss());
});
