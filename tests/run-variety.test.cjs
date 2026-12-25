const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot, fell } = require('./game-harness.cjs');

function fresh(difficulty = 'medium', mode = 'garden') {
  const h = loadGame({ __randomSeed: 4242 }), g = h.game;
  g.resetRogueRun('VARIETY', { classId: 'mech', difficulty, mode });
  g.rogueRun.seed = 73; g.floatKrek = []; g.runHazards = [];
  g.gardenPlots = [plot({ id: 1, x: g.P.x, growth: .6, moisture: .8 })];
  return h;
}
function stand(g, x, y) {
  Object.assign(g.P, { x, y, vx: 0, vy: 0, grounded: true, wet: false, st: 'free' });
}

test('a run introduces seven roles in its first minute and all ten within two as it moves on, without early rats', () => {
  const { game: g } = fresh(), seen = new Set(), firstMinute = new Set();
  for (let i = 0; i < 1200; i++) {
    g.updateRunCompetition(.1); g.updateGardenFun(.1); g.updateKrek(.1);
    for (const k of [...g.floatKrek]) {
      seen.add(k.kind); if (g.runElapsed <= 60) firstMinute.add(k.kind);
      g.damagePest(k, 100000, k.x - k.face * 10);
    }
    if (g.rogueRun.world === 1 && g.gardenWave === 3 && !g.gardenRaidActive) {
      g.enterLevel(2, 'local', true); g.gardenPlots = [plot({ id: 1, x: g.P.x, growth: .6, moisture: .8 })];
    }
  }
  assert.ok(firstMinute.size >= 7, [...firstMinute].join(','));
  assert.equal(seen.size, 10); assert.equal(seen.has(8), false);
});

test('an armoured pest drops its front guard only while a hit from behind staggers it', () => {
  const { game: g } = fresh(), k = g.makeKrek(1, false, 5), hit = side => { const hp = k.hp; g.damagePest(k, 1, k.x + side * k.face * 10); return hp - k.hp; };
  Object.assign(k, { x: g.P.x, y: g.P.y - 14, hp: 1000, maxHp: 1000 }); g.floatKrek = [k];
  const guarded = hit(1); hit(-1); assert.ok(k.flee > 0); assert.equal(hit(1), guarded * 4);
  for (let i = 0; i < 60 && k.flee > 0; i++) g.updateKrek(1 / 60);
  assert.equal(hit(1), guarded);
});

test('a blocked hit shows on the shield instead of flashing like a wound, and the sparks end by themselves', () => {
  const { game: g } = fresh(), k = g.makeKrek(1, false, 5);
  Object.assign(k, { x: g.P.x, y: g.P.y - 14, hp: 1000, maxHp: 1000, bite: 9 }); g.floatKrek = [k];
  g.damagePest(k, 1, k.x + k.face * 10); assert.equal(k.flash, 0); assert.ok(k.guard > 0);
  for (let i = 0; i < 60; i++) g.updateKrek(1 / 60); assert.equal(k.guard, 0);
  g.damagePest(k, 1, k.x - k.face * 10); assert.equal(k.flash, 1); assert.equal(k.guard, 0);
});

test('an ordinary pest does not hang on by a thread: one bomb fells it all through the first garden', () => {
  const { game: g } = fresh(), hit = (elapsed, level, kind) => { g.runElapsed = elapsed; g.rogueRun.level = level; const k = g.makeKrek(1, false, kind); g.floatKrek = [k]; g.damagePest(k, 1, k.x - 10); return k.hp; };
  for (const [elapsed, level] of [[20, 1], [100, 4], [150, 5]]) assert.equal(hit(elapsed, level, 0), 0, `${elapsed} s, level ${level}`);
  assert.ok(hit(20, 1, 1) > 1, 'a beetle still takes two');
});

