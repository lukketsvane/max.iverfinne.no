'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, fakeAudio } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

const DT = 1 / 30, AMBER = '226,170,91';
const GARDENS = Array.from({ length: 20 }, (_, i) => i + 1), ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const plant = (x, extra = {}) => ({ id: 1, x, kind: 3, seed: 5, growth: .6, health: 1, moisture: 1, age: 0, dead: 0, hit: 0, pulse: 0, ...extra });

// A garden with one grown plant, where the next wave to begin is the wanted kind: the seed is searched for, not the kind set.
function before(kind, { stage = 3, difficulty = 'medium', classId = 'mech', n } = {}) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('WAVES', { classId, difficulty });
  Object.assign(g.rogueRun, { world: stage, seed: 0, clearedWorld: 0, plantedThisWorld: true });
  const waves = n ? [n] : [1, 2, 3], found = () => waves.find(w => g.waveStyle(w) === kind);
  while (!found()) assert.ok(++g.rogueRun.seed < 200, `${kind || 'an ordinary wave'} comes in garden ${stage}`);
  Object.assign(g, { activeStageLayout: null, runActive: true, menuPaused: false, gardenRaidActive: false, floatKrek: [], runHazards: [], runEncounters: [], seedPickups: [], gardenWave: found() - 1, gardenRaidT: 0, krekSpawnT: 999, runElapsed: (stage - 1) * 150 + 40 });
  g.rogueRun.worldElapsed = 40;
  const site = g.stageLayout().guardianSites[0], x = site.courtX; g.gardenPlots = [plant(x)];
  g.bossEvent = { stage, siteId: site.id, siteIndex: 0, x: site.x, y: site.y, courtX: x, courtY: site.courtY, courtLeft: site.courtLeft, courtRight: site.courtRight, status: 'ready', startedAt: 0 };
  Object.assign(g.P, { x, y: g.surfaceY(x), vx: 0, vy: 0, grounded: true, st: 'free', platform: null });
  return { h, g, x, p: g.gardenPlots[0] };
}
// Lets the garden run; each() is asked after every step and may end it with true.
function run({ h, g }, seconds, each = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    h.advance(1000 * DT); g.tSec += DT; g.runElapsed += DT; g.rogueRun.worldElapsed += DT; g.krekSpawnT = 999;
    g.updateGardenFun(DT); g.updateKrek(DT); g.updateRunHazards(DT);
    if (each(t)) return t;
  }
  return -1;
}
const raid = g => g.floatKrek.filter(k => k.raid);

// Host and guest in one garden with a grown plant, the wanted kind next.
function together(kind, stage, n) {
  const q = pair(stage), { host } = q, x = host.stageLayout().guardianSites[0].courtX;
  for (host.rogueRun.seed = 1; host.waveStyle(n) !== kind;) assert.ok(++host.rogueRun.seed < 200, `${kind} comes as wave ${n} of garden ${stage}`);
  host.activeStageLayout = null; host.stageLayout(); host.gardenPlots.push(plant(x)); host.rogueRun.plantedThisWorld = true;
  Object.assign(host, { gardenWave: n - 1, gardenRaidT: 0, krekSpawnT: 999 }); Object.assign(host.P, { x, y: host.surfaceY(x), st: 'free' }); q.sync(); q.place({ x, y: host.P.y - 12 }); q.sync();
  return { ...q, x };
}

test('a friend hears and sees the last three seconds before a wave just like the host', () => {
  for (const [kind, cue] of [['', 440], ['swarm', 1175], ['thieves', 587]]) {
    const { host, guest, sync, phone } = together(kind, 5, 2), tones = [];
    phone.window.AudioContext = fakeAudio(tones); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft');
    const second = () => { const from = tones.length; guest.parts.length = 0; host.krekSpawnT = 99; for (let t = 0; t < 1; t += DT) { host.updateGardenFun(DT); sync(); phone.tick(1000 * DT); } return tones.slice(from).filter(q => [220, 275, 330].includes(q)); };
    host.gardenRaidT = 3.99; sync(); phone.tick(1000 * DT); tones.length = 0;
    assert.deepEqual(second(), [220]);
    const sides = new Set(guest.parts.filter(p => p.c === AMBER).map(p => Math.sign(p.x - guest.P.x)));
    assert.deepEqual([...second(), ...second()], [275, 330], 'one tick a second, each higher than the last');
    const from = tones.length; second(); second(); assert.ok(host.gardenRaidActive); assert.deepEqual([440, 1175, 587].filter(q => tones.slice(from).includes(q)), [cue], 'then the call of the wave that comes'); assert.deepEqual(second(), [], 'and none during the wave');
    if (!kind) assert.equal(sides.size, 2, 'sparks at both edges of the own screen');
    else assert.deepEqual([...sides], [Math.sign(raid(host)[0].x - host.P.x)], 'sparks where the swarm will come from');
  }
});

