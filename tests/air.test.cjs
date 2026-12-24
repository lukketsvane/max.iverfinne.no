const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadGame } = require('./game-harness.cjs');
const { enter } = require('./light-trail-walker.cjs');
const { pair } = require('./light-pair.cjs');

const root = path.join(__dirname, '..'), W = 130, H = 173, christmas = () => new Date(2026, 11, 24), summer = () => new Date(2026, 6, 1);

// A canvas that keeps its pixels, with as much as the air needs of one. A pixel is clear ('') or has a colour.
function canvas(width = 0, height = 0) {
  const mix = { 'source-over': (s, d) => s || d, copy: s => s, 'destination-out': (s, d) => s ? '' : d, 'destination-in': (s, d) => s ? d : '', 'source-atop': (s, d) => s && d ? s : d };
  let dx = 0, dy = 0;
  const c = { px: [], getContext: () => g }, size = [width, height];
  ['width', 'height'].forEach((key, i) => Object.defineProperty(c, key, { get: () => size[i], set(v) { size[i] = v; c.px = new Array(size[0] * size[1]).fill(''); } })); c.width = width;
  // Lays at(x, y) over the box given. Two ways of mixing clear everything outside of it.
  const lay = (x, y, w, h, at) => {
    const how = g.globalCompositeOperation, all = how === 'copy' || how === 'destination-in', [cw, ch] = size;
    for (let j = all ? 0 : Math.max(0, y); j < (all ? ch : Math.min(ch, y + h)); j++) for (let i = all ? 0 : Math.max(0, x); i < (all ? cw : Math.min(cw, x + w)); i++) c.px[j * cw + i] = mix[how](i >= x && i < x + w && j >= y && j < y + h ? at(i, j) : '', c.px[j * cw + i]);
  };
  const g = {
    globalCompositeOperation: 'source-over', fillStyle: '#000000',
    setTransform(a, b, d, e, x, y) { dx = x; dy = y; },
    fillRect(x, y, w, h) { const ink = this.fillStyle; lay(x + dx, y + dy, w, h, typeof ink === 'string' ? () => ink : (i, j) => ink.at(i - dx, j - dy)); },
    clearRect(x, y, w, h) { for (let j = Math.max(0, y); j < Math.min(size[1], y + h); j++) c.px.fill('', j * size[0] + Math.max(0, x), j * size[0] + Math.max(0, Math.min(size[0], x + w))); },
    drawImage(from, ...a) { const [sx, sy, w, h, x, y] = a.length > 2 ? a : [0, 0, from.width, from.height, ...a]; lay(x, y, w, h, (i, j) => { const u = i - x + sx, v = j - y + sy; return u >= 0 && u < from.width && v >= 0 && v < from.height ? from.px[v * from.width + u] : ''; }); },
    putImageData(image) { new Uint32Array(image.data.buffer).forEach((v, i) => { c.px[i] = v ? '#' + v.toString(16) : ''; }); },
    createPattern: from => ({ at: (x, y) => from.px[((y % from.height) + from.height) % from.height * from.width + ((x % from.width) + from.width) % from.width] }),
  };
  return c;
}

// Gives the game such canvases and a phone's picture around the point given.
function look({ h, g }, x, y) {
  const make = h.document.createElement, screen = canvas(W, H);
  h.document.createElement = tag => tag === 'canvas' ? canvas() : make(tag);
  h.window.ImageData = class { constructor(...a) { this.data = a.length > 2 ? a[0] : new Uint8ClampedArray(a[0] * a[1] * 4); } };
  g.ctx = screen.getContext(); g.secretToday = ''; Object.assign(g, { IW: W, IH: H, camX: Math.round(x) - 65, camY: Math.round(y) - 120 });
  Object.assign(g.worldWeather, { type: 'clear', intensity: 0, wind: 0 });
  let t = 100;
  // Draws so many pictures and gives the pixels of the last one: colour, x and y in the garden.
  const run = (pictures, layer = 'near', step = .05) => {
    for (let n = 0; n < pictures; n++) { t += step; screen.px.fill(''); g.drawFarAir(t); if (layer === 'near') screen.px.fill(''); if (layer !== 'far') g.drawNearAir(t); }
    return screen.px.flatMap((c, i) => c ? [[c, i % W + g.camX, Math.floor(i / W) + g.camY]] : []);
  };
  return { run, screen, now: () => t };
}

