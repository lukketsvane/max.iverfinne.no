'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

// A garden in its last fight: the guardian beside a plant in its court, the gardener right at the plant.
function duel(g, stage, over, seed = 1) {
  Object.assign(g.rogueRun, { world: stage, clearedWorld: 0, bossDefeated: false, seed, choice: null }); g.activeStageLayout = null; g.stageLayout();
  g.floatKrek.length = g.gardenPlots.length = g.booms.length = g.feathers.length = 0; g.bossEvent = null; g.initBossEvent();
  const e = g.bossEvent, p = plot({ id: 901, x: e.courtX, growth: .9, moisture: 1, health: 1, kind: 3, seed: 7, ...over }); p.y = g.surfaceY(p.x); g.gardenPlots.push(p);
  Object.assign(g.P, { x: p.x - 4, y: p.y, vx: 0, vy: 0, st: 'free', grounded: true, platform: null, dead: 0 }); g.gardenWave = 3; g.gardenRaidT = 99;
  assert.ok(g.startGardenGuardian(), 'the guardian wakes'); const k = g.floatKrek.find(q => q.boss); k.x = p.x + 30; g.camX = p.x - g.IW / 2; g.camY = p.y - g.IH * .7;
  return { p, k };
}
function alone(stage, over, seed) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId: 'moss' });
  return Object.assign({ h, g }, duel(g, stage, over, seed));
}
// Beaten the way the game does it; boon cards stay out of the way.
const beat = (g, k) => { k.hp = 0; g.floatKrek.splice(g.floatKrek.indexOf(k), 1); g.burstKrek(k); g.rogueRun.choice = null; };
const frames = (h, seconds, each = () => {}) => { for (let i = 0; i < Math.round(seconds * 60); i++) { h.tick(1000 / 60); h.game.rogueRun.choice = null; each(i / 60); } };
const flowers = g => [...g.bloomBeds.values()].flatMap(bed => [...bed]);

test('the exit plant shoots up from the height it had, faster and faster, and stands whole after three seconds', () => {
  const { h, g, p, k } = alone(5), before = g.plantHeight(p); assert.ok(before > 20 && before < 60);
  beat(g, k); assert.equal(g.exitStalk(), p); assert.equal(g.stalkRise(p), before, 'it starts where it stood');
  let last = before, half = 0; frames(h, 3.4, t => { const now = g.stalkRise(p); assert.ok(now >= last, `${now} after ${last}`); last = now; if (Math.abs(t - 1.7) < .01) half = now; });
  assert.ok(half > 150 && half < 300, `${half} px after 1.7 s`); assert.equal(last, Infinity);
  // A friend's clock may step back a little with each message: the stem does not.
  const two = alone(5); beat(two.g, two.k); two.g.tSec += 1.2; two.g.updateRise(); const high = two.g.stalkRise(two.p); two.g.tSec -= .1; assert.equal(two.g.stalkRise(two.p), high);
});

test('nobody who climbs it overtakes the stem, from the ground or from a gallery', () => {
  for (const up of [0, 60, 150]) {
    const { h, g, p, k } = alone(5, { growth: .2 }); beat(g, k); g.P.y = p.y - up; g.P.x = p.x; g.P.grounded = true; let climbed = 0;
    assert.ok(g.requestClimb(p, true), `the climb starts at once from ${up} px`);
    frames(h, 1.6, () => { if (g.P.st !== 'climb') return; climbed = p.y - g.P.y; g.climb.boost = .5; assert.ok(g.stalkRise(p) >= climbed + 20, `${g.stalkRise(p)} over ${climbed}`); });
    assert.ok(climbed > up + 80, `${climbed} px climbed`);
  }
});