test('nothing is announced where no wave can come', () => {
  for (const [why, change] of [
    ['without a grown plant', g => { g.gardenPlots[0].growth = .1; }],
    ['after the last wave', g => { g.gardenWave = 3; }],
    ['in a won garden', g => { g.rogueRun.clearedWorld = 5; }],
    ['while the guardian of the shrine is awake', g => { const q = g.stageLayout().guardianSites[0]; g.bossEvent = { stage: 5, siteId: q.id, siteIndex: 0, x: q.x, y: q.y, courtX: q.courtX, courtY: q.courtY, courtLeft: q.courtLeft, courtRight: q.courtRight, status: 'active', startedAt: 0 }; }],
  ]) {
    const { host, sync, guest, phone } = pair(5), x = host.stageLayout().guardianSites[0].courtX, tones = [];
    host.gardenPlots.push(plant(x)); host.gardenWave = 1; host.gardenRaidT = 2.5; change(host);
    phone.window.AudioContext = fakeAudio(tones); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft'); guest.parts.length = 0;
    for (let i = 0; i < 3; i++) { sync(); phone.tick(1000 * DT); }
    assert.ok(!tones.some(q => [220, 275, 330].includes(q)) && !guest.parts.some(p => p.c === AMBER), why);
  }
});

test('which wave comes follows from the seed, the garden and the number of the wave alone', () => {
  const { game: g } = loadGame({}); g.resetRogueRun('WAVES', { classId: 'mech' }); const orders = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    g.rogueRun.seed = seed * 7919;
    const all = GARDENS.map(world => { g.rogueRun.world = world; return [1, 2, 3].map(n => g.waveStyle(n)); });
    all.forEach((kinds, i) => {
      assert.ok(kinds.filter(k => k === '').length >= 1, `garden ${i + 1} keeps an ordinary wave`);
      assert.equal(new Set(kinds.filter(k => k)).size, kinds.filter(k => k).length, 'and asks for nothing twice');
    });
    for (let i = 0; i < 20; i += 2) assert.deepEqual([...all[i], ...all[i + 1]].filter(k => k).sort(), ['swarm', 'thieves'], `the gardens ${i + 1} and ${i + 2} show all kinds`);
    assert.ok(['swarm', 'thieves'].includes(all[0][0]) && all[0][1] === '', 'the first garden begins at the plant, then a wave as before');
    orders.add(all.slice(0, 5).join('|'));
  }
  assert.ok(orders.size > 60, `seeds differ: ${orders.size}`);
  assert.deepEqual([0, 4].map(n => g.waveStyle(n)), ['', '']);
  for (const mode of ['last-seed', 'high-tide', 'night-relay']) { g.resetRogueRun('WAVES', { classId: 'mech', mode }); for (let seed = 1; seed < 40; seed++) { g.rogueRun.seed = seed; assert.deepEqual([1, 2, 3].map(n => g.waveStyle(n)), ['', '', ''], mode); } }
});

test('a swarm comes in groups, one side after the other, with time to breathe between them', () => {
  for (const [stage, difficulty, total] of [[1, 'medium', 9], [1, 'easy', 6], [5, 'medium', 19]]) {
    const w = before('swarm', { stage, difficulty }), { g, x } = w, came = [], groups = []; let clock = 0;
    run(w, 60, t => {
      clock = t; for (const k of raid(g)) if (!came.includes(k)) { came.push(k); if (!groups.length || t - groups.at(-1).last > 2) groups.push({ from: t, sides: new Set(), n: 0 }); const q = groups.at(-1); q.last = t; q.n++; q.sides.add(Math.sign(k.x - x)); assert.ok(k.kind === 2 && Math.abs(k.x - x) >= 80); }
      // Scared a second after they came: the next group follows in three and a half.
      if (groups.length && t - groups.at(-1).last > 1) g.floatKrek = [];
      return !g.gardenRaidActive;
    });
    const where = `garden ${stage}, ${difficulty}: ${groups.map(q => q.n)}`;
    if (stage === 1) assert.equal(came.length, total, where); else assert.ok(came.length >= 16 && came.length <= 24, where);
    assert.ok(groups.length >= 2 && groups.length <= 4 && Math.max(...groups.map(q => q.n)) - Math.min(...groups.map(q => q.n)) <= 1, where);
    groups.forEach((q, i) => {
      assert.equal(q.sides.size, 1, `${where}: a group comes together from one side`);
      if (i) { assert.notDeepEqual([...q.sides], [...groups[i - 1].sides], `${where}: then from the other`); const rest = q.from - groups[i - 1].last; assert.ok(rest > 3 && rest < 5, `${where}: after ${rest.toFixed(1)} s`); }
    });
    assert.ok(!g.gardenRaidActive && clock < 30, `${where}: over after ${clock.toFixed(0)} s`);
  }
  // Whoever leaves them alone sees the next group nine seconds after the last bird of the one before.
  const w = before('swarm', { stage: 1 }), { g } = w; let last = 0, next = 0, n = 0; w.p.health = 1;
  run(w, 14, t => { w.p.health = 1; const now = raid(g).length; if (now > n) { if (n >= 5 && !next) next = t; if (!next) last = t; n = now; } });
  assert.ok(Math.abs(next - last - 9) < .2, `${(next - last).toFixed(1)} s`);
});