test('a healing moth mends a pest once over at most, so a guarded pair cannot hold a wave for ever', () => {
  const { game: g } = fresh(), beetle = g.makeKrek(1, false, 5), moth = g.makeKrek(1, false, 6), y = g.P.y - 60;
  const pair = seconds => { for (let t = 0; t < seconds && g.floatKrek.includes(beetle); t += .05) { Object.assign(beetle, { x: g.P.x, y, vx: 0, vy: 0, bite: 9 }); g.updateKrek(.05); } };
  Object.assign(beetle, { x: g.P.x, y, face: 1, raid: true, hp: 1, maxHp: 2 }); Object.assign(moth, { x: g.P.x - 20, y: y - 10, raid: true, hp: 1000, maxHp: 1000 }); g.floatKrek = [beetle, moth];
  pair(8); assert.equal(beetle.hp, 2, 'a wounded pest left alone is whole again');
  let hits = 1; for (; hits <= 40 && !g.damagePest(beetle, 1, beetle.x + beetle.face * 10); hits++) pair(4);
  assert.ok(hits <= 14, `${hits} hits on the shield`);
});

test('puzzles, meetings, nests and the hidden glint stand on open, dry soil inside the garden', () => {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 5 }), g = h.game, S = h.window.MaxStageLayout; g.resetRogueRun('test', { classId: 'mech' });
  const wide = { lights: 26, plates: 40, bells: 30 };
  for (let world = 1; world <= 20; world++) for (let seed = 1; seed <= 12; seed++) {
    g.rogueRun.seed = seed; g.rogueRun.world = world; g.activeStageLayout = null; g.wonders.next = '';
    g.wonders.seed = seed ^ 0x5bd1e995; g.secrets.seed = seed; g.rollSecrets(); g.rollWonders();
    const L = g.stageLayout(), room = L.bounds, spots = [['glint', g.secrets.spotX]], drawn = L.spots && L.spots.puzzle, reach = wide[g.wonders.pz] || 0;
    if (g.wonders.pz && g.wonders.pz !== 'perch' && !drawn) spots.push([g.wonders.pz, g.wonders.pzx], [g.wonders.pz, g.wonders.pzx - reach], [g.wonders.pz, g.wonders.pzx + reach]);
    for (let n = 0; n < 2; n++) {
      if (n || !g.wonders.en) g.rollMeeting();
      assert.ok(Math.abs(g.wonders.enx - g.wonders.pzx) >= 60 || drawn, `garden ${world}, seed ${seed}: ${g.wonders.en} stands clear of the puzzle`);
      assert.ok(Math.abs(g.wonders.enf - g.wonders.enx) >= 60, `garden ${world}, seed ${seed}: the way to the nest is worth walking`);
      spots.push([g.wonders.en, g.wonders.enx], ['nest', g.wonders.enf]);
    }
    for (const [kind, x] of spots) {
      const where = `garden ${world}, seed ${seed}: ${kind} at ${x}`, y = g.surfaceY(x);
      if (room) assert.ok(x >= room.x0 + 12 && x <= room.x1 - 12, `${where} is outside the room`);
      assert.ok(!S.solid(L, x, y, x, y), `${where} is in the rock`); assert.ok(!g.waterAt(x), `${where} is in the water`);
    }
  }
});

test('a pest that keeps its distance from a plant never settles inside the rock beside it', () => {
  for (const [stage, at] of [[2, 132], [6, 260], [16, -592]]) {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game, S = h.window.MaxStageLayout;
    g.resetRogueRun('ROCK', { classId: 'polge' }); g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null;
    const L = g.stageLayout(), x = g.levelOriginX(stage) + at, y = g.surfaceY(x), p = plot({ id: 1, x, growth: .9, moisture: .9 });
    for (const kind of [4, 9, 10]) for (const side of [1, -1]) {
      const k = g.makeKrek(side, false, kind); Object.assign(k, { x: x + side * 70, y: y - 34, raid: true });
      g.floatKrek = [k]; g.gardenPlots = [p]; g.runHazards = [];
      for (let t = 0; t < 20; t += .05) { k.bite = 9; p.health = 1; p.moisture = .9; g.updateKrek(.05); }
      assert.ok(Math.abs(k.x - x) < 64, `garden ${stage}, kind ${kind} stays with the plant`);
      assert.ok(!S.inRock(L, k.x, k.y), `garden ${stage}, kind ${kind} rests ${Math.round(k.x - x)},${Math.round(k.y - y)} from the plant`);
    }
  }
});

