'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, fakeAudio } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');
const { enter, plantSpots } = require('./light-trail-walker.cjs');
const { follow } = require('./guide-walker.cjs');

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
  for (const [kind, cue] of [['', 440], ['swarm', 1047], ['thieves', 587], ['roost', 392], ['divers', 523]]) {
    const { host, guest, sync, phone } = together(kind, 5, 2), tones = [];
    phone.window.AudioContext = fakeAudio(tones); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft');
    const second = () => { const from = tones.length; guest.parts.length = 0; host.krekSpawnT = 99; for (let t = 0; t < 1; t += DT) { host.updateGardenFun(DT); sync(); phone.tick(1000 * DT); } return tones.slice(from).filter(q => [220, 275, 330].includes(q)); };
    host.gardenRaidT = 3.99; sync(); phone.tick(1000 * DT); tones.length = 0;
    assert.deepEqual(second(), [220]);
    const sides = new Set(guest.parts.filter(p => p.c === AMBER).map(p => Math.sign(p.x - guest.P.x)));
    assert.deepEqual([...second(), ...second()], [275, 330], 'one tick a second, each higher than the last');
    const from = tones.length; second(); second(); assert.ok(host.gardenRaidActive); assert.deepEqual([440, 1047, 587, 392, 523].filter(q => tones.slice(from).includes(q)), [cue], 'then the call of the wave that comes'); assert.deepEqual(second(), [], 'and none during the wave');
    if (!kind) assert.equal(sides.size, 2, 'sparks at both edges of the own screen');
    else if (kind === 'roost') assert.equal(sides.size, 0, 'nobody comes from the side');
    else assert.deepEqual([...sides], [Math.sign(raid(host)[0].x - host.P.x)], `sparks where the ${kind} will come from`);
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
      assert.equal(kinds.filter(k => k === '').length, 1, `garden ${i + 1} keeps one ordinary wave`);
      assert.equal(new Set(kinds.filter(k => k)).size, kinds.filter(k => k).length, 'and asks for nothing twice');
    });
    for (let i = 0; i < 20; i += 2) assert.deepEqual([...all[i], ...all[i + 1]].filter(k => k).sort(), ['divers', 'roost', 'swarm', 'thieves'], `the gardens ${i + 1} and ${i + 2} show all kinds`);
    assert.ok(['swarm', 'thieves'].includes(all[0][0]) && all[0][1] === '' && all[0][2] === 'roost', 'the first garden begins at the plant, then a wave as before, then a climb'); assert.ok(all[1].includes('divers'));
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
  // Late in a run one bite of another reaches the limit, 17/60 of a plant in garden 17. The small ones stay as small.
  for (const [kind, share] of [['swarm', .25], ['divers', .4]]) {
    const late = before(kind, { stage: 17, difficulty: 'hard' }), G = late.g, q = late.p; G.runElapsed = 5000; run(late, 4, () => raid(G).length); const small = raid(G)[0], big = G.makeKrek(1, false, 2);
    const eat = k => { q.health = 1; G.biteGarden(k, q, 0); return 1 - q.health; }; assert.ok(Math.abs(eat(big) - 17 / 60) < .001, `${eat(big)} at the limit`); assert.ok(Math.abs(eat(small) / eat(big) - share) < .01, `${kind}: ${eat(small)} of ${eat(big)}`);
  }
});