test('earth flies at its foot and under every ledge it breaks through, and petals drift down, all without dice', () => {
  const { h, g, p, k } = alone(4), dice = h.window.Math.random; beat(g, k); g.feathers.length = 0;
  let rolls = 0; h.window.Math.random = () => { rolls++; return dice(); }; const at = [];
  for (let t = 0; t < 2; t += 1 / 60) { g.tSec += 1 / 60; g.updateRise(); g.drawBlooms(); g.drawReturn(); at.push(g.feathers.length); }
  assert.equal(rolls, 0); assert.equal(at[30], 0, 'nothing stirs in the first half second'); assert.ok(at[44] >= 14, 'the ground breaks');
  const L = g.stageLayout(), through = [...L.platforms].filter(q => p.x > q.x && p.x < q.x + q.w && q.y < p.y - 48 && q.y > g.camY - 30);
  assert.equal(through.length, 2, 'two galleries hang over this court');
  // Pieces lie where they were thrown here, because nothing moves them in this test.
  for (const q of through) { const n = [...g.feathers].filter(f => f.heavy && Math.abs(f.y - q.y) < 4).length; assert.ok(n >= 8 && n < 40, `the ledge at ${q.y} breaks once: ${n} pieces`); }
  assert.ok([...g.feathers].some(f => !f.heavy), 'petals');
});

test('flowers stand on open floors only: never in water, in rock or on a ledge buried in the ground', () => {
  for (let stage = 1; stage <= 19; stage++) for (const seed of [1, 2]) {
    const { h, g, k } = alone(stage, {}, seed); beat(g, k); g.tSec += 60;
    const L = g.stageLayout(), xs = [...L.platforms].map(q => q.x), ys = [...L.platforms].map(q => q.y), M = h.window.MaxStageLayout;
    for (g.camX = Math.min(...xs) - 60; g.camX < Math.max(...xs) + 100; g.camX += g.IW) for (g.camY = Math.min(...ys) - 60; g.camY < Math.max(...ys) + 100; g.camY += g.IH) g.drawBlooms();
    const all = flowers(g); assert.ok(all.length > 60, `garden ${stage}: ${all.length} flowers`);
    for (const bed of new Set([...g.bloomBeds.keys()].map(key => Math.floor(key / 4096)))) {
      const own = [...g.bloomBeds].filter(([key]) => Math.floor(key / 4096) === bed).flatMap(([, list]) => [...list].map(f => f.x)); assert.equal(new Set(own).size, own.length, `garden ${stage}: floor ${bed} has a flower twice`);
    }
    for (const f of all) {
      const at = `garden ${stage} seed ${seed} at ${f.x},${f.y}`, pool = g.waterAt(f.x);
      assert.ok(Math.abs(g.floorUnder(f.x, f.y - 3) - f.y) <= 1.5, `${at} stands on ${g.floorUnder(f.x, f.y - 3)}`);
      assert.ok(!M.inRock(L, f.x, f.y - 3), `${at} grows in rock`); assert.ok(!pool || f.y < pool.level, `${at} stands in water`);
    }
  }
});

test('a plant that already stood as a stalk does not grow again, and its flowers open only now', () => {
  const { g, p, k } = alone(5, { growth: 3 }); g.makeStalk(p); g.tSec += 40; beat(g, k);
  assert.ok(g.stalkRise(p) > 1000); let drawn = 0; g.ctx = new Proxy(g.ctx, { get: (t, n) => n === 'drawImage' ? () => { drawn++; } : t[n] });
  g.drawBlooms(); assert.equal(drawn, 0, 'none in the first moment'); g.tSec += 3; g.drawBlooms(); assert.ok(drawn > 5, `${drawn} flowers`);
});

test('a seed sown after a victory without a plant shoots up out of the ground', () => {
  const { h, g, p, k } = alone(5); p.dead = 8; p.health = 0; beat(g, k); assert.equal(g.exitStalk(), null);
  g.gardenPlots.length = 0; g.gardenPlots.push(plot({ id: 902, x: p.x, y: p.y, growth: .05, moisture: 1, health: 1, kind: 3 })); frames(h, .1);
  const q = g.exitStalk(); assert.ok(q && q.id === 902); assert.ok(g.stalkRise(q) < 14, `${g.stalkRise(q)} px`); frames(h, 3.3); assert.equal(g.stalkRise(q), Infinity);
});

