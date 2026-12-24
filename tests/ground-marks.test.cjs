const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');

// A garden with one ledge of 60 px, 70 px above the soil, and a list of all that is painted, in world pixels.
function room(world = 5, platforms) {
  const h = loadGame({ __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId: 'mech' }); g.rogueRun.world = world; g.activeStageLayout = null;
  let x = Math.round(g.stageLayout().origin); while ([-90, 0, 90].some(d => g.waterAt(x + d))) x += 10;
  const soil = g.surfaceY(x), top = Math.round(soil) - 70;
  Object.assign(g.stageLayout(), { platforms: platforms ? platforms(x, top) : [{ id: 'ledge', x: x - 30, y: top, w: 60, depth: 6 }], ladders: [] });
  Object.assign(g, { IW: 200, IH: 200, camX: x - 100, camY: top - 100 }); g.P.x = x; g.P.y = top; g.P.vx = g.P.vy = 0; g.P.platform = 'ledge'; g.P.grounded = true;
  g.floatKrek.length = g.gardenPlots.length = g.parts.length = g.feathers.length = g.booms.length = 0; g.krekSpawnT = g.gardenRaidT = 999;
  const painted = []; g.ctx.fillRect = (a, b, w, hh) => painted.push({ x: a + g.camX, y: b + g.camY, w, h: hh, c: g.ctx.fillStyle });
  return { h, g, x, top, soil, paint(draw) { painted.length = 0; draw(); return painted.slice(); } };
}
const left = p => Math.min(...p.map(q => q.x)), right = p => Math.max(...p.map(q => q.x + q.w)), width = p => right(p) - left(p);
const dark = c => +c.match(/([.\d]+)\)$/)[1];
const steps = (g, seconds, step) => { for (let t = 0; t < seconds; t += 1 / 60) { g.tSec += 1 / 60; step(1 / 60); } };

test('a body darkens the ledge under it, not the soil below, less and less the higher it is', () => {
  const { g, x, top, paint } = room(), at = up => paint(() => g.bodyShadow(x, top - up, 9, 0)), near = at(0);
  assert.ok(near.every(q => q.y === top && q.h <= 3), JSON.stringify(near)); assert.equal(width(near), 9); assert.ok(Math.abs(left(near) - (x - 4)) <= 1);
  const higher = at(25); assert.ok(width(higher) < 9); assert.ok(dark(higher[0].c) < dark(near[0].c)); assert.ok(higher.every(q => q.y === top));
  assert.ok(dark(at(45)[0].c) < dark(higher[0].c)); assert.deepEqual(at(61), []);
});

test('a shadow ends where the ledge ends, and none lies on water', () => {
  const { g, x, top, paint } = room(), half = paint(() => g.bodyShadow(x + 29, top, 19, 0));
  assert.equal(right(half), x + 30); assert.ok(left(half) < x + 25);
  assert.ok(paint(() => g.bodyShadow(x + 32, top, 19, 0)).length, 'feet that still hold on beyond the end keep the rest of it');
  let pond = x; while (!g.waterAt(pond)) pond += 5; const p = g.waterAt(pond); g.camX = p.cx - 100; g.camY = p.level - 100;
  assert.deepEqual(paint(() => g.bodyShadow(p.cx, p.level - 10, 9, 0)), []); assert.deepEqual(paint(() => g.bodyShadow(p.cx, g.surfaceY(p.cx), 9, 0)), []);
  // At the shore only the dry columns are darkened.
  let shore = Math.floor(p.cx + p.hw) - 8; while (g.waterAt(shore)) shore++;
  assert.ok(left(paint(() => g.bodyShadow(shore, g.surfaceY(shore), 19, 0))) >= shore);
});