test('running through a swarm scatters it for good: it flies off and counts as beaten', () => {
  const w = before('swarm', { stage: 1, n: 1 }), { g, p } = w, P = g.P; g.gardenRaidT = 0;
  run(w, 3, () => raid(g).length === 5); const birds = raid(g), xp = g.rogueRun.xp, had = g.gardenStats.defended || 0; 
  for (const k of birds) Object.assign(k, { x: P.x + 8, y: P.y - 12, vx: 0, vy: 0 }); P.vx = 0; run(w, DT);
  assert.equal(raid(g).length, birds.length, 'nobody is afraid of a gardener who stands still');
  for (const k of birds) Object.assign(k, { x: P.x + 8, y: P.y - 12 }); P.vx = 80; run(w, DT);
  assert.equal(raid(g).filter(k => birds.includes(k)).length, 0, 'one who runs scares them all');
  assert.ok(birds.every(k => g.floatKrek.includes(k) && k.leaving && k.vy < -30), 'they take off'); assert.equal(g.gardenStats.defended - had, birds.length); assert.ok(g.rogueRun.xp > xp || g.rogueRun.level > 1);
  const before2 = g.gardenStats.defended; birds.forEach(k => g.damagePest(k, 9, k.x)); assert.equal(g.gardenStats.defended, before2, 'and count once, whatever hits them on the way out');
  P.vx = 0; const bitten = p.health; let near = 999; run(w, 2.6, () => { birds.forEach(k => { if (g.floatKrek.includes(k)) near = Math.min(near, 999); }); });
  assert.ok(birds.every(k => !g.floatKrek.includes(k)), 'gone after a moment'); void bitten; void near;
});

test('the leader of the last wave is as easily scared as the others', () => {
  const w = before('swarm', { stage: 5, n: 3 }), { g } = w; run(w, 3, () => raid(g).length === 5); const k = raid(g).find(q => q.elite);
  assert.ok(k); Object.assign(k, { x: g.P.x + 8, y: g.P.y - 12 }); g.P.vx = 80; run(w, DT); assert.ok(k.leaving);
});

test('a bird of a swarm pecks a quarter as hard as another and never dives at a gardener', () => {
  const w = before('swarm', { stage: 3 }), { g, p } = w; run(w, 3, () => raid(g).length >= 3); const k = raid(g).find(q => !q.elite), other = g.makeKrek(1, false, 2), bite = q => { p.health = 1; g.biteGarden(q, p, 0); return 1 - p.health; };
  assert.ok(Math.abs(bite(k) / bite(other) - .25) < .01, `${bite(k)} of ${bite(other)}`); p.health = 1;
  g.gardenPlots[0].health = 1; run(w, 12, () => { p.health = 1; assert.ok(!g.floatKrek.some(q => q.divePhase), 'no dive'); });
});

