const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./game-harness.cjs');

const POND = -213, root = path.join(__dirname, '..');
// Garden 1 with nobody at its pond but the gardener.
function garden(classId = 'mech') {
  const h = loadGame({ __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId });
  const pond = g.waterAt(POND); pond.pop = true;
  h.step = (n = 1) => { for (let i = 0; i < n; i++) { g.gardenRaidT = 99; h.tick(16); } };
  h.put = (x, up = 0) => { Object.assign(g.P, { x, y: g.bodyFloorY(x, 0) - up, vx: 0, vy: 0, st: 'free', grounded: !up, platform: null }); g.task = null; };
  return Object.assign(h, { g, pond });
}
// A friend beside the gardener, on the device of the host or of a guest. He is moved by hand.
function friend(host) {
  const h = garden(), ids = ['a', 'b'], members = ids.map((id, i) => ({ id, slot: i + 1, ready: true, classId: 'mech' }));
  h.g.beginCoop({ host, user: { id: 'a' }, room: { id: 'room', host: host ? 'a' : 'b', members }, action: () => true, tick() {}, fail(reason) { throw Error(reason); } });
  h.put(POND + 120); const m = h.g.coop.members.b; let vy = 0;
  h.move = (x, up) => { m.avatar = { ...h.g.coopAvatar(), x, y: h.g.bodyFloorY(x, 0) - up, vx: 0, vy: 0, grounded: !up }; h.step(); };
  h.fall = up => { m.draw = null; vy = 0; for (let i = 0; i < 90 && !h.g.waterRings.length; i++) { h.move(POND, up); vy += 480 * .016; up = Math.max(0, up - vy * .016); } };
  return h;
}
const widest = g => Math.max(0, ...g.waterRings.map(q => q.r));

test('the harder a gardener hits the water, the wider the ring and the more drops', () => {
  const seen = [18, 26, 60].map(up => { const h = garden(); h.put(POND, up); h.step(); assert.equal(h.g.waterRings.length, 0); for (let i = 0; i < 90 && !h.g.waterRings.length; i++) h.step(); return [widest(h.g), h.g.waterDrops.length]; });
  assert.ok(seen[0][0] > 0 && seen[0][0] < seen[1][0] && seen[1][0] < seen[2][0], JSON.stringify(seen));
  assert.ok(seen[0][1] > 0 && seen[0][1] < seen[1][1] && seen[1][1] < seen[2][1], JSON.stringify(seen));
});

test('a friend splashes the same way on the device of the host and of a guest', () => {
  for (const host of [true, false]) {
    const [low, high] = [20, 140].map(up => { const h = friend(host); h.fall(up); return [widest(h.g), h.g.waterDrops.length]; });
    assert.ok(low[0] > 0 && low[0] < high[0] && low[1] < high[1], `host ${host}: ${low}, ${high}`);
  }
});

test('wading leaves rings and pushes a bow wave ahead, standing still does neither', () => {
  const h = garden(), { g } = h; h.put(POND - 20); h.step(60); assert.equal(g.waterRings.length, 0); assert.equal(g.waders[0].bow, 0);
  h.key('keydown', 'ArrowRight'); h.step(70); assert.ok(g.waterRings.length >= 2); assert.equal(g.waders[0].bow, 1);
  assert.ok(g.waterRings.every(q => q.x < g.P.x), 'the rings stay behind');
});

test('whoever climbs out drips for two seconds and leaves prints that dry within eight', () => {
  const h = garden(), { g, pond } = h; h.put(pond.cx + pond.hw - 12); h.step(5); h.key('keydown', 'ArrowRight');
  for (let i = 0; i < 200 && g.waterRow(pond, g.P.x, g.P.y) !== null; i++) h.step();
  const falling = () => g.waterDrops.length; let last = 0;
  for (let i = 0; i < 250; i++) { h.step(); if (falling()) last = i * .016; }
  assert.ok(last > 1.6 && last < 2.6, `the last drop fell after ${last} s`);
  assert.ok(g.wetPrints.filter(q => q.dots.length > 1).length >= 5, `${g.wetPrints.length} prints`);
  h.key('keyup', 'ArrowRight'); h.step(8 / .016); assert.equal(g.wetPrints.length, 0);
});