// A painted garden with its real picture.
async function painted(stage) {
  const { decode } = await import('../scripts/figma-sync.mjs'), room = enter(stage, { classId: 'mech' }), { g, L } = room;
  const { width, height, rgba } = decode(fs.readFileSync(path.join(root, L.art.img.src))), px = Array.from({ length: width * height }, (_, i) => rgba[i * 4 + 3] > 127 ? '#rock' : '');
  Object.assign(L.art.img, { complete: true, naturalWidth: width, naturalHeight: height, width, height, px });
  const ax = Math.round(L.art.x), ay = Math.round(L.art.y);
  return { ...room, ...look(room, g.P.x, g.P.y), rock: (x, y) => x >= ax && x < ax + width && y < ay + height && !!px[Math.max(0, y - ay) * width + x - ax] };
}

// A garden of nothing but the ledges given.
function bare(stage, ledges) {
  const h = loadGame({ __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId: 'mech' }); g.rogueRun.world = stage; g.activeStageLayout = null;
  const x = Math.round(g.levelOriginX(stage)), soil = Math.round(g.surfaceY(x)); g.P.x = x; g.P.y = soil;
  Object.assign(g.stageLayout(), { platforms: ledges(x, soil), ladders: [] });
  return { h, g, x, soil, ...look({ h, g }, x, soil) };
}

test('Christmas snow gathers for a minute on the tops of the rock under open air, and nowhere else', async () => {
  const { g, run, rock } = await painted(7); g.secretToday = 'christmas'; run(80);
  const tops = []; for (let y = g.camY; y < g.camY + H; y++) for (let x = g.camX; x < g.camX + W; x++) if (rock(x, y) && !rock(x, y - 1)) tops.push([x, y]);
  const lies = age => { g.airAge = age; return run(80).filter(q => q[0] === '#c3d3e2' || q[0] === '#f2f7fb'); };
  const some = [12, 30, 60].map(lies);
  const top = (x, y) => rock(x, y) && !rock(x, y - 1), flat = (x, y) => top(x, y) && (top(x - 1, y) || top(x + 1, y));
  for (const [, x, y] of some.flat()) assert.ok(flat(x, y) || flat(x, y + 1) || top(x - 2, y + 1) && top(x + 2, y + 1), `snow hangs at ${x},${y}`);
  assert.ok(some[0].length > some[2].length * .1 && some[0].length < some[1].length * .7 && some[1].length > some[2].length * .3 && some[1].length < some[2].length * .7, some.map(s => s.length).join());
  const white = new Set(some[2].map(q => q[1] + ',' + q[2])), covered = tops.filter(q => white.has(q.join())).length / tops.length;
  assert.ok(covered > .3 && covered < .85, `a broken line, not a coat: ${covered}`);
  g.camX += 37; g.camY -= 29; const kept = new Set(lies(60).map(q => q.join())), both = some[2].filter(([, x, y]) => x >= g.camX && y < g.camY + H);
  assert.ok(both.length > 20 && both.every(q => kept.has(q.join())), 'the snow stays where it lies when the view moves');
  g.camX += 90; assert.ok(lies(60).filter(q => q[1] > g.camX + 65).length > 5, 'and lies in the part that comes into view');
  g.secretToday = ''; assert.equal(run(2).length, 0);
});

test('snow lies on the soil beside a pond, but not on its bed', () => {
  const { g, x, run } = bare(6, () => []); let at = x; while (!g.waterAt(at)) at++; Object.assign(g, { camX: at - 65, camY: Math.round(g.surfaceY(at)) - 100 }); g.P.x = at - 200; g.secretToday = 'christmas'; run(1); g.airAge = 60;
  const wet = run(80).reduce((n, [, X, Y]) => { const pond = g.waterAt(X); n[pond && Y >= Math.round(pond.level) ? 1 : 0]++; return n; }, [0, 0]); assert.ok(wet[0] > 10, wet.join()); assert.equal(wet[1], 0);
});