test('a bomb planted on the floor below reaches every pest that keeps its distance from a plant', () => {
  for (const [stage, at] of [[1, 0], [1, -140], [4, -220], [5, 312], [9, -306], [10, -696], [13, -713], [16, -220], [19, -93]]) {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game, S = h.window.MaxStageLayout, P = g.P;
    g.resetRogueRun('REACH', { classId: 'mech' }); Object.assign(g.rogueRun, { seed: 1, world: stage }); g.activeStageLayout = null; g.runActive = true; g.menuPaused = false;
    const L = g.stageLayout(), x = g.levelOriginX(stage) + at, p = plot({ id: 1, x, growth: .9, moisture: .9 });
    for (const kind of [4, 9, 10]) for (const side of [1, -1]) {
      const k = g.makeKrek(side, false, kind); Object.assign(k, { x: x + side * 90, y: g.surfaceY(x) - 34, raid: true, hp: 50, maxHp: 50 });
      g.floatKrek = [k]; g.gardenPlots = [p]; g.runHazards = []; g.bombs.length = 0; g.bombCool = 0;
      const wait = seconds => { for (let t = 0; t < seconds; t += .05) { k.bite = 9; p.health = 1; p.moisture = .9; g.updateKrek(.05); g.updateBombs(.05); } };
      const [left, below, right] = [-10, 0, 10].map(step => {
        wait(20);
        const bx = k.x + step, soil = g.bodyFloorY(bx, k.y), ledge = S.landing(L, bx, k.y - 1, bx, soil), y = ledge ? ledge.y : soil, hp = k.hp;
        Object.assign(P, { x: bx, y, vx: 0, vy: 0, grounded: true, wet: false, st: 'free', platform: ledge ? ledge.id : null }); g.bombCool = 0;
        assert.ok(g.throwBomb({ x: bx, y }, 0), 'the bomb is planted'); wait(2.2);
        return k.hp < hp;
      });
      assert.ok(below && (left || right), `garden ${stage} at ${at}, kind ${kind}, side ${side}: hit from the left ${left}, below ${below}, right ${right}`);
    }
  }
});

test('new roles arrive on the next selection, live crowds stay mixed and successive selections differ', () => {
  const { game: g } = fresh();
  const first = Array.from({ length: 4 }, () => g.nextRunEnemyKind());
  assert.equal(new Set(first).size, 4);
  g.runElapsed = 18; assert.equal(g.nextRunEnemyKind(), 4);
  g.runElapsed = 32; assert.equal(g.nextRunEnemyKind(), 5);
  g.runElapsed = 48; assert.equal(g.nextRunEnemyKind(), 6);
  for (let i = 0; i < 15; i++) g.floatKrek.push({ kind: 0, hp: 100 });
  let previous = -1;
  for (let i = 0; i < 40; i++) { const kind = g.nextRunEnemyKind(); assert.notEqual(kind, 0); assert.notEqual(kind, previous); previous = kind; }
  g.runElapsed = 100; const cycle = Array.from({ length: 10 }, (_, i) => g.waveEnemyKind(i));
  assert.equal(new Set(cycle).size, 10);
});

test('MASTER raids pair complementary threats, then leave a beat to defend before switching sides', () => {
  const { game: g } = loadGame({ __masterMap: require('../master-source.json').map, __randomSeed: 24 });
  const openings = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    g.resetRogueRun('VARIETY', { classId: 'mech', difficulty: 'medium' });
    g.rogueRun.seed = seed;
    g.P.x = 400;
    g.gardenPlots = [plot({ id: 1, x: g.P.x, growth: .6 })];
    g.gardenRaidT = 0;
    const times = [];
    for (let i = 0; i < 120 && times.length < 4; i++) {
      g.updateRunCompetition(.05);
      g.updateGardenFun(.05);
      if (g.floatKrek.length > times.length) times.push(g.runElapsed);
    }
    assert.equal(g.rogueRun.raidTotal, 7);
    assert.equal(g.rogueRun.raidRemaining, 3);
    const [a, b, c, d] = g.floatKrek;
    assert.ok(a.x < g.P.x && b.x < g.P.x && c.x > g.P.x && d.x > g.P.x);
    assert.deepEqual([[a.kind, b.kind].sort(), [c.kind, d.kind].sort()].sort(), [[0, 1], [2, 3]]);
    assert.ok(times[1] - times[0] < 1 && times[2] - times[1] > 2 && times[3] - times[2] < 1);
    openings.add(a.kind);
  }
  assert.ok(openings.size > 1);
});