test('a wet print follows the soil under it and ends where its ledge does', () => {
  const { g } = garden(), row = x => Math.round(g.bodyFloorY(x, 0)); let x = 288; while (row(x - 2) === row(x + 1)) x++;
  g.wetFloor(x, row(x), 4, '#fff'); assert.deepEqual(Array.from(g.wetPrints[0].dots, d => [...d]), [-2, -1, 0, 1].map(i => [x + i, row(x + i)]));
  const ledge = g.stageLayout().platforms.find(p => p.id === '1:d2'), end = ledge.x + ledge.w; g.wetFloor(end, ledge.y, 4, '#fff');
  assert.deepEqual(Array.from(g.wetPrints[1].dots, d => [...d]), [[end - 2, ledge.y], [end - 1, ledge.y]]);
});

test('a friend who climbs out leaves prints as well', () => {
  for (const host of [true, false]) {
    const h = friend(host); for (let i = 0; i < 10; i++) h.move(POND, 0); for (let x = POND; x < POND + 100; x += 1.2) h.move(x, 0);
    assert.ok(h.g.wetPrints.length >= 5, `host ${host}: ${h.g.wetPrints.length}`);
    if (host) assert.ok(!JSON.stringify(h.g.coopCapture()).includes('wade'), 'and nothing of it is sent');
  }
});

test('a bomb rings the water where it lies and where it goes off, for a guest who only sees it as well', () => {
  const h = friend(false), { g } = h; h.step(3); assert.equal(g.waterRings.length, 0);
  g.bombs = [{ x: POND, y: h.pond.level, st: 'water', t: 0, fuse: 2 }]; h.step(); assert.equal(g.waterRings.length, 1); h.step(70); assert.equal(g.waterRings.length, 0, 'it lies still');
  g.bombs = []; h.step(); assert.ok(g.waterRings.length >= 3 && g.waterDrops.length > 6);
  const solo = garden(); solo.put(POND); solo.step(3); solo.g.throwBomb({ x: solo.g.P.x, y: solo.g.P.y }); solo.step(2); assert.equal(solo.g.waterRings.length, 1, 'at the feet of whoever sets it down');
});

test('water, drops and prints hold still while the game is paused', () => {
  const h = garden(), { g } = h; h.put(POND, 60); for (let i = 0; i < 90 && !g.waterRings.length; i++) h.step(); h.step(4);
  const now = () => JSON.stringify([g.waterRings.map(q => q.t), g.waterDrops, g.wetPrints, g.tSec]), before = now();
  g.menuPaused = true; h.step(30); assert.equal(now(), before); g.menuPaused = false; h.step(); assert.notEqual(now(), before);
});

test('a very long bath leaves only a few rings, drops and prints, and a new garden or run starts dry', () => {
  const h = garden(), { g, pond } = h, edge = pond.cx + pond.hw; let most = [0, 0, 0];
  const count = () => [g.waterRings.length, g.waterDrops.length, g.wetPrints.length];
  for (let i = 0; i < 4000; i++) {
    const s = i % 40, x = edge + (s < 20 ? s - 10 : 30 - s) * 2; Object.assign(g.P, { x, y: g.bodyFloorY(x, 0) - (s % 10 < 5 ? (s % 5) * 5 : 0), grounded: s % 10 >= 5 }); g.updateWater(.033);
    most = most.map((v, k) => Math.max(v, count()[k]));
  }
  assert.ok(most.every(n => n > 0) && most[0] <= 20 && most[1] <= 60 && most[2] <= 40, `${most}`);
  g.rogueRun.world = 2; g.updateWater(.016); assert.deepEqual(count(), [0, 0, 0]);
  g.rogueRun.world = 1; g.updateWater(.016); g.wetPrints.push({ dots: [], t: 0 }); g.resetRogueRun('again', { classId: 'mech' }); g.updateWater(.016); assert.deepEqual(count(), [0, 0, 0]);
});

test('the mirror image takes only what stands above the water, turned over', () => {
  const h = garden(), { g, pond } = h; h.put(POND); h.step(120); const f = g.waterFace(pond), screen = {}, rows = [], turned = [];
  g.ctx.canvas = screen; g.ctx.drawImage = (...a) => { if (a[0] === screen) rows.push(a); }; g.ctx.setTransform = (...a) => turned.push(a);
  for (let i = 0; i < 2; i++) { g.camX = Math.round(g.P.x - g.IW / 2); g.camY = Math.round(pond.level - g.IH + 40); g.mirrorWater(i); }
  const line = f.line - 1 - g.camY; assert.deepEqual([...turned[0]], [1, 0, 0, -1, 0, line]);
  assert.equal(rows.reduce((n, a) => n + a[4], 0), 26); let next = line;
  for (const [, sx, sy, sw, sh, dx, dy, dw, dh] of rows) { assert.equal(sy + sh, next); next = sy; assert.deepEqual([sx, sw, dy, dw, dh], [0, g.IW, sy, g.IW, sh]); assert.ok(Number.isInteger(dx) && Math.abs(dx) <= 2); }
  const sheet = g.waterSlots[0].canvas; assert.deepEqual([sheet.width, sheet.height], [g.IW, g.IH], 'copying to a small canvas can halve the pictures per second');
});