test('feet clear the snow, and it comes back when they have gone', async () => {
  const { g, run } = await painted(7); g.secretToday = 'christmas'; run(1); g.airAge = 60;
  const [, x, y] = run(80).find(([c, x, y]) => c === '#c3d3e2' && Math.abs(x - g.P.x) > 12 && g.floorUnder(x, y - 8) === y), home = g.P.x;
  const near = list => list.filter(q => Math.abs(q[1] - x) < 4 && Math.abs(q[2] - y) < 4).length, full = near(run(1)); assert.ok(full > 3);
  Object.assign(g.P, { x, y }); assert.equal(near(run(20)), 0, 'nothing lies where the gardener stands');
  g.P.x = home; assert.ok(near(run(160)) <= full / 2, 'the footprint stays for a while'); assert.equal(near(run(900)), full);
});

test('the snow of a garden belongs to it: a new one starts bare, a second chance keeps it, a late guest finds it', () => {
  const { h, g, run } = bare(8, () => []); g.secretToday = 'christmas'; run(200); assert.ok(g.airAge > 9);
  const age = g.airAge; g.rogueRun.fell = 8; g.rogueRun.worldElapsed = 0; run(1); assert.ok(g.airAge > age, 'the last plant fell');
  g.enterLevel(9, 'local', true); run(1); assert.ok(g.airAge < 1); assert.equal(g.airTreads.length < 3, true);
  g.rogueRun.worldElapsed = 45; g.activeStageLayout = null; run(1); assert.ok(g.airAge >= 45 && g.airAge < 46, 'who comes later sees what has fallen before');
});

const rain = (g, intensity = .7) => Object.assign(g.worldWeather, { type: 'rain', intensity, wind: 0 });

test('under an open sky rain falls in the distance and breaks on the tops of the rock', async () => {
  const { g, run, rock } = await painted(7), top = (x, y) => rock(x, y) && !rock(x, y - 1); rain(g); run(80);
  assert.ok(run(1, 'far').length > 60, 'streaks in the distance');
  const drops = Array.from({ length: 12 }, () => run(3)).flat(); assert.ok(drops.length > 12, `${drops.length} drops`);
  for (const [, x, y] of drops) assert.ok(top(x, y) || top(x - 1, y + 1) || top(x + 1, y + 1), `a drop breaks in the air at ${x},${y}`);
  g.secretToday = 'christmas'; run(400); assert.ok(g.airShow.rain < .05, 'snow falls instead at Christmas');
});

test('under ground nothing rains: water drips from below the ledges on the first floor under them', () => {
  const { g, x, soil, run } = bare(6, (x, soil) => [{ id: 'a', x: x - 40, y: soil - 80, w: 80, depth: 6, style: 'stone' }]); rain(g, .9);
  assert.equal(run(60, 'far').length, 0);
  const seen = Array.from({ length: 400 }, () => run(1)).flat(), under = seen.filter(q => Math.abs(q[1] - x) < 36), below = under.filter(q => q[2] >= soil - 80);
  assert.ok(below.length > 100); assert.equal(Math.min(...below.map(q => q[2])), soil - 80 + 12, 'a drop swells at the underside, and none falls through the ledge');
  for (const [, X, Y] of below) assert.ok(Y <= g.surfaceY(X) + 1, `a drop falls into the soil at ${X - x},${Y - soil}`);
  assert.ok(below.some(q => q[2] >= Math.round(g.surfaceY(q[1])) - 1), 'and breaks on it'); assert.ok(under.some(q => q[2] === soil - 81), 'the ceiling drips on the ledge');
});

test('a drop that falls into a pond leaves a ring on the water', () => {
  const { g, x, run } = bare(6, () => []); run(1); let at = x; while (!g.waterAt(at) || g.waterAt(at + 12) !== g.waterAt(at) || g.waterAt(at - 12) !== g.waterAt(at)) at += 7;
  const level = Math.round(g.waterAt(at).level), rows = {}, fill = g.ctx.fillRect; g.airTips = [{ x: at, y: level - 60, h: .2 }]; Object.assign(g, { camX: at - 65, camY: level - 100 });
  g.ctx.fillRect = (X, Y, w, r) => { for (let i = 0; i < w * r; i++) (rows[Y + Math.floor(i / w) + g.camY] ||= new Set()).add(X + i % w + g.camX - at); };
  for (let t = 0; t < 12; t += .008) g.drawDrips(t, 1);
  g.ctx.fillRect = fill; assert.deepEqual([...rows[level - 1]], [0], 'no splash above the water');
  assert.ok(rows[level].size > 6 && [...rows[level]].every(i => rows[level].has(-i)), 'a ring that widens to both sides'); assert.equal(Math.max(...Object.keys(rows)), level);
});