test('MASTER keeps its chapter weights in patrols and guard rotations without losing unique introductions', () => {
  const { game: g } = loadGame({ __masterMap: require('../master-source.json').map, __randomSeed: 24 });
  g.resetRogueRun('VARIETY', { classId: 'mech', difficulty: 'medium' });
  g.runElapsed = 150;
  for (const [stage, favoured, other] of [[2, 2, 4], [3, 4, 5], [20, 5, 2]]) {
    g.rogueRun.world = stage;
    const patrols = Array(12).fill(0), guards = Array(12).fill(0);
    for (let seed = 1; seed <= 256; seed++) {
      g.rogueRun.seed = seed;
      g.rogueRun.enemyDirector = null;
      patrols[g.nextRunEnemyKind()]++;
      guards[g.waveEnemyKind(0)]++;
    }
    for (const counts of [patrols, guards]) {
      assert.ok(counts[favoured] > 1.5 * counts[other]);
      assert.equal(counts.filter(Boolean).length, stage === 20 ? 11 : 10);
    }
  }
});

test('Easy retains its opening grace, low pressure and later rat gates while gaining early variety', () => {
  const { game: g } = fresh('easy');
  assert.equal(g.openingRaidT(), 28);
  assert.equal(g.enemyUnlocked(4), false); g.runElapsed = 32; assert.equal(g.enemyUnlocked(4), true);
  g.runElapsed = 120; assert.equal(g.enemyUnlocked(11), true); assert.equal(g.enemyUnlocked(8), false);
  assert.ok(g.runPatrolLimit(1) < 4);
  for (let world = 1; world <= 20; world++) { const w = g.makeStageWeather(world); assert.notEqual(w.type, 'drought'); assert.notEqual(w.next, 'drought'); }
});

test('patrols come between waves, wait for a chase of lights, then leave the garden quiet after the last wave and the guardian', () => {
  const after = (wave, more = {}) => {
    const { game: g } = fresh(); g.initRunStage();
    g.runElapsed = 300; g.gardenWave = wave; g.gardenRaidT = 9999; g.rogueRun.worldElapsed = 111;
    Object.assign(g.rogueRun, more);
    for (let i = 0; i < 300; i++) { g.updateKrek(.1); g.updateRunDirector(.1); if (g.rogueRun.firefly) g.rogueRun.firefly.left = 9; }
    return { patrols: g.floatKrek.some(k => k.patrol), roaming: g.floatKrek.some(k => k.overstay) };
  };
  assert.deepEqual(after(2), { patrols: true, roaming: true });
  assert.deepEqual(after(2, { firefly: { world: 1, wave: 2, home: 0, step: 0, count: 3, x: 900, y: -900, left: 9, limit: 9 } }), { patrols: false, roaming: false });
  assert.deepEqual(after(3), { patrols: false, roaming: true });
  assert.deepEqual(after(3, { clearedWorld: 1 }), { patrols: false, roaming: false });
});