test('pests, guardians, plants, the robot, gifts, seeds and bombs all have one on their own floor', () => {
  const { g, x, top, soil, paint } = room(5, (x, top) => [{ id: 'ledge', x: x - 90, y: top, w: 180, depth: 6 }]), alone = make => { make(); const p = paint(g.drawShadows); g.floatKrek.length = g.gardenPlots.length = g.runLoot.length = g.seedPickups.length = g.bombs.length = 0; return p; };
  g.gardenPlots.length = g.runLoot.length = g.seedPickups.length = 0; const robot = paint(g.drawShadows); assert.ok(robot.length && robot.every(q => Math.abs(q.y - g.surfaceY(q.x)) < 5), 'the robot, down on the soil'); assert.equal(width(robot), 13, 'as wide as its wheels');
  g.soloCrew.forEach(bot => { bot.state.state = 'packed'; }); assert.deepEqual(paint(g.drawShadows), []);
  const pest = (kind, up, more) => { const k = g.makeKrek(1, false, kind); Object.assign(k, { x, y: top - up, face: 1 }, more); g.floatKrek.push(k); };
  const rat = alone(() => pest(8, 8)), fly = alone(() => pest(0, 25)), ram = alone(() => pest(11, 11)), guard = alone(() => pest(5, 10, { crownGuard: true, crownGuardKind: 'ground' })), boss = alone(() => pest(7, 13, { boss: true, bossId: 'bellkeeper' }));
  for (const p of [rat, fly, ram, guard, boss]) assert.ok(p.length && p.every(q => q.y === top));
  assert.ok(width(fly) < width(rat) && width(rat) < width(ram) && width(ram) < width(boss)); assert.ok(dark(fly[0].c) < dark(rat[0].c)); assert.equal(ram[0].c, rat[0].c); assert.deepEqual(guard, ram);
  assert.ok(alone(() => g.bombs.push({ x, y: top - 2 })).every(q => q.y === top)); assert.ok(alone(() => g.seedPickups.push({ id: 's', x, y: top - 6, amount: 1 })).length);
  assert.ok(alone(() => g.runLoot.push({ id: 1, type: 'dew', x, y: top - 11, owner: '' })).length);
  const plant = alone(() => g.gardenPlots.push(plot({ x: x + 110, growth: 1.1 }))); assert.ok(plant.length && plant.every(q => Math.abs(q.y - soil) < 8));
  g.coop = { me: 'a', host: true, members: { a: { id: 'a' }, b: { id: 'b' } } }; assert.deepEqual(alone(() => g.runLoot.push({ id: 1, type: 'dew', x, y: top - 11, owner: 'b' })), [], 'a gift for somebody else is not to be seen'); g.coop = null;
});

test('the gardener stands on their own shadow, on a ledge too', () => {
  const { g, x, top, paint } = room(); g.drawPlayer(); const p = paint(g.drawPlayer).filter(q => q.c === 'rgba(5,10,26,.32)');
  assert.ok(p.length && p.every(q => q.y === top)); assert.ok(Math.abs(left(p) + width(p) / 2 - x) <= 1);
});

test('dust has the colours of this garden and settles on the floor it came from', () => {
  for (const world of [5, 11]) {
    const { g, x, top } = room(world), ink = [...g.groundInk()]; g.puff(x, top, 9, .5); g.stepDust();
    assert.ok(g.parts.length === 10 && g.parts.every(p => ink.includes(p.ink))); assert.ok(g.parts.filter(p => p.ink === ink[0]).length < 5, 'the brightest shade is the rarer one'); assert.ok(g.parts.some(p => p.vx < 0) && g.parts.some(p => p.vx > 0));
    steps(g, .3, dt => { g.updateParts(dt); for (const p of g.parts) assert.ok(p.y <= top, `garden ${world}: ${p.y - top} below the ledge`); });
    assert.ok(g.parts.filter(p => p.y === top).length > g.parts.length / 2, 'most of it lies on the ledge'); steps(g, .5, g.updateParts); assert.equal(g.parts.length, 0);
  }
});