test('what drips in the paintings hangs there: air or the dark is below', async () => {
  const { decode } = await import('../scripts/figma-sync.mjs');
  for (const stage of [2, 3, 5, 9]) {
    const { g, L } = enter(stage), { width, rgba } = decode(fs.readFileSync(path.join(root, L.art.img.src))), tips = g.AIR_TIPS[stage];
    const light = (x, y) => { const i = (y * width + x) * 4; return rgba[i + 3] > 127 ? rgba[i] * .3 + rgba[i + 1] * .59 + rgba[i + 2] * .11 : -9; };
    assert.ok(tips.length > 30);
    for (let i = 0; i < tips.length; i += 2) assert.ok([1, 2, 3, 4].every(d => light(tips[i], tips[i + 1]) > light(tips[i], tips[i + 1] + d) + 5), `garden ${stage}: ${tips[i]},${tips[i + 1]}`);
  }
});

test('fog lies in banks on every floor, thins out upwards and never ends in an upright edge', () => {
  const { g, x, soil, run } = bare(6, (x, soil) => [{ id: 'wide', x: x - 60, y: soil - 76, w: 100, depth: 6 }, { id: 'short', x: x + 46, y: soil - 60, w: 14, depth: 6 }]);
  Object.assign(g.secrets, { world: 6, event: 'fog' }); run(300);
  const high = {}; let edge = 0;
  for (let n = 0; n < 25; n++) {
    const list = run(30), fog = new Set(list.map(([, X, Y]) => X + ',' + Y));
    for (const [, X, Y] of list) {
      const floor = g.airColumn(X).map(f => f.y).find(y => Y < y + 6 && Y >= y - 42); assert.ok(floor != null, `fog without a floor at ${X - x},${Y - soil}`);
      const on = floor < soil - 70 ? 'wide' : floor < soil - 50 ? 'short' : 'soil'; (high[on] ||= new Array(48).fill(0))[floor + 6 - Y]++;
    }
    for (let X = g.camX; X < g.camX + W - 1; X++) for (let Y = g.camY, tall = 0; Y < g.camY + H; Y++) edge = Math.max(edge, tall = fog.has(X + ',' + Y) !== fog.has(X + 1 + ',' + Y) ? tall + 1 : 0);
  }
  const part = (on, a) => high[on].slice(a, a + 8).reduce((s, v) => s + v, 0); assert.deepEqual(Object.keys(high).sort(), ['short', 'soil', 'wide']);
  for (const on of ['wide', 'soil']) assert.ok(part(on, 6) > part(on, 14) && part(on, 14) > part(on, 22) && part(on, 22) > part(on, 30), high[on].join());
  assert.equal(part('short', 18), 0, 'a short ledge carries a low puff'); assert.ok(edge < 12, `an upright edge of ${edge} pixels`);
});

test('a bank climbs a step in the floor as a slope, not as a stair', () => {
  const { g, x, soil, run } = bare(6, (x, soil) => [{ id: 'low', x: x - 60, y: soil - 70, w: 60, depth: 6 }, { id: 'high', x, y: soil - 78, w: 60, depth: 6 }]);
  Object.assign(g.secrets, { world: 6, event: 'fog' }); run(300);
  const seen = {}, under = [];
  for (let n = 0; n < 40; n++) for (const [, X, Y] of run(30)) if (Y < soil - 50) (seen[X - x] ||= {})[Y - soil] = (seen[X - x][Y - soil] || 0) + 1;
  for (let X = -30; X <= 30; X++) { const most = Math.max(...Object.values(seen[X])); under.push(Math.max(...Object.keys(seen[X]).filter(Y => seen[X][Y] > most / 2).map(Number))); }
  assert.ok(under[0] - under[60] >= 7, 'the bank lies on both ledges'); assert.ok(under.every((Y, i) => !i || Math.abs(Y - under[i - 1]) <= 2), under.join());
});