test('the way up counts a fifth on the enemies\' clock and three tenths at the end, this garden counts in full, and camping stays dangerous', () => {
  const { game: g } = fresh(), pace = (world, run, here) => { Object.assign(g.rogueRun, { world, worldElapsed: here }); g.runElapsed = run; return [g.runTimeThreat(), g.runRaidLimit(), g.runPatrolLimit(2)].map(n => +n.toFixed(9)); };
  const share = world => { pace(world, 1000, 0); return Math.round(g.pressureClock()); }; assert.deepEqual([2, 10, 14, 20].map(share), [201, 225, 249, 300]);
  assert.deepEqual(pace(20, 800, 0), pace(20, 240, 240)); assert.deepEqual(pace(20, 890, 90), pace(20, 330, 330));
  // Whatever else reads the pace: waves, patrols, elites, how long a hit staggers and which rats come.
  const rest = (run, here) => {
    const { game: g } = fresh(); Object.assign(g.rogueRun, { world: 10, worldElapsed: here, patrolIndex: 2 }); g.runElapsed = run; g.gardenPlots = [plot({ id: 1, x: g.P.x, growth: .5 })]; g.gardenWave = 1; g.gardenRaidT = 20;
    const k = Object.assign(g.makeKrek(1, false, 0), { hp: 99, maxHp: 99 }); g.floatKrek = [k]; g.damagePest(k, 1, k.x - 10); g.floatKrek = []; g.krekSpawnT = 0; g.updateKrek(.001);
    const rats = new Set(); for (let i = 0; i < 80; i++) rats.add(g.makeRat(1, false).ratVariant);
    return [g.raidPressure(), g.runRaidInterval(), g.runPatrolInterval(), g.raidBudget(2), k.hitStaggerCooldown, g.floatKrek[0].elite, [...rats].sort().join()];
  };
  assert.deepEqual(rest(800, 0), rest(180, 180));
  // High Tide and Night Relay keep no clock for a garden, so their enemies read the whole run.
  for (const mode of ['high-tide', 'night-relay']) { const { game: g } = fresh(); Object.assign(g.rogueRun, { mode, worldElapsed: 0 }); g.runElapsed = 300; assert.equal(g.pressureClock(), 300, mode); }
  assert.ok(pace(4, 690, 0)[0] < pace(3, 690, 90)[0], 'climbing on is a relief');
  assert.ok(pace(3, 1200, 600)[0] > 4 * pace(3, 600, 0)[0], 'staying is not');
});

test('ordinary pests toughen a little in every garden instead of doubling in one', () => {
  const { game: g } = fresh(), hp = world => { g.rogueRun.world = world; return g.makeKrek(1, false, 0).hp; };
  assert.equal(hp(1), 1); assert.equal(hp(20), 4);
  for (let world = 2; world <= 20; world++) assert.ok(hp(world) >= hp(world - 1) && hp(world) - hp(world - 1) < .21, `garden ${world}`);
});

test('nobody comes before there has been time to look around and sow', () => {
  const first = (world, sown) => {
    const { game: g } = fresh(); g.gardenPlots = []; g.runElapsed = world > 1 ? 600 : 0;
    if (world > 1) g.enterLevel(world, 'local', true); g.P.st = 'free'; let t = 0;
    for (; t < 40 && !g.floatKrek.length; t += .1) { if (t > sown && !g.gardenPlots.length) g.gardenPlots = [plot({ id: 1, x: g.P.x, growth: .05 })]; g.runElapsed += .1; g.rogueRun.worldElapsed = t; g.updateKrek(.1); }
    return t;
  };
  assert.ok(first(1, 1) > 6.9); assert.ok(first(6, 5) > 11.9); assert.ok(first(6, 99) < 18, 'but somebody comes for one who only waits');
});

test('a cleared wave leaves time to breathe before the next patrol', () => {
  const { game: g } = fresh(); g.gardenWave = 1; g.gardenRaidActive = true; g.gardenRaidGrace = 0; g.rogueRun.raidRemaining = 0; g.rogueRun.raidTotal = 7;
  g.runElapsed = g.rogueRun.worldElapsed = 40; g.updateGardenFun(.1); assert.equal(g.gardenRaidActive, false);
  let quiet = 0; while (quiet < 30 && !g.floatKrek.length) { g.runElapsed += .1; g.rogueRun.worldElapsed += .1; quiet += .1; g.updateKrek(.1); }
  assert.ok(quiet > 11.9 && quiet < 13, quiet + ' s of quiet');
});

test('a blast that catches a pest spares the plants beside it, an empty one does not', () => {
  const blast = (pests, kind = 0) => { const { game: g } = fresh(), p = g.gardenPlots[0]; g.floatKrek = pests.map(q => Object.assign(g.makeKrek(1, false, kind), { x: p.x + q, y: g.P.y - 14 })); g.explode(p.x, g.surfaceY(p.x) - 4, false, {}); return p.health; };
  const whole = blast([]) + .075; assert.ok(whole > .5); assert.equal(blast([8]), whole); assert.equal(blast([8], 8), whole, 'a rat counts too'); assert.ok(Math.abs(blast([90]) - whole + .075) < 1e-9);
});