test('a body meets the water at the line, in the painted pools at the waist, and beside it stays dry', () => {
  const { g, pond } = garden(), f = g.waterFace(pond);
  assert.equal(g.waterRow(pond, POND, pond.level + 12), pond.level); assert.equal(g.waterRow(pond, POND, pond.level - 3), null);
  assert.equal(g.waterRow(null, POND, 0), null); assert.equal(g.waterRow(pond, f.to + 2, pond.level + 12), null);
  f.flat = true; assert.equal(g.waterRow(pond, POND, pond.level + 30), pond.level + 18); assert.equal(g.waterRow(pond, POND, pond.level + 5), pond.level);
});

test('every pond is darker than the floor around it and wears the colours of its garden', () => {
  const lum = c => { const v = c.startsWith('#') ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : c.match(/\d+/g).map(Number); return v[0] * .3 + v[1] * .59 + v[2] * .11; };
  const { g } = garden(), seen = new Set();
  for (const [world, off] of [[1, POND], [2, -1045], [4, -2507], [6, -1652], [11, 1916], [14, -419], [16, -948]]) {
    g.rogueRun.world = world; g.stageLayout(); const p = g.waterAt((world > 1 ? g.levelOriginX(world) : 0) + off), f = g.waterFace(p), [light, mid] = g.groundInk();
    assert.ok(lum(f.deep) < lum(f.tint) && lum(f.tint) < lum(mid) * .85 && lum(f.top) < lum(light), `garden ${world}: ${f.deep} ${f.tint} ${f.top}, floor ${mid} ${light}`); seen.add(f.tint);
  }
  assert.equal(seen.size, 7);
});

test('every painted pool has its own colours in the table and in the painting, where the mirror lies', async () => {
  const { decode } = await import('../scripts/figma-sync.mjs'), h = loadGame({ __scenes: true }), g = h.game, stages = h.window.MaxSceneLevels.stages;
  for (const [stage, s] of Object.entries(stages)) {
    assert.equal(!!g.WATER_PAINT[stage], s.pools.length > 0, `garden ${stage}`); if (!s.pools.length) continue;
    const [inks, , ...lines] = g.WATER_PAINT[stage], art = decode(fs.readFileSync(path.join(root, s.art))); assert.equal(lines.length, s.pools.length);
    s.pools.forEach(([x0, x1, level], i) => {
      let wet = 0, n = 0;
      for (let y = level + lines[i] + 1; y < level + lines[i] + 13; y++) for (let x = x0; x < x1; x++, n++) { const o = (y * art.width + x) * 4; if (inks.includes('#' + art.rgba.subarray(o, o + 3).toString('hex'))) wet++; }
      assert.ok(wet / n > .15, `garden ${stage}, pool ${i}: ${(wet / n).toFixed(2)}`);
    });
  }
});

test('the last court and the relic modes keep their own water', () => {
  const h = garden(), { g } = h, screen = {}; let mirrored = 0;
  g.ctx.canvas = screen; g.ctx.drawImage = a => { if (a === screen) mirrored++; };
  const look = (world, off) => { g.rogueRun.world = world; const x = (world > 1 ? g.levelOriginX(world) : 0) + off; h.put(x); Object.assign(g, { camX: x - g.IW / 2, camY: g.P.y - g.IH / 2 }); mirrored = 0; h.step(4); return mirrored; };
  assert.ok(look(1, POND) > 0); assert.equal(look(20, 840), 0); assert.ok(g.waterSlots.length > 0, 'though rings show there');
  for (const mode of ['high-tide', 'night-relay']) {
    g.resetRogueRun('test', { classId: 'mech', mode }); g.waterSlots = []; mirrored = 0;
    const b = Math.floor(g.P.x / g.POND_B); g.pondCache[b] = { ...h.pond, b, cx: g.P.x, authored: false, level: Math.round(g.P.y) };
    h.step(4); assert.equal(mirrored, 0, mode); assert.equal(g.waterSlots.length, 0);
  }
});

test('drawing the water rolls none of the dice the garden is made with', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'water.inc.js'), 'utf8'), /Math\.random/);
});