test('no swarm starts high above its plant, however steep the ground beside it', () => {
  for (const stage of GARDENS.slice(0, 19)) {
    const w = before('', { stage }), { g } = w; for (const site of g.stageLayout().guardianSites) for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      g.gardenPlots = [plant(site.courtX)]; Object.assign(g.P, { x: site.courtX, y: g.surfaceY(site.courtX) });
      const k = g.waveKrek(g.WAVES.swarm, { n: 0, i }, side, false), up = g.surfaceY(site.courtX) - k.y; assert.ok(up >= 25 && up <= 61, `garden ${stage}, plant at ${Math.round(site.courtX)}, side ${side}: ${Math.round(up)} px up`);
    }
  }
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

test('arrow and sparks show the side a group really comes from, however far its gardener stands from the plant', () => {
  for (const kind of ['swarm', 'thieves', 'divers']) for (const away of [-200, -130, 130, 200]) {
    const w = before(kind, { stage: 5 }), { h, g, x } = w, wrong = [], known = new Set(); let told = 0, groups = 0, came = 0;
    const stand = () => { Object.assign(g.P, { x: x + away, y: g.surfaceY(x + away), vx: 0, vy: 0, st: 'free', grounded: true }); g.gardenPlots[0].health = 1; };
    stand(); g.gardenRaidT = 2.5; g.parts.length = 0; h.tick(1000 * DT); stand();
    const sparks = new Set(g.parts.filter(q => q.c === AMBER).map(q => Math.sign(q.x - g.P.x))); assert.equal(sparks.size, 1, `${kind}: sparks on one side`); told = [...sparks][0]; g.gardenRaidT = 0;
    run(w, 40, now => {
      stand(); const fresh = raid(g).filter(k => !known.has(k)); fresh.forEach(k => known.add(k)); if (fresh.length) came = now;
      if (fresh.length && told) { groups++; if (Math.sign(fresh[0].x - g.P.x) !== told) wrong.push(groups); told = 0; }
      else if (raid(g).length && now - came > 1) g.floatKrek = [];
      else if (!raid(g).length && g.rogueRun.raidRemaining) told = Math.sign(g.levelGuideObjective().target.x - g.P.x);
      return !g.gardenRaidActive;
    });
    assert.ok(groups >= 2, `${kind}: ${groups} groups`); assert.deepEqual(wrong, [], `${kind} with the gardener ${away} px beside the plant`);
  }
});

test('with friends the arrow of each points to where the next group will come from, at whichever plant', () => {
  for (const kind of ['swarm', 'thieves', 'divers']) {
    const { host, guest, sync, ids, x } = together(kind, 5, 2), far = x + 420, m = host.coop.members[ids[1]], known = new Set(), wrong = []; let told = null, groups = 0, came = 0;
    host.gardenPlots.push(plant(far, { id: 2 }));
    run({ h: { advance() {} }, g: host }, 60, now => {
      Object.assign(host.P, { x, y: host.surfaceY(x), vx: 0, vy: 0, st: 'free', grounded: true }); Object.assign(m.avatar, { x: far, y: host.surfaceY(far), vx: 0, vy: 0, st: 'free', grounded: true, world: 5 }); m.last = 1e12; host.gardenPlots.forEach(p => { p.health = 1; });
      const fresh = raid(host).filter(k => !known.has(k)); fresh.forEach(k => known.add(k)); if (fresh.length) came = now;
      if (fresh.length && told) { groups++; [x, far].forEach((at, i) => { if (Math.sign(fresh[0].x - at) !== told[i]) wrong.push(`group ${groups} ${i ? 'friend' : 'host'}`); }); told = null; }
      else if (raid(host).length && now - came > 1) host.floatKrek = [];
      else if (!raid(host).length && host.rogueRun.raidRemaining && !told) { sync(); Object.assign(guest.P, { x: far, y: guest.surfaceY(far) }); told = [host, guest].map(g => Math.sign(g.levelGuideObjective().target.x - g.P.x)); }
      return !host.gardenRaidActive;
    });
    assert.ok(groups >= 1, `${kind}: ${groups} groups`); assert.deepEqual(wrong, [], kind);
  }
});

test('the helpers of a roaming guardian are not birds of the wave', () => {
  const w = before('thieves', { stage: 5 }), { g } = w; run(w, 2, () => raid(g).length); const n = raid(g).length, text = g.levelGuideObjective().text;
  const boss = g.makeStageBoss(3, true); Object.assign(boss, { overstay: true, guardianStage: -1, raid: false }); g.floatKrek.push(boss);
  g.summonBossGuard(boss, 1, 0); assert.equal(g.floatKrek.length, n + 2); assert.equal(raid(g).length, n); assert.equal(g.levelGuideObjective().text, text, 'the label counts thieves only');
  const own = g.makeStageBoss(5); g.summonBossGuard(own, 1, 0); assert.equal(raid(g).length, n + 1, "the shrine's guardian keeps its helpers");
});

test('a guardian called before the last wave sounds like a guardian, not like the wave that will not come', () => {
  for (const kind of ['swarm', 'thieves', 'roost', 'divers']) {
    const w = before(kind, { stage: 5, n: 3 }), { h, g } = w, tones = []; g.gardenWave = 1; g.gardenRaidT = 9;
    h.window.AudioContext = fakeAudio(tones); h.key('keydown', 'ArrowLeft'); h.key('keyup', 'ArrowLeft'); h.tick(1000 * DT); tones.length = 0;
    assert.ok(g.startGardenGuardian()); for (let i = 0; i < 20; i++) h.tick(1000 * DT);
    assert.equal(g.gardenWave, 3); assert.ok(tones.includes(440), `${kind}: the horn`); assert.deepEqual([1047, 587, 392, 523].filter(q => tones.includes(q)), [], `${kind}: no other call`);
  }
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

test('thieves start inside the room, however near the wall the plant stands', () => {
  let near = 0;
  for (const stage of GARDENS.slice(0, 19)) for (const n of [0, 1, 2]) {
    const { g } = before('thieves', { stage }), L = g.stageLayout(), site = L.guardianSites[n]; if (!L.bounds) continue;
    g.gardenPlots[0].x = site.courtX; Object.assign(g.P, { x: site.courtX, y: g.surfaceY(site.courtX) });
    for (const side of [-1, 1]) { const k = g.waveKrek(g.WAVES.thieves, { n: 0, i: 0 }, side, false), x = k.x; assert.ok(x >= L.bounds.x0 + 12 && x <= L.bounds.x1 - 12, `garden ${stage} court ${n} side ${side}: ${x} in ${L.bounds.x0}..${L.bounds.x1}`); if (Math.abs(x - site.courtX) < 109) near++; }
  }
  assert.ok(near > 0, 'some courts lie that near a wall');
});

test('a thief among the scouts gives back only the seed it took', () => {
  const { g } = before('thieves', { stage: 5 }); g.gardenPlots = []; const xp = g.rogueRun.xp, k = g.makeKrek(1, false, 3); Object.assign(k, { x: g.P.x + 4, y: g.P.y - 14, scout: true, stolen: 1, stoleAt: g.P.x + 4, escape: 1 }); g.floatKrek = [k];
  g.updateKrek(DT); assert.ok(k.leaving && !k.stolen); assert.equal(g.seedPickups.reduce((n, q) => n + q.amount, 0), 1); assert.equal(g.gardenStats.defended || 0, 0); assert.equal(g.rogueRun.xp, xp);
});

test('a touched thief of the cache keeper counts as beaten, once', () => {
  const { g } = before('thieves', { stage: 5 }), k = g.makeKrek(1, false, 3); g.updateWonders(0);
  Object.assign(g.wonders, { en: 'keeper', enx: g.P.x, eny: g.P.y, t: 1, ent: 1, end: 0, ens: 1, keeperKills: 1, keeperRemaining: 0, keeperTell: 0 });
  Object.assign(k, { x: g.P.x + 4, y: g.P.y - 14, stolen: 1, stoleAt: g.P.x + 4, escape: 1, keeperWorld: 5 }); g.floatKrek = [k];
  g.updateKrek(DT); assert.equal(g.wonders.keeperKills, 2); k.hp = 0; g.burstKrek(k); assert.equal(g.wonders.keeperKills, 2); g.floatKrek = [k]; k.hp = 1; g.updateWonders(DT); assert.ok(g.wonders.end > 0, 'the keeper pays while it still flies off');
});

test('the groups of a wave go round the gardeners and the plants beside them', () => {
  for (const kind of ['swarm', 'thieves']) {
    const { host, x, ids } = together(kind, 5, 2), far = x + 420, m = host.coop.members[ids[1]], seen = new Map();
    host.gardenPlots.push(plant(far, { id: 2 })); Object.assign(m.avatar, { x: far, y: host.surfaceY(far), world: 5 });
    run({ h: { advance() {} }, g: host }, 60, () => { m.avatar.world = 5; for (const k of raid(host)) if (!seen.has(k)) seen.set(k, Math.abs(k.x - x) < Math.abs(k.x - far) ? 'A' : 'B'); host.floatKrek = host.floatKrek.filter(k => Math.random() > .02); return !host.gardenRaidActive; });
    assert.match([...seen.values()].join(''), /^A{2,}B{2,}(A{2,}(B{2,})?)?$/, kind);
  }
});

test('sleepers sit four to a nest on floors the slowest gardener walks to and home from in time', () => {
  const { game: probe } = loadGame({}); probe.resetRogueRun('WAVES', { classId: 'mech' });
  let places = 0, bare = 0, nests = 0, near = 0, far = 0; const late = [];
  for (const stage of GARDENS.filter(world => world !== 2)) { // They never come in the second garden.
    let n; probe.rogueRun.world = stage; for (probe.rogueRun.seed = 1; !(n = [1, 2, 3].find(w => probe.waveStyle(w) === 'roost')); probe.rogueRun.seed++);
    const room = enter(stage, { seed: probe.rogueRun.seed }), { g, L, S } = room, P = g.P, put = (x, y) => { g.heldL = g.heldR = g.heldUp = g.heldDown = false; Object.assign(P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: null, coyote: .1, ladderId: null, ladderRegrab: 0 }); g.guideMap.at = -9; };
    for (const home of plantSpots(room, stage, 480)) {
      const soil = g.surfaceY(home); places++; put(home, soil); g.floatKrek = []; g.gardenPlots = [plant(home)]; g.rogueRun.firefly = null; g.rogueRun.clearedWorld = 0; Object.assign(g, { gardenWave: n - 1, gardenRaidT: 0, gardenRaidActive: false, bossEvent: null });
      g.updateGardenFun(DT); const all = raid(g); if (!all.length) { bare++; assert.equal(g.rogueRun.raidRemaining, g.rogueRun.raidTotal, 'without a nest it is an ordinary wave'); continue; }
      assert.ok(all.length === g.rogueRun.raidTotal && !g.rogueRun.raidRemaining && all.every(k => k.roost >= 12));
      for (let i = 0; i < all.length; i += 4) {
        const nest = all.slice(i, i + 4), where = `garden ${stage}, plant ${Math.round(home - g.levelOriginX(stage))}, nest ${Math.round(nest[0].x - home)}`; nests++; const show = nest.map(k => [Math.round(k.x - nest[0].x), Math.round(k.perch - nest[0].perch), g.playerWetAt(k.x, k.perch + 5)].join('/')).join(' ');
        for (const k of nest) { const y = k.perch + 5; assert.ok(Math.abs(k.x - nest[0].x) <= 24 && Math.abs(k.perch - nest[0].perch) < 4 && !g.playerWetAt(k.x, y), `${where}: side by side and dry: ${show}`); assert.ok(Math.abs(g.surfaceY(k.x) - y) < 4.5 || S.at(L, k.x, y, 4), `${where}: on a floor`); }
        put(home, soil); const there = follow(g, { x: nest[0].x, y: nest[0].perch + 5 }, 88); assert.equal(typeof there, 'number', `${where}: there, ${there}`);
        put(nest[0].x, nest[0].perch + 5); const back = follow(g, { x: home, y: soil }, 88); assert.equal(typeof back, 'number', `${where}: and back, ${back}`); if (there + back > 12) late.push(`${where} ${(there + back).toFixed(1)} s`); if (!i) near += there; else if (i + 4 >= all.length) far += there;
      }
    }
  }
  assert.ok(places > 30 && bare / places < .08, `${bare} of ${places} plants have no nest near them`); assert.ok(nests / (places - bare) > 1.8, `${nests} nests`); assert.deepEqual(late, []); assert.ok(near < far * .8, `the nearest nest is the first to wake: ${near.toFixed(0)} s to all the first, ${far.toFixed(0)} s to the last`);
});

test('asleep they do nothing and fall to any hit; the nearest nest wakes first, one bird after the other', () => {
  for (const difficulty of ['medium', 'hard']) {
    const w = before('roost', { stage: 5, n: 3, difficulty }), { g, p } = w, P = g.P; run(w, 1); const all = raid(g), first = all[0];
    assert.ok(all.length >= 8 && first.elite && all.every(k => k.y === k.perch));
    const quiet = () => { const at = all.map(k => [k.x, k.y].join()); Object.assign(P, { x: first.x - 6, y: first.perch + 5, vx: 80, lampLit: 1 }); run(w, .5); assert.deepEqual(all.map(k => [k.x, k.y].join()), at, 'neither running nor a lantern moves them'); }; quiet(); Object.assign(P, { vx: 0, lampLit: 0 });
    assert.ok(p.health === 1 && !g.runHazards.length); const hurt = [first, all[1]]; hurt.forEach(k => g.damagePest(k, .05, k.x)); assert.ok(hurt.every(k => !g.floatKrek.includes(k)), 'the weakest hit fells the leader too');
    P.x = w.x - 500; P.y = g.surfaceY(P.x); let woke = [], at = []; const left = raid(g); run(w, 14, now => { for (const k of left) if (!(k.roost > 0) && !woke.includes(k)) { woke.push(k); at.push(now); } return woke.length >= 2; });
    assert.deepEqual(woke, left.slice(0, 2), 'in the order of the nests'); assert.ok(Math.abs(at[1] - at[0] - g.runRaidInterval()) < .1, `${(at[1] - at[0]).toFixed(2)} s apart`); run(w, 2); assert.ok(Math.abs(woke[0].x - w.x) < 200 && woke[0].target === p, 'awake it is a pest like the others');
  }
});

test('all of them hit in their sleep: the wave is over before it began', () => {
  const w = before('roost', { stage: 1 }), { g } = w; run(w, 2); raid(g).forEach(k => g.damagePest(k, .3, k.x)); const at = run(w, 3, () => !g.gardenRaidActive);
  assert.ok(at >= 0 && at < .2 && w.p.health === 1);
});

test('while they sleep the label counts and the arrow leads over the floors to the nearest nest', () => {
  const w = before('roost', { stage: 5 }), { g } = w, wave = g.gardenWave + 1; g.gardenRaidT = 8.2; assert.equal(g.levelGuideObjective().text, `SLEEPERS ${wave}/3 IN 9`); g.gardenRaidT = 0; run(w, .5);
  const seen = new Set(); let q; run(w, 11, () => { q = g.levelGuideObjective(); assert.ok(raid(g).includes(q.target) && q.id === 'roost'); seen.add(q.text); if (/IN [123]$/.test(q.text)) assert.equal(q.ink, '#ffae71'); });
  assert.ok(seen.has('HIT THEM ASLEEP') && seen.has('THEY WAKE IN 10') && seen.has('THEY WAKE IN 3') && seen.has('THEY WAKE IN 1'), [...seen].join()); run(w, 1.5);
  q = g.levelGuideObjective(); assert.equal(q.id, 'roost'); assert.equal(q.text, `HIT ${raid(g).filter(k => k.roost > 0).length} ASLEEP`, 'the first is awake and on its way');
  raid(g).forEach(k => { k.roost = 0; }); q = g.levelGuideObjective(); assert.equal(q.id, 'raid'); assert.equal(q.text, `WAVE ${wave}/3 - ${raid(g).length} LEFT`);
});

test('while a nest still sleeps the label keeps to it, until one that woke is at the plant', () => {
  const w = before('roost', { stage: 5 }), { g, x, p } = w; run(w, .5); const all = raid(g), text = () => g.levelGuideObjective(); assert.ok(all.length >= 8);
  const early = all.slice().sort((a, b) => a.roost - b.roost).slice(0, 2); early.forEach(k => { k.roost = 0; k.x = x - 90; k.y = g.surfaceY(x) - 60; });
  let q = text(); assert.equal(q.text, `HIT ${all.length - 2} ASLEEP`); assert.equal(q.id, 'roost'); assert.ok(all.includes(q.target) && !early.includes(q.target), 'the arrow leads to one that sleeps');
  early[0].x = x - 12; early[0].y = g.surfaceY(x) - 12; q = text(); assert.equal(q.text, `WAVE ${g.gardenWave}/3 - ${all.length} LEFT`); assert.equal(q.target, early[0], 'the one at the plant, however near the others sleep');
});

test('a small z rises from a nest, from one bird after the other, and stops when they wake', () => {
  const w = before('roost', { stage: 5 }), { g } = w; run(w, .5); const all = raid(g), nest = all.filter(k => Math.hypot(k.x - all[0].x, k.perch - all[0].perch) < 26), seen = new Set(); assert.equal(nest.length, 4);
  g.floatKrek = nest; g.camX = nest[0].x - 60; g.camY = nest[0].y - 60; const draw = g.ctx.fillRect, marks = [];
  g.ctx.fillRect = (x, y, w, h) => { if (g.ctx.fillStyle === '#e8e2c4') marks.push([x + g.camX, y + g.camY]); };
  for (let t = 0; t < 8; t += .1) { marks.length = 0; g.drawKrek(t); assert.ok(marks.length, `at ${t.toFixed(1)} s`); const xs = marks.map(m => m[0]), ys = marks.map(m => m[1]); assert.ok(Math.max(...xs) - Math.min(...xs) <= 4, 'one z at a time'); assert.ok(Math.max(...ys) < nest[0].y, 'above the bird'); seen.add(nest.reduce((a, b) => Math.abs(b.x - xs[0]) < Math.abs(a.x - xs[0]) ? b : a)); }
  assert.equal(seen.size, 4); nest.forEach(k => { k.roost = 0; }); marks.length = 0; g.drawKrek(9); assert.equal(marks.length, 0); g.ctx.fillRect = draw;
});

test('friends see the same nests, and a new host lets the same birds sleep on', () => {
  const { host, guest, sync, room, phone, x, ids } = together('roost', 5, 2); run({ h: { advance() {} }, g: host }, 4); sync();
  const view = g => [...raid(g)].map(k => [k.x, k.y, k.perch, k.roost.toFixed(3), k.kind].join()); assert.ok(view(host).length >= 12, 'one nest more for a second gardener'); assert.deepEqual(view(guest), view(host)); assert.equal(guest.levelGuideObjective().text, host.levelGuideObjective().text);
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] }); Object.assign(guest.P, { x: x - 420, st: 'free' }); const all = raid(guest);
  run({ h: phone, g: guest }, 7); assert.ok(all.every(k => k.roost > 0 && k.y === k.perch)); run({ h: phone, g: guest }, 3); assert.ok(all.some(k => !(k.roost > 0)));
});