test('the label says what to do and the arrow waits where the next group will come from', () => {
  const w = before('swarm', { stage: 1, n: 1 }), { g, x } = w, text = () => g.levelGuideObjective().text;
  g.gardenRaidT = 8.2; g.gardenPlots[0].moisture = 1; assert.equal(text(), 'SWARM 1/3 IN 9'); g.gardenRaidT = 2.2; assert.equal(text(), 'SWARM 1/3 IN 3');
  g.gardenRaidT = 0; run(w, .1); assert.equal(text(), 'SCARE 9 BIRDS'); run(w, 2.5);
  g.floatKrek = []; const side = Math.sign(g.levelGuideObjective().target.x - g.P.x); assert.ok(g.rogueRun.raidRemaining > 0);
  run(w, 5, () => raid(g).length > 0); assert.equal(Math.sign(raid(g)[0].x - x), side, 'the arrow told the truth');
  run(w, 2); raid(g).slice(1).forEach(k => { k.raid = false; }); g.rogueRun.raidRemaining = 0; assert.equal(text(), 'SCARE THE LAST');
  const plain = before('', { stage: 1, n: 2 }); plain.g.gardenRaidT = 8.2; assert.equal(plain.g.levelGuideObjective().text, 'WAVE 2/3 IN 9'); plain.g.gardenRaidT = 0; run(plain, .1); assert.equal(plain.g.levelGuideObjective().text, `WAVE 2/3 - ${plain.g.rogueRun.raidTotal} LEFT`);
});

test('whoever takes over in the middle of a swarm goes on with it', () => {
  for (const at of [.3, 1.2, 4]) {
    const { host, guest, sync, room, phone } = pair(1); let seed = 1; while (host.rogueRun.seed = seed++, host.waveStyle(1) !== 'swarm');
    const x = host.stageLayout().guardianSites[0].courtX, bench = g => ({ h: { advance() {} }, g }); host.gardenPlots.push(plant(x)); Object.assign(host.P, { x, y: host.surfaceY(x), st: 'free' });
    Object.assign(host, { gardenWave: 0, gardenRaidT: 0 }); run(bench(host), at); const total = host.rogueRun.raidTotal, came = total - host.rogueRun.raidRemaining;
    sync(); assert.equal(guest.levelGuideObjective().text, host.levelGuideObjective().text);
    assert.deepEqual([...raid(guest)].map(k => [k.swarm, k.kind]), [...raid(host)].map(k => [k.swarm, k.kind]));
    guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] }); Object.assign(guest.P, { x: x - 420, st: 'free' });
    const seen = new Set(raid(guest)); let end = run({ h: phone, g: guest }, 90, () => { raid(guest).forEach(k => seen.add(k)); guest.floatKrek = guest.floatKrek.filter(k => Math.abs(k.x - x) > 20); return !guest.gardenRaidActive; });
    assert.ok(end >= 0 && end < 60, `${at} s in: over`); assert.equal(seen.size + came - raid(host).length, total, `${at} s in: everybody announced has come`);
  }
});

test('scared birds rise each at its own speed, and a friend hears their wings and sees their feathers', () => {
  const { host, guest, sync, phone, x } = together('swarm', 5, 2), noises = [], P = host.P;
  phone.window.AudioContext = fakeAudio([], noises); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft');
  run({ h: { advance() {} }, g: host }, 4, () => raid(host).length === 5); sync(); phone.tick(1000 * DT); noises.length = guest.feathers.length = 0;
  phone.tick(1000 * DT); assert.ok(!noises.includes(1700), 'nothing before');
  raid(host).forEach(k => Object.assign(k, { x: P.x + 8, y: P.y - 12 })); P.vx = 80; host.updateKrek(DT); P.vx = 0;
  assert.ok(new Set(host.floatKrek.map(k => Math.round(k.vy / 5))).size >= 4, 'they scatter');
  sync(); phone.tick(1000 * DT);
  assert.equal(noises.filter(q => q === 1700).length, 1, 'one flutter for all that rise together'); assert.ok(guest.feathers.length >= 10 && guest.feathers.length <= 20 && guest.feathers.every(q => Math.abs(q.x - x) < 40));
  noises.length = guest.feathers.length = 0; for (let i = 0; i < 6; i++) { host.updateKrek(DT); sync(); phone.tick(1000 * DT); } assert.ok(!noises.includes(1700) && !guest.feathers.length, 'and only once');
});