test('a won garden gives a full stay before the next roaming guardian, even one that was already on its way', () => {
  for (const [difficulty, stay] of [['easy', 240], ['medium', 110], ['hard', 90], ['insane', 70]]) {
    const { game: g } = fresh(difficulty); g.initRunStage();
    g.gardenPlots = [plot({ id: 1, x: g.bossEvent.courtX, growth: 1 })]; g.gardenWave = 3;
    g.rogueRun.worldElapsed = stay; g.updateOverstay(.1); assert.ok(g.rogueRun.overstay.pending, difficulty);
    const k = g.makeStageBoss(1); g.floatKrek = [k]; g.bossEvent.status = 'active'; fell(g, k);
    assert.equal(g.rogueRun.clearedWorld, 1); assert.ok(!g.liveBoss());
    for (let t = 0; t < stay; t++) { g.rogueRun.worldElapsed++; g.updateOverstay(1); assert.ok(!g.liveBoss(), `${difficulty}: ${t} s after the victory`); }
    for (let t = 0; t < 8; t++) { g.rogueRun.worldElapsed++; g.updateOverstay(1); }
    assert.ok(g.liveBoss() && g.liveBoss().overstay, difficulty + ': camping stays dangerous');
  }
});

test('Last Seed starts with four roles, adds caster and shield in wave two and introduces every non-rat role by wave five', () => {
  const { game: g } = fresh('medium', 'last-seed'), seen = new Map();
  g.gardenPlots = []; g.gardenSeeds = 1; g.plantGardenSeed(g.P.x);
  for (let i = 0; i < 1800 && g.gardenWave <= 5; i++) {
    g.updateRunCompetition(.1); g.updateLastSeed(.1);
    for (const k of [...g.floatKrek]) { (seen.get(g.gardenWave) || seen.set(g.gardenWave, new Set()).get(g.gardenWave)).add(k.kind); g.damagePest(k, 100000, k.x - k.face * 10); }
  }
  assert.equal(seen.get(1).size, 4);
  assert.ok(seen.get(2).has(4)); assert.ok(seen.get(2).has(5));
  assert.ok(seen.get(3).has(6)); assert.ok(seen.get(4).has(9)); assert.ok(seen.get(4).has(10)); assert.ok(seen.get(5).has(11));
  assert.equal(new Set([...seen.values()].flatMap(s => [...s])).size, 10);
});

test('opening discoveries vary by seed, guarantee a puzzle and meeting, and add a different second meeting', () => {
  const { game: g } = fresh(), puzzles = new Set(), meets = new Set(), nights = new Set();
  g.updateWonders(.01);
  for (let seed = 1; seed <= 80; seed++) {
    g.rogueRun.seed = seed; g.wonders.seed = seed; g.secrets.seed = seed;
    g.rollWonders(); g.rollSecrets();
    assert.ok(g.wonders.pz); assert.ok(g.wonders.en); puzzles.add(g.wonders.pz); meets.add(g.wonders.en); nights.add(g.secrets.event);
    if (g.secrets.starAt) assert.ok(g.secrets.starAt >= 14 && g.secrets.starAt <= 38);
    const first = g.wonders.en; g.wonders.t = 30; g.wonders.end = 15; g.wonders.ens = 1; g.updateWonders(.1);
    assert.equal(g.wonders.meets, 2); assert.notEqual(g.wonders.en, first);
  }
  assert.ok(puzzles.size >= 5); assert.ok(puzzles.has('offering')); assert.ok(puzzles.has('lantern'));
  assert.equal(meets.size, 10); assert.ok(nights.has('fireflies')); assert.ok(nights.has('drizzle'));
});