test('dust falls on beyond the end of a ledge, dust in the air stays as it was, and sparkles keep their colour', () => {
  const { g, x, top, paint } = room(); g.puff(x + 29, top, 9, .5); steps(g, .3, g.updateParts); assert.ok(g.parts.some(p => p.x > x + 30 && p.y > top)); g.parts.length = 0;
  g.puff(x, top - 30, 4, .5); assert.ok(g.parts.every(p => !p.ink)); assert.ok(paint(g.drawParts).every(q => q.c.startsWith('rgba(146,160,136')));
  let pond = x; while (!g.waterAt(pond)) pond += 5; pond = g.waterAt(pond).cx; g.parts.length = 0; g.puff(pond, g.surfaceY(pond), 4, .5); assert.ok(g.parts.every(p => !p.ink), 'nor is there dust under water');
  g.parts.length = 0; g.parts.push({ x, y: top, vx: 0, vy: 0, l: 1, m: 1, c: '255,211,107' }); assert.ok(paint(g.drawParts)[0].c.startsWith('rgba(255,211,107'));
});

// How much dust and how many crumbs a fall from this height leaves.
function landing(up, platform) {
  const r = room(5, platform), { h, g, x, top } = r; Object.assign(g.P, { y: top - up, vy: 0, grounded: false, platform: null }); let n = 0;
  while (!g.P.grounded && n++ < 200) h.tick(16); h.tick(16);
  return { ...r, dust: g.parts.filter(p => p.ink).length, crumbs: g.feathers.filter(f => f.behind) };
}
test('a landing throws up more dust the harder it was, and a hard one shakes crumbs from under the ledge', () => {
  const soft = landing(10), hard = landing(110); assert.ok(hard.dust > soft.dust + 4, `${soft.dust}, ${hard.dust}`); assert.equal(soft.crumbs.length, 0); assert.ok(hard.crumbs.length > 2);
  const { g, x, top, soil } = hard, sides = g.parts.filter(p => p.ink && Math.abs(p.vx) > 20); assert.ok(sides.some(p => p.vx < 0) && sides.some(p => p.vx > 0));
  steps(g, 1.2, g.updateFeathers); assert.ok(hard.crumbs.every(f => f.down && f.y > top + 30 && Math.abs(f.y - soil) < 12), 'they lie on the soil below');
  assert.equal(landing(110, (x, top) => [{ id: 'far', x: x + 300, y: top, w: 40, depth: 6 }]).crumbs.length, 0, 'the soil has no underside');
});

test('a start and a sharp turn kick a little dust up, an even run does not', () => {
  const { h, g, x, top } = room(5, (x, top) => [{ id: 'ledge', x: x - 400, y: top, w: 800, depth: 6 }]), kicked = []; g.P.x = x - 200; h.tick(16);
  const push = g.parts.push; g.parts.push = function (p) { if (p.l !== .3) kicked.push({ vx: p.vx, run: g.P.vx }); return push.apply(this, arguments); };
  h.key('keydown', 'Shift'); h.key('keydown', 'ArrowRight'); for (let i = 0; i < 20; i++) h.tick(16);
  assert.ok(kicked.length === 3 && kicked.every(p => p.vx < 0), 'once, away from where the run goes'); kicked.length = 0;
  for (let i = 0; i < 60; i++) h.tick(16); assert.equal(kicked.length, 0);
  h.key('keyup', 'ArrowRight'); h.key('keydown', 'ArrowLeft'); for (let i = 0; i < 12; i++) h.tick(16); assert.ok(kicked.some(p => p.run > 50 && p.vx > 0), 'ahead of feet that slide');
  assert.ok(Math.abs(g.P.y - top) < 1);
});

test('the earth of a blast has the garden\'s colours, bounces once, lies there and is gone after a while', () => {
  const { g, x, top, soil } = room(7), ink = [...g.groundInk()]; g.explode(x, top - 2, false, null, null);
  const earth = g.feathers.slice(); assert.ok(earth.length > 10 && earth.every(f => f.earth && ink.includes(f.c)));
  const rested = new Map(); let bounced = 0;
  for (let t = 0; t < 8; t += 1 / 60) {
    const flying = earth.map(f => f.vy > 0 && !f.hop); g.updateFeathers(1 / 60);
    earth.forEach((f, i) => { if (flying[i] && f.hop) bounced++; if (f.down && !rested.has(f)) rested.set(f, { t, y: f.y }); });
    if (t > .1) for (const f of earth) if (Math.abs(f.x - x) < 28) assert.ok(f.y <= top || f.y > top + 1 && rested.get(f)?.y !== top, 'no piece sinks into the ledge');
  }
  assert.equal(bounced, earth.length); assert.equal(g.feathers.length, 0);
  assert.ok([...rested.values()].some(r => r.y === top), 'some lie on the ledge'); assert.ok([...rested.values()].every(r => r.y === top || Math.abs(r.y - soil) < 14));
});