test('when the last plant falls the sleepers leave too, and the same kind comes again', () => {
  const w = before('roost', { stage: 5 }), { g, p } = w, wave = g.gardenWave + 1; run(w, 3); const all = raid(g); p.health = 0; p.dead = 8; run(w, 2);
  assert.ok(all.length && all.every(k => k.leaving) && !g.gardenRaidActive && g.gardenWave === wave - 1); run(w, 13); assert.equal(raid(g).length, 0); assert.ok(all.every(k => !g.floatKrek.includes(k))); assert.equal(g.waveStyle(g.gardenWave + 1), 'roost');
});

test('where no nest fits an ordinary wave takes their place', () => {
  const w = before('roost', { stage: 5 }), { g } = w, x = g.levelOriginX(5) + 312; w.p.x = x; Object.assign(g.P, { x, y: g.surfaceY(x) }); const wave = g.gardenWave + 1;
  run(w, 2, () => raid(g).length >= 1); const total = g.rogueRun.raidTotal, defended = g.gardenStats.defended || 0, [first] = raid(g); assert.ok(first && !(first.roost > 0) && first.diver === undefined && g.rogueRun.raidRemaining >= total - 2);
  assert.equal(g.levelGuideObjective().text, `WAVE ${wave}/3 - ${raid(g).length + g.rogueRun.raidRemaining} LEFT`);
  assert.ok(run(w, 60, () => { raid(g).forEach(k => g.damagePest(k, 50, k.x)); return !g.gardenRaidActive; }) > 0, 'and it ends'); assert.equal(g.gardenStats.defended - defended, total);
});