test('offerings debit two seeds once, lamp pacts require a real lit lamp and spring discoveries give finite care and loot', () => {
  const { game: g } = fresh(), x = g.P.x, y = g.P.y;
  Object.assign(g.wonders, { world: 1, t: 1, pz: 'offering', pzx: x, pzy: y, pzd: 0 }); stand(g, x, y); g.gardenSeeds = 2;
  for (let i = 0; i < 26; i++) g.updatePuzzle(.1);
  assert.equal(g.gardenSeeds, 0); assert.equal(g.runLoot.filter(q => q.type === 'embers').length, 1);
  for (let i = 0; i < 30; i++) g.updatePuzzle(.1); assert.equal(g.runLoot.filter(q => q.type === 'embers').length, 1);
  g.rollWonders(); Object.assign(g.wonders, { pz: 'lantern', pzx: x, pzy: y, pzd: 0 });
  g.P.lampLit = 0; for (let i = 0; i < 30; i++) g.updatePuzzle(.1); assert.equal(g.wonders.pzd, 0);
  g.P.lampLit = 1; for (let i = 0; i < 26; i++) g.updatePuzzle(.1); assert.ok(g.wonders.pzd); assert.ok(g.runLoot.some(q => q.type === 'dew'));
  g.gardenPlots[0].moisture = .1; Object.assign(g.wonders, { en: 'spring', enx: x, eny: y, end: 0 });
  g.rollMeeting(); Object.assign(g.wonders, { en: 'spring', enx: x, eny: y, end: 0 });
  for (let i = 0; i < 21; i++) g.updateMeeting(.1);
  assert.equal(g.gardenPlots[0].moisture, 1); const loot = g.runLoot.length;
  for (let i = 0; i < 30; i++) g.updateMeeting(.1); assert.equal(g.runLoot.length, loot);
});

test('the statue takes a blast beside it, not one on a gallery above, and Mycel pays for no Bloom that cannot reach', () => {
  const by = (en, up) => { const { game: g } = fresh(); g.runActive = true; g.updateWonders(0); Object.assign(g.wonders, { t: 1, en, enx: g.P.x, eny: g.P.y, enq: 'bomb', ens: 0, end: 0, pz: '' }); return [g, g.P.x + 4, g.P.y - up]; };
  const answers = (en, up) => { const [g, x, y] = by(en, up); g.wonderBlast(x, y); return !!g.wonders.end; };
  const point = (en, up) => { const [g, x, y] = by(en, up); return g.mycelObjectivePoints({ x, y }, 48).some(p => p.x === g.wonders.enx); };
  for (const en of ['statue', 'beetle']) for (const up of [4, 30, 44, 46]) { assert.equal(answers(en, up), up < 45, `${en}, ${up} px up`); assert.equal(point(en, up), up < 45, `${en} for a Bloom, ${up} px up`); }
});

test('the sleeping beetle wakes for a blast beside it, not for one on a gallery above', () => {
  const awake = up => { const { game: g } = fresh(); g.runActive = true; g.updateWonders(0); Object.assign(g.wonders, { t: 1, en: 'beetle', enx: g.P.x, eny: g.P.y, ens: 0, end: 0 }); g.wonderBlast(g.P.x + 20, g.P.y - up); return g.wonders.ens === 2; };
  assert.equal(awake(4), true); assert.equal(awake(30), true); assert.equal(awake(60), false);
});

test('cache keepers have exact ingress warnings, require actual kills and cannot pay out on escape or timeout', () => {
  const { game: g } = fresh(); g.rollWonders();
  Object.assign(g.wonders, { en: 'keeper', enx: g.P.x, eny: g.P.y, t: 1, end: 0, ens: 1, ent: 1, keeperRemaining: 2, keeperTell: 0, keeperKills: 0 });
  g.updateMeeting(.1); assert.equal(g.floatKrek.length, 0); assert.equal(g.wonders.keeperTell, 1.35);
  const point = [g.wonders.keeperX, g.wonders.keeperY];
  for (let i = 0; i < 13; i++) g.updateMeeting(.1); assert.equal(g.floatKrek.length, 0);
  g.updateMeeting(.1); assert.deepEqual([g.floatKrek[0].x, g.floatKrek[0].y], point);
  g.damagePest(g.floatKrek[0], 100000, g.floatKrek[0].x - g.floatKrek[0].face * 10);
  for (let i = 0; i < 16; i++) g.updateMeeting(.1);
  assert.equal(g.floatKrek.length, 1); g.floatKrek = []; g.updateMeeting(.1); assert.equal(g.wonders.end, 0);
  g.wonders.t = 48; g.updateMeeting(.1); assert.ok(g.wonders.end); assert.equal(g.runLoot.length, 1, 'only the ordinary entry feather exists');
  const h = fresh(), q = h.game; q.rollWonders();
  Object.assign(q.wonders, { en: 'keeper', enx: q.P.x, eny: q.P.y, t: 1, end: 0, ens: 1, ent: 1, keeperRemaining: 2, keeperTell: 0, keeperKills: 0 });
  for (let i = 0; i < 40; i++) { q.updateMeeting(.1); for (const k of [...q.floatKrek]) q.damagePest(k, 100000, k.x - k.face * 10); }
  assert.equal(q.wonders.keeperKills, 2); assert.ok(q.wonders.end); assert.equal(q.runLoot.length, 2);
});