test('each piece of earth lies for about two seconds, each its own time', () => {
  const { g, x, top } = room(5, (x, top) => [{ id: 'ledge', x: x - 300, y: top, w: 600, depth: 6 }]); g.explode(x, top - 2, false, null, null);
  const seen = new Map(); steps(g, 8, dt => { g.updateFeathers(dt); g.feathers.forEach(f => { if (f.down) seen.set(f, (seen.get(f) || 0) + dt); }); });
  const times = [...seen.values()].sort((a, b) => a - b); assert.ok(times.length > 10 && times[0] > 1.5 && times.at(-1) < 3.1 && times.at(-1) - times[0] > .5, times.map(t => t.toFixed(1)).join());
});

test('earth stops at a wall and falls down along it', () => {
  const { g, x, top } = room(5, (x, top) => [{ id: 'ledge', x: x - 60, y: top, w: 120, depth: 6 }, { id: 'wall', x: x + 12, y: top - 200, w: 20, h: 200, solid: true, depth: 6 }]);
  g.explode(x, top - 2, false, null, null); steps(g, 2, dt => { g.updateFeathers(dt); for (const f of g.feathers) assert.ok(!(f.x > x + 13 && f.x < x + 31 && f.y > top - 199 && f.y < top - 1), 'inside the wall'); });
});

test('feathers settle on a ledge as well', () => {
  const { g, x, top } = room(); g.feathers.push({ x, y: top - 12, vx: 0, vy: 0, c: '#fff', life: 9, ph: 0 }); steps(g, 3, g.updateFeathers);
  assert.equal(g.feathers[0].down, true); assert.equal(g.feathers[0].y, top);
});

test('a blast close above any floor burns that floor, one in the air or over water none', () => {
  const { g, x, top, soil, paint } = room(); g.explode(x + 26, top - 2, false, null, null); assert.equal(g.scorches.length, 1); assert.equal(g.scorches[0].y, top);
  const mark = paint(g.drawMarks); assert.ok(mark.length > 8 && mark.every(q => q.y === top && q.h <= 4)); assert.equal(right(mark), x + 30, 'it ends with the ledge');
  g.scorches[0].life = 1; assert.ok(paint(g.drawMarks).length < mark.length, 'it thins out before it goes');
  g.explode(x, top - 30, false, null, null); assert.equal(g.scorches.length, 1); g.explode(x + 60, soil - 2, false, null, null); assert.equal(g.scorches.length, 2); assert.ok(Math.abs(g.scorches[1].y - soil) < 8);
  g.explode(x, top - 2, false, { sligo: true }, null); assert.equal(g.scorches.length, 2);
  let pond = x; while (!g.waterAt(pond)) pond += 5; const p = g.waterAt(pond); g.explode(p.cx, p.level - 2, true, null, null); assert.equal(g.scorches.length, 2);
  steps(g, 36, g.updateFeathers); assert.equal(g.scorches.length, 0);
});