test('divers sweep in high from the side of their group, one after the other, and show in time where each will fall', () => {
  for (const [stage, classId] of [[2, 'bulwark'], [5, 'mech'], [14, 'mycel'], [17, 'mech']]) {
    const w = before('divers', { stage, classId: classId === 'mycel' ? 'herbalist' : classId }), { g, x } = w, P = g.P, ground = P.y, side = Math.sign(1), came = new Map(), falls = [];
    run(w, 7, now => {
      Object.assign(P, { x, y: ground, vx: 0, vy: 0, st: 'free', grounded: true });
      for (const k of raid(g)) {
        if (!came.has(k)) { came.set(k, { now, side: Math.sign(k.x - x) }); assert.ok(Math.abs(k.x - x) > 90 && Math.abs(k.y - ground + 60) < 4, `garden ${stage}: ${Math.round(k.x - x)},${Math.round(k.y - ground)}`); }
        const q = came.get(k); if (k.divePhase === 1 && !q.warned) { q.warned = now; const h = g.runHazards.find(h => h.id === k.diveHazard); assert.ok(h && h.x === x && h.type === 'gust' && Math.abs(h.tell - 1.21) < .05, 'the mark on the floor under the gardener'); assert.ok(Math.abs(k.x - x) <= 36, `it falls steeply, from ${Math.round(k.x - x)} px beside`); }
        if (k.divePhase === 2 && !q.fell) { q.fell = now; falls.push(now); assert.ok(now - q.warned > .8, `${(now - q.warned).toFixed(2)} s of warning`); }
      }
    });
    const first = [...came.values()].slice(0, 3); assert.ok(falls.length >= 3 && first.every(q => q.fell), `garden ${stage}: ${falls.length} fell`);
    assert.equal(new Set(first.map(q => q.side)).size, 1, 'a group keeps to its side'); for (let i = 1; i < 3; i++) assert.ok(first[i].now - first[i - 1].now > .6 && falls[i] - falls[i - 1] > .5, 'one after the other');
  }
  const w = before('divers', { stage: 5 }), { g, x } = w; run(w, 2.5); g.floatKrek = []; const side = Math.sign(g.levelGuideObjective().target.x - x); assert.ok(g.rogueRun.raidRemaining > 0);
  run(w, 5, () => raid(g).length > 0); assert.equal(Math.sign(raid(g)[0].x - x), side, 'the arrow told the truth');
});