test('friends see the same: one cloud, one growth, and a latecomer finds the garden in flower', () => {
  const { host, guest, sync } = pair(5); sync(); const { p, k } = duel(host, 5); sync(); Object.assign(guest.P, { x: p.x - 20, y: p.y }); sync();
  assert.ok(guest.floatKrek.some(q => q.boss)); guest.feathers.length = 0; beat(host, k); sync();
  const own = guest.exitStalk(); assert.equal(own.risen, p.risen); assert.equal(own.rose, p.rose); assert.ok(guest.fell && Math.abs(guest.fell.x - k.x) < 2, 'the guardian fell here too');
  assert.equal(guest.booms.filter(b => b.wide).length, 1); host.tSec += 1.4; sync(); assert.ok(host.stalkRise(p) > 100); assert.ok(Math.abs(guest.stalkRise(guest.exitStalk()) - host.stalkRise(p)) < 1);
  // Whoever comes later sees no growth any more, only the flowers.
  host.tSec += 4; const late = pair(5).guest; late.coopState(JSON.parse(JSON.stringify(host.coopCapture()))); late.feathers.length = 0; late.updateRise();
  assert.equal(late.stalkRise(late.exitStalk()), Infinity); assert.equal(late.feathers.length, 0); late.camX = p.x - late.IW / 2; late.camY = p.y - late.IH * .7; late.drawBlooms(); assert.ok(flowers(late).length > 5);
});

test('the boon cards wait until the plant stands: they neither hide it nor take a key before', () => {
  const { h, g, k } = alone(5); k.hp = 0; g.floatKrek.splice(g.floatKrek.indexOf(k), 1); g.burstKrek(k); const cards = h.window.document.getElementById('perkMenu');
  if (!g.rogueRun.choice) g.grantRogueLevel(); const offered = g.rogueRun.choice.map(p => p.id); assert.ok(offered.length); g.updateRise();
  assert.equal(g.openChoice(), null); assert.equal(g.boonCards(), null); assert.equal(cards.style.visibility, 'hidden'); h.key('keydown', '1'); assert.equal(g.rogueRun.perks[offered[0]] || 0, 0, 'a key takes no card nobody sees');
  g.tSec += 2.5; g.updateRise(); assert.equal(g.openChoice(), g.rogueRun.choice); assert.equal(cards.style.visibility, ''); h.key('keydown', '1'); assert.equal(g.rogueRun.perks[offered[0]], 1);
  // A garden joined later runs on another clock: nothing stays hidden there.
  g.rogueRun.choice = [{ id: offered[1] }]; g.tSec = g.fell.at - 1; assert.ok(g.openChoice());
});

test('the fall of a roaming guardian leaves open cards where they are', () => {
  const { h, g, k } = alone(5); g.rogueRun.next = 1e9; g.grantRogueLevel(); const [first] = g.rogueRun.choice; Object.assign(k, { overstay: true, guardianStage: -1, hp: 0 }); g.floatKrek = []; g.burstKrek(k); g.updateRise();
  assert.ok(g.fell, 'it falls apart like the others'); assert.equal(g.openChoice(), g.rogueRun.choice); assert.equal(h.window.document.getElementById('perkMenu').style.visibility, ''); h.key('keydown', '1'); assert.equal(g.rogueRun.perks[first.id], 1);
});

test('only the guardian of a real garden falls this way', () => {
  const { g, k } = alone(5); g.fell = null; g.guardianFalls({ ...k, boss: false }); assert.equal(g.fell, null); g.guardianFalls({ ...k, finalBoss: true }); assert.equal(g.fell, null);
  g.rogueRun.mode = 'last-seed'; g.guardianFalls(k); assert.equal(g.fell, null); g.rogueRun.mode = 'garden'; g.guardianFalls(k); assert.ok(g.fell);
  const roaming = alone(5); Object.assign(roaming.k, { overstay: true, guardianStage: -1 }); beat(roaming.g, roaming.k); assert.equal(roaming.g.exitStalk(), null); let drawn = 0;
  roaming.g.ctx = new Proxy(roaming.g.ctx, { get: (t, n) => n === 'drawImage' || n === 'fillRect' ? () => { drawn++; } : t[n] }); roaming.g.tSec += .5; roaming.g.drawBlooms(); roaming.g.drawReturn(); assert.equal(drawn, 0);
});