test('in the real gardens no bank breaks off at the rim of a pool or below the end of a ledge', () => {
  for (const stage of [5, 14, 18]) {
    const { h, g, L } = enter(stage), o = Math.round(L.origin) - 500; look({ h, g }, g.P.x, g.P.y); g.drawFarAir(1);
    const c = Array.from({ length: 1000 }, (_, i) => g.airColumn(o + i));
    for (let i = 1; i < 999; i++) for (const f of c[i - 1]) {
      const here = c[i].find(q => Math.abs(q.y - f.y) <= 4);
      assert.ok(here || !c[i + 1].some(q => Math.abs(q.y - f.y) <= 4), `garden ${stage}: a slit at ${i - 500}`);
      assert.ok(!here || Math.abs(here.tall - f.tall) <= 5, `garden ${stage}: ${f.tall} beside ${here?.tall} at ${i - 500}`);
    }
  }
});

test('weather in the distance is drawn after the backdrop and before the rock', () => {
  const { h, g, L } = enter(7, { classId: 'mech' }), order = []; look({ h, g }, g.P.x, g.P.y); g.secretClock = summer;
  for (const img of [L.art.img, L.backdrop.img]) Object.assign(img, { complete: true, naturalWidth: 900, naturalHeight: 500 });
  g.ctx = new Proxy({}, { get: (own, key) => key in own ? own[key] : key === 'drawImage' ? img => order.push(img === L.art.img ? 'rock' : img === L.backdrop.img ? 'backdrop' : '') : key === 'fillRect' ? (x, y, w, i) => order.push(w === 1 && i > 2 && i < 5 ? 'rain' : '') : key === 'measureText' ? s => ({ width: s.length }) : () => ({ addColorStop() {} }) });
  for (let n = 0; n < 60; n++) { order.length = 0; Object.assign(g.worldWeather, { type: 'rain', target: 'rain', intensity: .7, targetI: .7 }); h.tick(50); }
  const first = order.indexOf('rain'), rock = order.indexOf('rock'); assert.ok(first > order.indexOf('backdrop') && first < rock, order.filter(Boolean).slice(0, 5).join());
  assert.ok(order.slice(0, rock).filter(q => q === 'rain').length > 10); assert.equal(order.slice(rock).includes('rain'), false, 'none in front');
});

test('in a garden without a painted distance, flakes fall behind the ground, and in the first one before its picture of the distance', () => {
  for (const stage of [6, 1]) {
    const { h, g, x, soil } = bare(stage, () => []), order = [], own = {}; g.secretClock = christmas;
    h.window.MaxLevelScenes = { presentation: L => L, draw: (...a) => order.push(a[7]) }; h.window.MaxPlaces = { ...h.window.MaxPlaces, drawGround: () => order.push('ground') };
    g.ctx = new Proxy(own, { get: (q, key) => key in q ? q[key] : key === 'fillRect' ? () => q.fillStyle === '#e6eef6' && order.push('flake') : key === 'measureText' ? t => ({ width: t.length }) : () => ({ addColorStop() {} }) });
    for (let n = 0; n < 30; n++) { order.length = 0; h.tick(50); }
    const at = name => order.indexOf(name); assert.ok(at('flake') >= 0 && order.lastIndexOf('flake') < at('ground'), order.slice(0, 9).join()); assert.equal(at('flake') < at('before-ground'), stage > 1, order.slice(0, 9).join());
  }
});

test('the air only draws: the weather and the dice stay as they are, and nothing moves in a pause', () => {
  for (const type of ['rain', 'mist', 'wind', 'spore', 'frost', 'ember']) {
    const { h, g, run, now } = bare(16, (x, soil) => [{ id: 'a', x: x - 40, y: soil - 60, w: 80, depth: 6 }]), random = h.window.Math.random; let dice = 0;
    h.window.Math.random = () => { dice++; return random(); }; g.secretToday = 'christmas'; Object.assign(g.worldWeather, { type, intensity: .7, wind: .8 });
    const before = JSON.stringify([g.worldWeather, g.secrets, g.P.x, g.P.y]), first = run(150); assert.equal(JSON.stringify([g.worldWeather, g.secrets, g.P.x, g.P.y]), before); assert.equal(dice, 0);
    const still = () => { const px = []; for (const draw of [g.drawFarAir, g.drawNearAir]) { g.ctx.clearRect(0, 0, W, H); draw(now()); px.push(run(0).join()); } return px.join() + JSON.stringify([g.airLeaves, g.airAge]); };
    for (let n = 0; n < 60; n++) still(); assert.equal(still(), still(), type); assert.ok(first.length > 0);
  }
});