test('a step aside and the diver crashes; a hit sends it on to the plant with a smaller bite; nobody dives twice', () => {
  for (const how of ['step', 'dodge', 'stand']) {
    const w = before('divers', { stage: 5 }), { g, x, p } = w, P = g.P, ground = P.y; let k, dives = 0, phase = 0;
    const defended = g.gardenStats.defended || 0;
    run(w, 6, () => {
      k ||= raid(g)[0]; Object.assign(P, { y: ground, vx: 0, vy: 0, st: 'free', grounded: true }); if (!k) return;
      if (k.divePhase === 2 && phase !== 2) dives++; phase = k.divePhase;
      if (how === 'step' && k.divePhase) P.x = x + 18; if (how === 'dodge') P.dodgeT = k.divePhase === 2 ? .2 : 0;
      return dives && !k.divePhase;
    });
    assert.equal(dives, 1); const hit = how === 'stand'; assert.equal(g.floatKrek.includes(k), hit, how);
    if (!hit) { assert.equal(g.gardenStats.defended - defended, 1, 'it counts as beaten'); continue; }
    g.floatKrek = [k]; g.rogueRun.raidRemaining = 0; P.x = x - 300; k.x = x + 6; k.y = ground - 20; let bitten = 0;
    run(w, 8, () => { if (k.divePhase) dives++; bitten = 1 - p.health; return bitten > 0; }); assert.ok(bitten > 0 && dives === 1, `${dives} dives, ${bitten}`);
    const plain = { ...k, diver: undefined }, full = { ...p, health: 1 }; p.health = 1; g.biteGarden(k, p); const small = 1 - p.health; p.health = 1; g.biteGarden(plain, p); assert.ok(Math.abs(small / (1 - p.health) - .4) < .02, `${small} of ${1 - p.health}`);
  }
});