test('nothing here draws a random number of its own, so runs from one seed stay the same', () => {
  const draws = act => { const r = room(), random = r.h.window.Math.random; let n = 0; r.h.window.Math.random = () => { n++; return random(); }; act(r); return n; };
  const blast = place => draws(r => r.g.explode(r.x, place(r), false, null, null)), soil = blast(r => r.soil - 2);
  // Only a mark on the soil has always drawn two, for its size and its shape.
  assert.equal(blast(r => r.top - 2), soil - 2, 'on a ledge'); assert.equal(blast(r => r.top - 30), soil - 2, 'in the air');
  assert.equal(draws(r => r.g.puff(r.x, r.top, 4, .5)), 20); assert.equal(draws(r => r.g.stepDust()), 2);
  assert.equal(draws(({ g }) => {
    Object.assign(g.P, { grounded: false, vy: 260 }); g.updateParts(1 / 60); Object.assign(g.P, { grounded: true, vy: 0 }); g.updateParts(1 / 60); assert.ok(g.parts.length > 5 && g.feathers.length > 2, 'a hard landing');
    steps(g, 1, dt => { g.updateParts(dt); g.updateFeathers(dt); g.drawShadows(); g.drawMarks(); });
  }), 0);
});

test('in the king\'s court the stone stays clean', () => {
  const { h, g } = room(20); g.activeStageLayout = null; g.enterLevel(20, 'local', true); const e = g.bossEvent, x = e.courtX ?? e.x; g.P.x = x; g.P.y = g.surfaceY(x);
  g.explode(x, g.surfaceY(x) - 2, false, null, null); assert.equal(g.scorches.length, 0); assert.ok(g.feathers.some(f => f.earth));
});

test('feet and paws leave prints in snow for ten seconds, and nowhere else', () => {
  for (const [world, snow] of [[3, true], [11, true], [14, true], [2, false], [17, false]]) {
    const { h, g, x, top, paint } = room(world, (x, top) => [{ id: 'ledge', x: x - 400, y: top, w: 800, depth: 6 }]); g.P.x = x - 60;
    h.key('keydown', 'ArrowRight'); for (let i = 0; i < 60; i++) h.tick(16); h.key('keyup', 'ArrowRight');
    if (!snow) { assert.equal(g.prints.length, 0, `garden ${world}`); continue; }
    assert.ok(g.prints.length > 4 && g.prints.every(q => q.y === top && q.w <= 2), `garden ${world}: ${g.prints.length}`); g.camX = x - 100; g.camY = top - 100; assert.ok(paint(g.drawMarks).length > 4);
    const rat = g.makeKrek(1, false, 8); Object.assign(rat, { x: x + 50, y: top - 8, vx: 40, ratGrounded: true }); g.floatKrek = [rat]; g.prints.length = 0;
    steps(g, 1, dt => { rat.x += rat.vx * dt; g.updateParts(dt); }); assert.ok(g.prints.length > 5); g.floatKrek = [];
    steps(g, 10.1, g.updateFeathers); assert.equal(g.prints.length, 0);
  }
});

test('a friend\'s feet throw dust and leave prints like one\'s own', () => {
  const { g, x, top } = room(11), friend = { x: x + 20, y: top, vx: 0, vy: 260, grounded: false, face: 1 }; g.coop = { me: 'a', host: true, room: { members: [{ id: 'a' }, { id: 'b' }] }, members: { a: { id: 'a' }, b: { id: 'b', draw: friend } } };
  g.updateParts(.016); friend.vy = 0; friend.grounded = true; g.updateParts(.016); assert.ok(g.parts.length >= 6 && g.parts.every(p => p.floor === top)); g.prints.length = 0;
  for (let i = 0; i < 40; i++) { friend.vx = -40; friend.x -= .64; g.updateParts(.016); } assert.ok(g.prints.length >= 3); g.coop = null;
});