test('a friend sees the weather of the garden too, from the time and the values that the host sends', () => {
  const { host, guest, sync, phone } = pair(6); host.enterLevel(6, 'local', true); Object.assign(host.worldWeather, { type: 'rain', target: 'rain', intensity: .8, targetI: .8 }); host.rogueRun.worldElapsed = 50; phone.window.ImageData = class {}; guest.secretClock = summer; sync();
  for (let n = 0; n < 40; n++) { phone.tick(50); if (n % 4 === 0) sync(); }
  assert.equal(guest.airLayout.stage, 6); assert.ok(guest.airShow.rain > .5, `${guest.airShow.rain}`); assert.ok(guest.airTips.length > 50); assert.ok(guest.airAge > 50);
});

test('wind carries leaves along the floors in gusts, but none where nothing grows', () => {
  const { g, x, run } = bare(16, (x, soil) => [{ id: 'a', x: x - 60, y: soil - 60, w: 120, depth: 6 }]); Object.assign(g.worldWeather, { type: 'wind', intensity: .8, wind: 1 }); run(1); let most = 0, moved = 0, fast = 0, slow = 0;
  for (let n = 0; n < 900; n++) {
    const old = new Map(g.airLeaves.map(q => [q, q.x])); run(1); most = Math.max(most, g.airLeaves.length);
    for (const q of g.airLeaves) { assert.ok(q.y <= g.floorUnder(q.x, q.y - 8), 'through the floor'); if (old.has(q)) { const d = q.x - old.get(q); assert.ok(d >= 0, 'against the wind'); moved++; if (g.airGust > .8) fast = Math.max(fast, d); if (g.airGust < .1) slow = Math.max(slow, d); } }
  }
  assert.ok(most > 3 && most < 17, `${most} leaves`); assert.ok(moved > 100 && fast > slow * 2, `${fast} in a gust, ${slow} between them`);
  const cave = bare(11, () => []); Object.assign(cave.g.worldWeather, { type: 'wind', intensity: .8, wind: 1 }); cave.run(300); assert.equal(cave.g.airLeaves.length, 0);
});

test('High Tide, Night Relay, the flat room and the last garden keep their picture', () => {
  const all = g => { g.secretToday = 'christmas'; Object.assign(g.secrets, { world: g.rogueRun.world, event: 'fog' }); rain(g); };
  for (const mode of ['high-tide', 'night-relay']) { const h = loadGame({ __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId: 'mech', mode }); const { run } = look({ h, g }, g.P.x, g.P.y); all(g); assert.equal(run(40, 'both').length, 0, mode); }
  const last = bare(20, () => []); all(last.g); assert.equal(last.run(60).length, 0); last.g.secretToday = ''; assert.equal(last.run(60, 'far').length, 0, 'no haze and no rain before its sky');
});

test('a long run leaves little behind, never does two large pieces of work in one picture and is always ready in time', async () => {
  const { h, g, run } = await painted(7), make = h.document.createElement; let work = 0, most = 0, squares = 0; g.secretToday = 'christmas'; Object.assign(g.secrets, { world: 7, event: 'fog' }); run(1); g.airAge = 60; run(160);
  h.document.createElement = tag => { const c = make(tag), G = c.getContext('2d'), put = G.putImageData; if (put) G.putImageData = (...a) => { work++; put.apply(G, a); }; return c; }; g.airSheets = {}; run(2);
  for (let n = 0; n < 300; n++) {
    const had = new Map([...g.airSquares].map(([k, q]) => [k, q.key])); work = 0; g.camX += 2; g.camY += n % 2; g.P.x += 2; g.P.y = g.floorUnder(g.P.x, g.P.y - 40); run(1, 'near', 1 / 45);
    for (const [k, q] of g.airSquares) { if (had.get(k) !== q.key) work++; if (!q.key) assert.ok(q.x > g.camX + W || q.x < g.camX - 64 || q.y > g.camY + H || q.y < g.camY - 64, 'snow comes too late'); }
    most = Math.max(most, work); squares = Math.max(squares, g.airSquares.size);
  }
  assert.equal(most, 1); assert.ok(squares < 50, `${squares} squares`); assert.ok(g.airTreads.length > 5 && g.airTreads.length <= 60);
});