test('a diver that hit somebody is to be hit now, and the label says so to friends too', () => {
  const { host, guest, sync, x } = together('divers', 5, 2), w = { h: { advance() {} }, g: host }, y = host.P.y, text = g => g.levelGuideObjective().text, through = () => raid(host).filter(k => k.diver && !k.divePhase && k.diveCool > 9);
  const still = () => { Object.assign(host.P, { x, y, vx: 0, vy: 0, st: 'free', grounded: true }); host.gardenPlots[0].health = 1; };
  run(w, 3, () => { still(); return raid(host).length > 1; }); assert.equal(text(host), `DODGE ${host.rogueRun.raidRemaining + raid(host).length} DIVERS`);
  run(w, 12, () => { still(); return through().length; }); const [k] = through(); assert.ok(k); sync(); for (const g of [host, guest]) assert.equal(text(g), 'HIT THE BIRD'); assert.equal(host.levelGuideObjective().target, k);
  run(w, 12, () => { still(); return through().length > 1; }); sync(); for (const g of [host, guest]) assert.equal(text(g), `HIT ${through().length} BIRDS`);
  host.floatKrek = host.floatKrek.filter(q => !through().includes(q)); assert.equal(text(host), `DODGE ${host.rogueRun.raidRemaining + raid(host).length} DIVERS`);
});