test('a guest sees earth and a scorch mark of every blast once', () => {
  const ids = ['1', '2'].map(d => `${d.repeat(8)}-${d.repeat(4)}-4${d.repeat(3)}-8${d.repeat(3)}-${d.repeat(12)}`), room = { id: 'room', host: ids[0], members: ids.map((id, i) => ({ id, slot: i + 1, ready: true, classId: i ? 'polge' : 'mech' })) };
  const [host, guest] = ids.map(id => { const h = loadGame(); h.game.beginCoop({ host: id === ids[0], user: { id }, room, action() { return true; }, tick() {}, fail(r) { throw Error(r); } }); return h.game; });
  const sync = () => guest.coopState(JSON.parse(JSON.stringify(host.coopCapture()))), x = host.P.x + 60, y = host.surfaceY(x); sync(); guest.updateFeathers(.016);
  host.explode(x, y - 2, false, null, null); sync(); guest.updateFeathers(.016); const earth = guest.feathers.filter(f => f.earth).length;
  assert.ok(earth > 10); assert.equal(guest.scorches.length, 1); assert.deepEqual({ ...guest.scorches[0], w: 0, seed: 0, life: 0 }, { ...host.scorches[0], w: 0, seed: 0, life: 0 });
  sync(); guest.updateFeathers(.016); assert.equal(guest.feathers.filter(f => f.earth).length, earth); assert.equal(guest.scorches.length, 1);
  host.booms.length = 0; host.booms.push({ id: 900, x, y, t: .9, radius: 20, charge: 0 }, { id: 901, x, y, t: 0, strike: 'jab' }); sync(); guest.updateFeathers(.016); assert.equal(guest.scorches.length, 1, 'neither an old blast nor a punch');
});

test('High Tide, Night Relay and the review room keep their plain ground', () => {
  for (const mode of ['high-tide', 'night-relay']) {
    const { g, x, paint } = room(); g.rogueRun.mode = mode; if (mode === 'high-tide') g.rogueRun.survival = { base: 0, height: 0 };
    assert.deepEqual(paint(() => { g.drawShadows(); g.drawMarks(); g.bodyShadow(x, 0, 9, 0); }), [], mode); g.parts.length = 0; g.puff(x, 0, 4, .5); g.stepDust(); assert.ok(g.parts.every(p => !p.ink));
  }
  const { game: g } = loadGame({ __masterMap: { width: 836, height: 561, spawn: { x: 31, y: 380 }, ground: { x: 0, y: 381, w: 836, h: 180 }, art: 'map.png' }, __pictures: true, __scenes: true }); g.resetRogueRun('test', { classId: 'mech' });
  const shades = []; g.ctx.fillRect = () => shades.push(g.ctx.fillStyle); g.puff(g.P.x, g.P.y, 4, .5); g.bodyShadow(g.P.x, g.P.y, 9, 0); g.explode(g.P.x, g.P.y - 2, false, null, null); g.drawMarks();
  assert.ok(g.parts.length === 4 && g.parts.every(p => !p.ink)); assert.equal(shades.length + g.scorches.length + g.feathers.filter(f => f.earth).length, 0, 'the review room');
});

test('a new garden starts without old marks, and no list grows without end', () => {
  const { g, x, top, paint } = room(11); for (let i = 0; i < 30; i++) g.explode(x - 20 + i, top - (i % 2 ? 2 : 60), false, null, null); g.updateFeathers(.016);
  assert.ok(g.scorches.length <= 12 && g.feathers.length <= 260); for (let i = 0; i < 400; i++) { g.P.x += 6; g.P.vx = 90; g.P.y = g.columnFloor(Math.round(g.P.x), top - 200, 0); g.P.grounded = true; g.updateParts(.066); } assert.ok(g.prints.length <= 90);
  for (let i = 0; i < 9000; i++) { g.camX = x + i - 100; g.bodyShadow(x + i, g.surfaceY(x + i), 9, 0); } assert.ok(g.floorsSeen.size <= 5010, `${g.floorsSeen.size}`);
  assert.ok(g.prints.length > 0); g.enterLevel(14, 'local', true); g.updateParts(.016); assert.equal(g.prints.length + g.scorches.length, 0);
  const next = room(); assert.equal(right(next.paint(() => next.g.bodyShadow(next.x, next.top, 19, 0))), next.x + 10);
  Object.assign(next.g.stageLayout(), { platforms: [{ id: 'short', x: next.x - 30, y: next.top, w: 32, depth: 6 }] }); assert.equal(right(next.paint(() => next.g.bodyShadow(next.x, next.top, 19, 0))), next.x + 2, 'other floors, other shadows');
});