test('thieves fly past at the height of a jump: a touch in the air gets the seed back, and the thief flies off without it', () => {
  const w = before('thieves', { stage: 5, n: 3 }), { g, x } = w, P = g.P, ground = g.surfaceY(x);
  run(w, 6, () => raid(g).length >= 4); const line = raid(g); assert.ok(line.length === 4 && line.every(k => k.kind === 3 && k.stolen && Math.sign(k.escape) === Math.sign(x - k.x)), 'four in a line, towards the plant');
  assert.equal(line[0].stolen, 3, 'the leader of the last wave carries three'); assert.equal(line[1].stolen, 1);
  for (let i = 1; i < 4; i++) assert.ok(Math.abs(Math.abs(line[i].x - line[i - 1].x) - 27) < 6, 'one after the other, a jump apart');
  const [first, second] = line; g.seedPickups = []; const put = (k, y) => { Object.assign(P, { x: k.x, y }); run(w, DT); };
  put(first, g.surfaceY(first.x)); assert.ok(raid(g).includes(first) && first.stolen, 'who stands below does not reach it');
  put(first, g.surfaceY(first.x) - 12); assert.ok(!raid(g).includes(first) && first.leaving && !first.stolen && g.seedPickups.length >= 3); let seeds = g.seedPickups.length;
  put(second, g.surfaceY(second.x) - 12); assert.ok(g.seedPickups.length > seeds); seeds = g.seedPickups.length; Object.assign(P, { x: x - 300, y: ground });
  const third = line[2], from = third.stoleAt; let far = 0; run(w, 12, () => { if (g.floatKrek.includes(third)) far = Math.abs(third.x - from); return !g.floatKrek.includes(third); });
  assert.ok(far > 240 && far < 262, `whoever is not caught is gone after ${far.toFixed(0)} px`); assert.equal(g.seedPickups.length, seeds, 'and nothing more is lost');
});

test('thieves keep their height over steps and water, and every thief with a seed can be caught by touch', () => {
  let water = 0, low = 99, high = 0;
  for (const [stage, at] of [[5, 0], [5, 236], [13, -272], [8, 0], [2, 0]]) {
    const w = before('thieves', { stage: [2, 5, 8, 13].includes(stage) ? stage : 5 }), { g } = w, x = g.levelOriginX(stage) + at; g.gardenPlots[0].x = x; Object.assign(g.P, { x: x - 400, y: g.surfaceY(x - 400) });
    run(w, 10, () => { for (const k of raid(g)) { const pool = g.waterAt(k.x), floor = pool ? Math.min(pool.level, g.surfaceY(k.x)) : g.surfaceY(k.x); if (pool) water++; if (Math.abs(k.x - k.stoleAt) > 40) { low = Math.min(low, floor - k.y); high = Math.max(high, floor - k.y); } } });
  }
  assert.ok(water > 20, 'some of them crossed water'); assert.ok(low > 17 && high < 60, `${low.toFixed(0)} to ${high.toFixed(0)} px above the floor`);
  const w = before('', { stage: 5 }), { g } = w, k = g.makeKrek(1, false, 3); Object.assign(k, { x: g.P.x + 60, y: g.P.y - 12, stolen: 2, stoleAt: g.P.x + 60, escape: 1 }); g.floatKrek = [k]; g.seedPickups = [];
  g.updateKrek(DT); assert.ok(k.stolen); g.P.x = k.x; g.updateKrek(DT); assert.ok(k.leaving && g.seedPickups.length === 2, 'also one that stole in an ordinary wave');
});

test('a friend catches a thief too, and nobody who is down', () => {
  const { host, x, ids } = together('thieves', 5, 2), m = host.coop.members[ids[1]]; host.P.x = x - 400;
  run({ h: { advance() {} }, g: host }, 4, () => raid(host).length >= 2); const [a, b] = raid(host);
  Object.assign(m.avatar, { x: a.x, y: host.surfaceY(a.x) - 12, world: 5 }); host.updateKrek(DT); assert.ok(a.leaving && !b.leaving);
  host.rogueRun.difficulty = 'hard'; m.vital = { hp: 0, max: 100 }; Object.assign(m.avatar, { x: b.x, y: host.surfaceY(b.x) - 12 }); host.updateKrek(DT); assert.ok(!b.leaving, 'a gardener who is down catches nothing');
});

test('the groups of a wave go round the gardeners and the plants beside them', () => {
  for (const kind of ['swarm', 'thieves']) {
    const { host, x, ids } = together(kind, 5, 2), far = x + 420, m = host.coop.members[ids[1]], seen = new Map();
    host.gardenPlots.push(plant(far, { id: 2 })); Object.assign(m.avatar, { x: far, y: host.surfaceY(far), world: 5 });
    run({ h: { advance() {} }, g: host }, 60, () => { m.avatar.world = 5; for (const k of raid(host)) if (!seen.has(k)) seen.set(k, Math.abs(k.x - x) < Math.abs(k.x - far) ? 'A' : 'B'); host.floatKrek = host.floatKrek.filter(k => Math.random() > .02); return !host.gardenRaidActive; });
    assert.match([...seen.values()].join(''), /^A{2,}B{2,}(A{2,}(B{2,})?)?$/, kind);
  }
});
