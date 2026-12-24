'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

// A garden seen from the middle of the place where the pests fall.
function garden(stage) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('test', { classId: 'mech' }); g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null; g.stageLayout(); g.floatKrek.length = 0;
  g.camX = g.P.x - g.IW / 2; g.camY = g.P.y - g.IH * .7;
  return { h, g };
}
const pest = (g, over) => Object.assign(g.makeKrek(1, false, 0), { kind: 0, x: g.P.x + 20, y: g.P.y - 50, vx: 0, vy: 0, scout: false, raid: true }, over);
function fall(g, seconds) { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) g.updateFallenPests(1 / 60); }

test('a beaten pest of every kind falls to the floor below it, lies there and is gone after a while', () => {
  const { g } = garden(5); g.gardenPlots.push(plot({ x: g.P.x }));
  const L = g.stageLayout(), ledge = L.platforms.find(p => !p.solid && p.w > 40 && !L.platforms.some(q => q !== p && q.x < p.x + p.w && q.x + q.w > p.x && q.y < p.y && q.y > p.y - 70));
  g.camX = ledge.x + ledge.w / 2 - g.IW / 2; g.camY = ledge.y - 80;
  for (const kind of [0, 1, 2, 3, 4, 5, 6, 9, 10, 11]) {
    g.fallenPests.length = 0; const k = pest(g, { kind, x: ledge.x + ledge.w / 2, y: ledge.y - 45, hp: 0 }); g.burstKrek(k);
    assert.equal(g.fallenPests.length, 1, `kind ${kind}`); const q = g.fallenPests[0];
    fall(g, .35); assert.ok(q.y > k.y && !q.lies, `kind ${kind} is on its way`); fall(g, 1.15);
    assert.ok(q.lies, `kind ${kind} lies`); assert.equal(q.y, ledge.y - 5); fall(g, 2.1); assert.equal(g.fallenPests.length, 0);
  }
});

test('a blast throws the body away from itself, and a wall stops it', () => {
  const { g } = garden(5), at = { x: g.P.x + 20, y: g.P.y - 30 };
  for (const side of [-1, 1]) {
    g.fallenPests.length = 0; g.booms.length = 0; g.booms.push({ x: at.x - side * 12, y: at.y + 4, t: 0 }); g.dropPest(pest(g, { ...at, vx: -side * 40 })); fall(g, .3);
    assert.ok((g.fallenPests[0].x - at.x) * side > 6, `side ${side}: ${g.fallenPests[0].x - at.x}`);
  }
  const L = g.stageLayout(), wall = { id: 'w', solid: true, x: at.x + 6, y: at.y - 80, w: 40, h: 200 }; Object.assign(L, { platforms: [wall] });
  g.fallenPests.length = 0; g.booms.length = 0; g.booms.push({ x: at.x - 12, y: at.y, t: 0 }); g.dropPest(pest(g, at)); fall(g, .6);
  assert.ok(g.fallenPests[0].x < wall.x + .5, `${g.fallenPests[0].x - wall.x}`);
});

test('a body that falls into water splashes and is gone', () => {
  const { g } = garden(9); let pool = null;
  for (let x = g.levelOriginX(9) - 500; x < g.levelOriginX(9) + 600 && !pool; x += 4) if (g.waterAt(x)) pool = { x: x + 12, level: g.waterAt(x).level };
  g.camX = pool.x - g.IW / 2; g.camY = pool.level - 80; g.dropPest(pest(g, { x: pool.x, y: pool.level - 20 })); fall(g, 1);
  assert.equal(g.fallenPests.length, 0); assert.ok([...g.swanRipples].some(r => r.kind === 'splash' && Math.abs(r.x - pool.x) < 20));
});

test('the fall is only drawn: no dice are thrown for it and nothing of it is sent', () => {
  const { h, g } = garden(5), before = JSON.stringify(g.coopCapture ? Object.keys(g.rogueRun) : 0); let rolls = 0; const dice = h.window.Math.random;
  h.window.Math.random = () => { rolls++; return dice(); };
  const k = pest(g, {}); rolls = 0; g.dropPest(k); fall(g, 4); assert.equal(rolls, 0); assert.equal(JSON.stringify(Object.keys(g.rogueRun)), before);
  for (const over of [{ boss: true }, { leaving: 1 }, { crownGuard: true }, { kind: 8 }, { x: g.P.x + 900 }]) { g.dropPest(pest(g, over)); assert.equal(g.fallenPests.length, 0, JSON.stringify(over)); }
  for (let i = 0; i < 20; i++) g.dropPest(pest(g, {})); assert.equal(g.fallenPests.length, 8);
  g.rogueRun.world = 6; fall(g, .1); assert.equal(g.fallenPests.length, 0, 'the next garden starts clean');
});

test('a friend sees the beaten pest fall too, but not one that has got away', () => {
  const { host, guest, sync } = pair(5); sync(); Object.assign(host.P, { x: guest.P.x, y: guest.P.y }); sync(); guest.camX = guest.P.x - guest.IW / 2; guest.camY = guest.P.y - guest.IH * .7;
  const send = over => { host.floatKrek.length = 0; host.floatKrek.push(pest(host, { x: host.P.x + 30, ph: 1.25, ...over })); sync(); guest.fallenPests.length = guest.feathers.length = 0; host.floatKrek.length = 0; sync(); return guest.fallenPests.length; };
  assert.equal(send({}), 1); assert.ok(guest.feathers.length > 8, 'and its feathers fly');
  assert.equal(send({ stolen: 1, stoleAt: host.P.x + 30 - 250 }), 0, 'a thief with its seeds'); assert.equal(send({ stolen: 1, stoleAt: host.P.x }), 1, 'a caught thief');
  assert.equal(send({ leaving: 1, flee: 1 }), 0); assert.equal(send({ x: host.P.x + 160 }), 0);
  host.floatKrek.length = 0; host.floatKrek.push(pest(host, { ph: 2.5 })); sync(); sync(); assert.equal(guest.fallenPests.length, 0, 'while it lives nothing falls');
});