test('a diver scared by the lantern comes back for its one fall instead of going to the plant', () => {
  for (const stage of [3, 8, 14]) {
    const w = before('divers', { stage }), { g, p } = w, P = g.P, ground = P.y; let k, scared = -1, again = -1;
    run(w, 14, now => {
      k ||= raid(g)[0]; Object.assign(P, { y: ground, vx: 0, vy: 0, st: 'free', grounded: true }); P.lampLit = 1; if (!k) return; g.floatKrek = [k];
      if (scared < 0 && k.flee > 0) scared = now; if (scared >= 0 && k.divePhase === 2) again = now;
      return again >= 0 && !k.divePhase;
    });
    assert.ok(scared > 0 && again > scared && again - scared < 5, `garden ${stage}: scared at ${scared.toFixed(1)}, falls at ${again.toFixed(1)}`); assert.equal(p.health, 1, `garden ${stage}: the plant is whole`);
  }
});

test('a diver scared or hit in its fall brakes instead of sinking into the floor', () => {
  for (const how of ['lantern', 'hit']) {
    const w = before('divers', { stage: 8 }), { g } = w, P = g.P, ground = P.y; let k, broken = 0, low = -999;
    run(w, 8, () => {
      k ||= raid(g)[0]; Object.assign(P, { y: ground, vx: 0, vy: 0, st: 'free', grounded: true }); if (!k) return;
      if (k.divePhase === 2 && k.diveT < .2) { if (how === 'lantern') P.lampLit = 1; else { k.hp = k.maxHp = 50; g.damagePest(k, .1, P.x); } }
      if (k.flee > 0) { broken++; low = Math.max(low, k.y - g.surfaceY(k.x)); }
      return broken > 20;
    });
    assert.ok(broken > 20, how); assert.ok(low < 0, `${how}: ${low.toFixed(1)} px below the floor`);
  }
});

test('divers end their wave alone where the gardener stands far from the plant', () => {
  const w = before('divers', { stage: 5 }), { g, x } = w, P = g.P, away = x - 420, y = g.surfaceY(away); w.p.health = 1;
  assert.ok(run(w, 60, () => { Object.assign(P, { x: away, y, vx: 0, vy: 0, st: 'free', grounded: true }); w.p.health = 1; raid(g).forEach(k => {
    if (k.diver && k.diveCool > 90 && !k.divePhase) g.damagePest(k, 50, k.x);
    else if (k.diver && !k.divePhase && !k.diveCool && k.vx) { assert.equal(Math.sign(k.target ? k.target.x - k.x : k.vx), Math.sign(away - k.x), 'it looks where it flies'); k.target = w.p; }
  }); return !g.gardenRaidActive; }) > 0);
});

test("whether a diver hit a friend is for the friend's own device to say, however late the host hears of it", () => {
  for (const how of ['steps aside', 'dodges', 'stands', 'says nothing']) for (const late of [.06, .24]) {
    const { host, guest, sync, x, ids } = together('divers', 5, 2), m = host.coop.members[ids[1]], fx = x - 260, fy = host.surfaceY(fx), y = host.P.y, w = { h: { advance() {} }, g: host }, label = () => host.levelGuideObjective().text;
    let k, landed = -1, told = false; const defended = host.gardenStats.defended || 0;
    const end = run(w, 24, now => {
      Object.assign(host.P, { x, y, vx: 0, vy: 0, st: 'free', grounded: true }); Object.assign(m.avatar, { x: fx, y: fy, vx: 0, vy: 0, st: 'free', grounded: true, world: 5 }); m.last = 1e12; host.gardenPlots[0].health = 1;
      if (!k) { k = raid(host).find(q => q.divePhase === 1 && q.diveX === fx); if (!k) return; }
      const h = host.runHazards.find(q => q.id === k.diveHazard); if (landed < 0 && h && h.tell <= 0) { landed = now; host.floatKrek = [k]; }
      if (landed >= 0 && k.divePhase) assert.doesNotMatch(label(), /HIT/, 'not before the word is there');
      // By then the friend's own screen shows it land, too; the host still sees them under it.
      if (landed >= 0 && !told && now >= landed + late) { told = true; sync(); Object.assign(guest.P, { x: how === 'steps aside' ? fx + 18 : fx, y: fy, vx: 0, vy: 0, st: 'free', grounded: true, dodgeT: how === 'dodges' ? .1 : 0, hurt: 0 }); guest.updateHazardContact(); assert.equal(guest.P.hurt > 0, how === 'stands' || how === 'says nothing'); if (how !== 'says nothing') host.coopInput(ids[1], { avatar: JSON.parse(JSON.stringify(guest.coopAvatar())), actions: [] }); }
      return landed >= 0 && (!host.floatKrek.includes(k) || !k.divePhase);
    });
    assert.ok(end >= 0 && end - landed <= .5, `${how}: decided after ${end - landed}`); assert.equal(host.floatKrek.includes(k), how === 'stands', `${how}, ${late} s later`);
    if (how !== 'stands') assert.equal(host.gardenStats.defended - defended >= 1, true, 'it counts as beaten'); else assert.equal(label(), 'HIT THE BIRD');
  }
});