test('seeded garden events start early, differ on the second round, pay once and preserve plant bounds', () => {
  const { game: g } = fresh(); g.stageWeather = g.makeStageWeather(1);
  assert.ok(g.stageWeather.at >= 18 && g.stageWeather.at <= 27); assert.notEqual(g.stageWeather.type, g.stageWeather.next);
  g.stageWeather = { type: 'dewfall', next: 'drizzle', at: 20, life: 0, started: false, round: 0 };
  g.rogueRun.worldElapsed = 20; g.updateStageWeather(.1); const loot = g.runLoot.length;
  for (let i = 0; i < 160; i++) g.updateStageWeather(.1); assert.equal(g.runLoot.length, loot); assert.equal(g.stageWeather.type, 'drizzle');
  g.rogueRun.worldElapsed = g.stageWeather.at; g.updateStageWeather(1); assert.ok(g.gardenPlots[0].moisture > .8); assert.ok(g.gardenPlots[0].moisture <= 1);
  g.stageWeather = { type: 'forage', at: 1, started: false, round: 1, life: 0 }; g.updateStageWeather(.1);
  const caches = g.seedPickups.filter(q => /^forage:/.test(q.id)); assert.ok(caches.length > 0); assert.ok(caches.every(q => q.hidden && q.amount === 2));
  g.stageWeather.started = false; g.updateStageWeather(.1); assert.equal(g.seedPickups.filter(q => /^forage:/.test(q.id)).length, caches.length);
});

test('late join and authority handoff retain a pending raid partner, event clocks, keeper warning and one-time discoveries', () => {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const room = { id: 'variety', host: ids[0], mode: 'garden', members: ids.map((id, i) => ({ id, slot: i + 1, ready: true })) };
  const games = ids.map((id, i) => { const h = fresh(); h.game.beginCoop({ room, user: { id }, host: i === 0, action() { return true; }, tick() {} }); return h.game; });
  const [g, q] = games; g.runElapsed = 52; g.rogueRun.worldElapsed = 43;
  for (let i = 0; i < 7; i++) g.nextRunEnemyKind();
  g.gardenPlots = [plot({ id: 1, x: g.P.x, growth: .6 })];
  g.gardenWave = 1; g.gardenRaidT = 0; g.updateGardenFun(.01); g.updateGardenFun(.9);
  assert.equal(g.floatKrek.length, 1);
  g.rollWonders(); Object.assign(g.wonders, { en: 'keeper', ens: 1, keeperTell: .75, keeperKills: 1, meets: 1 });
  g.stageWeather = { type: 'dewfall', next: 'forage', at: 20, life: 4, started: true, round: 0 };
  q.coopState(JSON.parse(JSON.stringify(g.coopCapture())));
  assert.equal(q.rogueRun.worldElapsed, 43); assert.equal(q.wonders.keeperTell, .75); assert.equal(q.wonders.keeperKills, 1);
  assert.equal(JSON.stringify(q.rogueRun.enemyDirector), JSON.stringify(g.rogueRun.enemyDirector));
  q.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  for (const game of games) {
    game.updateGardenFun(.3);
    assert.equal(game.floatKrek.length, 1);
    game.updateGardenFun(.3);
    assert.equal(game.floatKrek.length, 2);
  }
  assert.equal(q.floatKrek[1].kind, g.floatKrek[1].kind);
  assert.equal(q.rogueRun.raidRemaining, g.rogueRun.raidRemaining);
  assert.equal(q.nextRunEnemyKind(), g.nextRunEnemyKind()); const loot = q.runLoot.length;
  q.updateStageWeather(.1); assert.equal(q.runLoot.length, loot); assert.equal(q.stageWeather.life, 3.9);
});