test('a diver that is hit or scared while it lies there does not fall a second time', () => {
  const { host, x, ids } = together('divers', 5, 2), m = host.coop.members[ids[1]], fx = x - 260, fy = host.surfaceY(fx), y = host.P.y; let k;
  run({ h: { advance() {} }, g: host }, 24, () => {
    Object.assign(host.P, { x, y, vx: 0, vy: 0, st: 'free', grounded: true }); Object.assign(m.avatar, { x: fx, y: fy, vx: 0, vy: 0, st: 'free', grounded: true, world: 5 }); m.last = 1e12; host.gardenPlots[0].health = 1;
    k ||= raid(host).find(q => q.divePhase === 1 && q.diveX === fx); return k && k.divePhase === 3;
  });
  assert.equal(k.divePhase, 3); host.damagePest(k, .01); assert.equal(k.divePhase, 0); assert.ok(k.diveCool > 9);
});

test("a friend's roll or lantern that reaches the host late does not send the bird on to the plant", () => {
  for (const how of ['roll', 'roll under the falling bird', 'lantern']) {
    const { host, x, ids } = together('divers', 5, 2), m = host.coop.members[ids[1]], fx = x - 260, fy = host.surfaceY(fx), y = host.P.y; let k, lies = 0;
    run({ h: { advance() {} }, g: host }, 24, () => {
      Object.assign(host.P, { x, y, vx: 0, vy: 0, st: 'free', grounded: true }); Object.assign(m.avatar, { x: fx + lies, y: fy, vx: 0, vy: 0, st: 'free', grounded: true, world: 5 }); m.last = 1e12; host.gardenPlots[0].health = 1;
      k ||= raid(host).find(q => q.divePhase === 1 && q.diveX === fx); if (!k || !(k.divePhase === 3 || how.endsWith('bird') && k.divePhase === 2 && k.y > fy - 30)) return lies > 0 && !k.divePhase;
      host.floatKrek = [k]; lies += 6; assert.ok(lies < 90, 'not for ever');
      if (how === 'lantern') m.avatar.lampLit = 1; else { m.dodge ||= { world: 5, id: 7, dir: 1, origin: fx, x: fx, y: fy, progress: 0, expires: 1e12 }; host.coopDodgeContact(m, 0); }
    });
    assert.ok(k && lies, how); assert.ok(!host.floatKrek.includes(k), `${how}: it crashes`);
  }
});

test('no diver falls on a gardener who is down', () => {
  const { host, x, ids } = together('divers', 5, 2), m = host.coop.members[ids[1]], y = host.P.y; host.rogueRun.difficulty = 'hard'; m.vital = { hp: 0, max: 100 }; const dives = [];
  run({ h: { advance() {} }, g: host }, 14, () => {
    Object.assign(host.P, { x, y, vx: 0, vy: 0, st: 'free', grounded: true }); Object.assign(m.avatar, { x: x - 20, y, vx: 0, vy: 0, st: 'free', grounded: true, world: 5 }); m.last = 1e12; host.gardenPlots[0].health = 1; if (host.coop.members[ids[0]].vital) host.coop.members[ids[0]].vital.hp = 100;
    for (const k of raid(host)) if (k.divePhase === 1 && !dives.includes(k)) { dives.push(k); assert.equal(k.diveX, x, 'at the one who stands'); }
  });
  assert.ok(dives.length > 2, `${dives.length} dives`);
});

test('the second group dives at the friend, whose dodge counts as well', () => {
  const { host, x, ids } = together('divers', 5, 2), m = host.coop.members[ids[1]], fx = x - 260, fy = host.surfaceY(fx), y = host.P.y, w = { h: { advance() {} }, g: host }, own = [], friends = [];
  const still = () => {
    Object.assign(host.P, { x, y, vx: 0, vy: 0, st: 'free', grounded: true }); Object.assign(m.avatar, { x: fx, y: fy, vx: 0, vy: 0, st: 'free', grounded: true, world: 5 }); m.last = 1e12; host.gardenPlots[0].health = 1;
    for (const k of raid(host)) if (k.divePhase === 1) { const list = k.diveX === fx ? friends : own; if (!list.includes(k)) list.push(k); }
  };
  run(w, 20, () => { still(); return friends.length; }); assert.ok(own.length >= 3 && own.every(k => k.diveX === x), 'the first group dives at the host'); const [k] = friends; assert.ok(k);
  m.dodge = { world: 5, expires: 1e12 }; run(w, 3, () => { still(); return !k.divePhase; }); assert.ok(!host.floatKrek.includes(k), 'past the friend it crashes');
  m.dodge = null; run(w, 4, () => { still(); if (friends[1]) m.avatar.struck = friends[1].diveHazard; return friends.length > 1 && !friends[1].divePhase; }); assert.ok(host.floatKrek.includes(friends[1]), 'the next one hits');
  // The third was on its way to the friend when the friend went down: it turns to the gardener who still stands.
  host.floatKrek = []; let k3; run(w, 20, () => { still(); k3 = raid(host).find(k => k.diver && !k.divePhase && !k.diveCool); return k3; }); host.rogueRun.difficulty = 'hard'; m.vital = { hp: 0, max: 100 }; host.P.x = x; k3.x = fx + 40;
  run(w, .2, () => { still(); }); assert.ok(k3.vx > 100, `toward the host, ${k3.vx}`);
});
