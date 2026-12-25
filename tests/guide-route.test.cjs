const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { follow, DT } = require('./guide-walker.cjs');

function garden(world, seed) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: seed }), g = h.game;
  g.resetRogueRun('guide', { classId: 'bulwark', difficulty: 'easy' });
  g.rogueRun.seed = seed; g.runActive = true; g.menuPaused = false; g.activeStageLayout = null;
  if (world > 1) g.enterLevel(world, 'local'); else g.initRunStage();
  for (let i = 0; i < 480 && !g.P.grounded; i++) g.updatePlayer(DT, { axis: 0, top: 48 });
  return g;
}
function phone(g) { g.IW = 130; g.IH = 173; g.camX = Math.round(g.P.x) - 65; g.camY = Math.round(g.P.y) - 110; }

test('a gardener who follows nothing but the guide reaches every shrine of the twenty gardens and comes home again', () => {
  const lost = [];
  for (let world = 1; world <= 20; world++) {
    const g = garden(world, 1), home = { id: world + ':home', x: g.P.x, y: g.P.y };
    for (const site of [...g.stageLayout().guardianSites, home]) {
      const t = follow(g, site); // from the entrance to the first shrine, on to the next ones, and back
      if (typeof t !== 'number') lost.push(`${site.id}: ${t}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('late in a run, where every jump of a phone is high, the arrow still leads up to the shrines of the seeded gardens', () => {
  const lost = [];
  for (const [world, seed] of [[14, 3], [14, 11], [14, 17], [14, 18], [16, 8], [16, 14], [16, 19], [16, 23]]) {
    const g = garden(world, seed); g.rogueRun.perks.spring = 3; g.rogueRun.traits = { feathers: 12, dew: 0, embers: 0 };
    const t = follow(g, g.stageLayout().guardianSites[1]);
    if (typeof t !== 'number') lost.push(`garden ${world}/${seed}: ${t}`);
  }
  assert.deepEqual(lost, []);
});

function stand(g, x, y) {
  Object.assign(g.P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: null, ladderRegrab: 0 });
  g.tSec += 1; g.growGuideMap(); phone(g);
}

test('from every gift, altar, shrine and cache the arrow leads the slowest gardener, running, to soil before the last plant\'s countdown ends', () => {
  const late = [];
  for (let world = 1; world <= 20; world++) {
    const g = garden(world, 1), L = g.stageLayout(), P = g.P, soil = () => { const q = g.levelGuideObjective(); return q.id === 'soil' ? q.target : null; };
    const spots = [...L.rewards, ...g.runEncounters, ...L.guardianSites, ...(L.place ? L.place.caches : [])];
    Object.assign(g, { gardenPlots: [], gardenSeeds: 1, floatKrek: [] }); Object.assign(g.rogueRun, { fell: world, worldElapsed: 3 });
    for (const [i, q] of spots.entries()) {
      const y = g.playerSupportY(q.x, Number.isFinite(q.y) ? q.y : g.surfaceY(q.x)); stand(g, q.x, y); while (g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
      const t = follow(g, soil, 88), name = `garden ${world}, spot ${i} at ${Math.round(q.x - L.origin)}, ${Math.round(y - g.surfaceY(L.origin))}`;
      if (typeof t !== 'number') late.push(`${name}: ${t}`); else if (t + 1.5 > g.CHANCE) late.push(`${name}: ${t.toFixed(1)} s`);
      g.updatePlayer(DT, { axis: 0, top: 48 }); g.crouchGardenAction(); if (g.gardenPlots.length !== 1) late.push(`${name}: no Tend plants at ${Math.round(P.x - L.origin)}`);
      Object.assign(g, { gardenPlots: [], gardenSeeds: 1, task: null }); P.st = 'free';
    }
  }
  assert.deepEqual(late, []);
});

test('a Tend held on the way down a ladder sows at its foot while the countdown runs, and spends no seed otherwise', () => {
  let feet = 0;
  for (const world of [1, 3, 5, 9]) {
    const g = garden(world, 1), P = g.P;
    for (const q of g.stageLayout().ladders.filter(q => q.bottom - q.top > 40 && Math.abs(q.bottom - g.surfaceY(q.x)) <= 4 && !g.waterAt(q.x))) for (const fell of [world, 0]) {
      Object.assign(g, { gardenPlots: [], gardenSeeds: 1, floatKrek: [], heldDown: true }); Object.assign(g.rogueRun, { fell, worldElapsed: 3 });
      stand(g, q.x, q.bottom - 30); Object.assign(P, { st: 'ladder', ladderId: q.id, grounded: false });
      for (let t = 0; t < 1.2; t += DT) { g.updatePlayer(DT, { axis: 0, top: 48 }); g.updateHands(DT, { axis: 0, top: 48 }); }
      assert.equal(P.grounded, true); assert.equal(g.gardenPlots.length, fell ? 1 : 0, `garden ${world}, ladder ${q.id}`); feet++; g.heldDown = false;
    }
  }
  assert.ok(feet >= 6, String(feet));
});

// A garden in the countdown whose floors are all known.
function waiting(world, seed) {
  const g = garden(world, seed); g.growGuideMap(); while (g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
  Object.assign(g, { gardenPlots: [], gardenSeeds: 1, floatKrek: [], gardenWave: 1 }); Object.assign(g.rogueRun, { fell: world, worldElapsed: 3 }); return g;
}
const at = (g, q) => `garden ${g.rogueRun.world}/${g.rogueRun.seed} at ${Math.round(q.x - g.stageLayout().origin)}, ${Math.round(q.y - g.surfaceY(g.stageLayout().origin))}`;

test('late in a run the pool of garden 18 lets nobody jump round in circles: its bank is walked up', () => {
  // The bank is 9 px high, and a full jump of 71 px ends on the ledge over it, whose only way down leads back into the pool.
  for (const classId of ['bulwark', 'mech', 'herbalist', 'runner', 'polge']) for (const x of [104, 130]) {
    const g = waiting(18, 1), P = g.P, o = g.stageLayout().origin, y = x > 114 ? -67 : g.surfaceY(o + x); g.rogueRun.classId = classId;
    g.rogueRun.perks.spring = 5; g.rogueRun.traits = { feathers: 16, dew: 0, embers: 0 }; stand(g, o + x, y);
    const t = follow(g, () => { const q = g.levelGuideObjective(); return q.id === 'soil' ? q.target : null; }, 88);
    assert.ok(t < 8, `${classId} from ${x}: ${typeof t === 'number' ? t.toFixed(1) + ' s' : t}, stands at ${Math.round(P.x - o)}, ${Math.round(P.y)}`);
  }
});

test('on every floor PLANT AGAIN stands exactly where a Tend sows, and the arrow elsewhere leads to soil and never stands at the gardener\'s own feet', () => {
  const wrong = []; let places = 0;
  for (const [world, seed] of [...Array(20).keys()].map(i => [i + 1, 1]).concat([[2, 12345], [6, 3], [11, 3], [16, 3], [20, 2]])) {
    const g = waiting(world, seed), P = g.P;
    for (const q of g.guideMap.floors.flatMap(f => f.path.filter((_, i) => i % 5 === 0))) {
      if (g.playerWetAt(q.x, q.y)) continue;
      stand(g, q.x, q.y); P.platform = q.on || null; places++; const say = g.levelGuideObjective(), way = say.target && g.guideWay(say.target.x, say.target.y);
      g.crouchGardenAction(); const sown = g.gardenPlots.length; Object.assign(g, { gardenPlots: [], gardenSeeds: 1, task: null }); P.st = 'free';
      if (say.id !== (sown ? 'plant' : 'soil')) wrong.push(`${at(g, q)}: ${say.text}, but a Tend sows ${sown}`);
      else if (!sown && !way) wrong.push(`${at(g, q)}: no way to soil`);
      else if (!sown && !(way.first && way.first.ladder) && Math.hypot((way.first || say.target).x - q.x, (way.first || say.target).y - q.y) < 3) wrong.push(`${at(g, q)}: the arrow stands at their feet`);
    }
  }
  assert.deepEqual(wrong, []); assert.ok(places > 9000, String(places));
});

test('from both ends and the middle of every floor the arrow brings the slowest gardener to soil in time', () => {
  const late = []; let starts = 0;
  for (const [world, seed] of [[2, 1], [5, 1], [10, 1], [16, 3], [17, 1]]) {
    const g = waiting(world, seed), P = g.P, soil = () => { const q = g.levelGuideObjective(); return q.id === 'soil' ? q.target : null; };
    for (const q of g.guideMap.floors.flatMap(f => [f.path[0], f.path[f.path.length >> 1], f.path.at(-1)])) {
      stand(g, q.x, q.y); P.platform = q.on || null; const t = follow(g, soil, 88); starts++;
      if (typeof t !== 'number' || t + 1.5 > g.CHANCE) late.push(`${at(g, q)}: ${t}`);
    }
  }
  assert.deepEqual(late, []); assert.ok(starts > 300, String(starts));
});

test('the map knows no step that leads nowhere, and also the way out from under a ledge', () => {
  for (const world of [2, 10, 12]) for (const f of waiting(world, 1).guideMap.floors) for (const w of f.ways) assert.ok(Math.hypot(w.x - w.fx, w.y - w.fy) >= 3, `garden ${world}: ${JSON.stringify(w)}`);
  const g = waiting(1, 12345), L = g.stageLayout(), cellar = L.platforms.find(p => p.id === '1:d5'); // The hidden seed ledge below garden 1.
  stand(g, cellar.x + cellar.w / 2, cellar.y); g.guideMap.done = 0; while (g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
  const say = g.levelGuideObjective(); assert.equal(say.id, 'soil'); assert.ok(g.guideWay(say.target.x, say.target.y), 'out over the edge'); assert.equal(typeof follow(g, () => { const q = g.levelGuideObjective(); return q.id === 'soil' ? q.target : null; }), 'number');
});

test('the arrow takes the short way, also onto a long floor that can be entered in several places', () => {
  for (const [world, x, y, to, limit] of [[13, -573, -408, 56, 22], [14, 583, -339, 340, 10], [14, 583, -339, -180, 25], [15, 690, -406, 787, 16]]) {
    const g = garden(world, 1), o = g.levelOriginX(world); stand(g, o + x, y); while (g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
    const t = follow(g, { x: o + to, y: g.surfaceY(o + to) });
    assert.ok(t < limit, `garden ${world}, from ${x}, ${y} to ${to}: ${typeof t === 'number' ? t.toFixed(1) : t} of ${limit} s`);
  }
});

test('ledges that only a high jump reaches do not stop the arrow, on them or back on the ground', () => {
  let ledges = 0;
  for (let world = 1; world <= 20; world++) {
    const g = garden(world, 1), L = g.stageLayout(), home = { x: g.P.x, y: g.P.y }, grow = () => { do g.growGuideMap(); while (g.guideMap.done < g.guideMap.floors.length); };
    Object.assign(g, { gardenPlots: [], gardenSeeds: 1, floatKrek: [] }); Object.assign(g.rogueRun, { fell: world, worldElapsed: 3 }); stand(g, home.x, home.y); grow();
    for (const p of L.platforms) {
      if (p.solid || p.w < 14 || g.guideFloor(p.x + p.w / 2, p.y) >= 0) continue; ledges++;
      for (const at of [{ x: p.x + p.w / 2, y: p.y }, home]) { stand(g, at.x, at.y); grow(); assert.match(g.levelGuideObjective().text, /^(PLANT AGAIN|FIND SOIL) /, `garden ${world}, ledge ${p.id}`); }
    }
  }
  assert.ok(ledges > 5, `${ledges} such ledges`);
});

test('the arrow turns in the very frame the gardener lands on another floor', () => {
  const g = waiting(3, 1), P = g.P, L = g.stageLayout(), site = L.guardianSites[0], high = g.guideMap.floors.map(f => f.path[f.path.length >> 1]).filter(q => q.on && q.y < P.y - 60);
  stand(g, P.x, P.y); g.guideWay(site.x, site.y); let turns = 0;
  for (const q of high) { Object.assign(P, { x: q.x, y: q.y, platform: q.on }); g.growGuideMap(); const now = g.guideWay(site.x, site.y); g.tSec += 1; assert.deepEqual(now, g.guideWay(site.x, site.y), at(g, q)); turns++; }
  assert.ok(turns > 5, String(turns));
});

test('the arrow leads to the ladder, not into the wall between the gardener and the shrine', () => {
  const g = garden(3, 1), site = g.stageLayout().guardianSites.find(s => s.id.includes('east-pier-watch'));
  g.growGuideMap(); stand(g, site.courtX, site.courtY);
  assert.ok(site.x < g.P.x, 'the shrine lies up to the left');
  const step = g.guideWay(site.x, site.y).first;
  assert.ok(step.ladder && step.fx > g.P.x + 60, 'the only way up is a ladder to the right');
  assert.equal(g.guideArrow({ id: 'summon', target: site }, 26).dir, 'right');
  stand(g, step.fx, step.fy);
  const near = g.guideArrow({ id: 'summon', target: site }, 26);
  assert.equal(near.dir, 'up'); assert.ok(Math.abs(near.x + 2 - (step.fx - g.camX)) <= 1, 'it stands on the ladder');
  assert.ok(near.y <= step.fy - g.camY - 24, 'above the gardener, who would hide it');
});

test('on a ladder with a landing halfway the arrow turns where the way gets off', () => {
  let stops = 0;
  for (const world of [2, 17, 18]) {
    const g = garden(world, 1), L = g.stageLayout();
    while (!g.guideMap.floors.length || g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
    for (const q of L.ladders) for (const p of L.platforms.filter(p => !p.solid && p.y > q.top + 30 && p.y < q.bottom - 30 && q.x > p.x + 2 && q.x < p.x + p.w - 2)) for (const from of [q.top, q.bottom]) {
      stand(g, q.x, from);
      const step = (g.guideWay(q.x, p.y) || {}).first, on = Math.sign(p.y - from);
      if (!step || !step.ladder || step.fx !== q.x || step.y !== p.y) continue;
      const climb = y => { Object.assign(g.P, { x: q.x, y, st: 'ladder', grounded: false, platform: null }); g.tSec += 1; g.growGuideMap(); phone(g); };
      climb(p.y - on * 20);
      assert.equal(g.guideArrow({ id: 'summon', target: { x: q.x, y: p.y } }, 26).dir, on < 0 ? 'up' : 'down', `garden ${world}: on the way to the landing at ${p.y}`);
      climb(p.y); climb(p.y + on * 20); stops++;
      const next = g.guideWay(q.x, p.y).first;
      assert.ok(!next || next.ladder && Math.sign(next.y - next.fy) === -on, `garden ${world}: past the landing at ${p.y} the arrow still says ${on < 0 ? 'up' : 'down'}`);
    }
  }
  assert.ok(stops > 4, String(stops));
});

test('the arrow knows the wall beside a ladder that one can step off onto', () => {
  // Garden 5: from the pit right of the third court its wall is too high to jump, and the way round over the gallery is ten times as long.
  const g = garden(5, 1), L = g.stageLayout(), o = L.origin, q = L.ladders.find(l => Math.abs(l.x - o - 778) < 2), court = { x: L.guardianSites[2].courtX, y: g.surfaceY(L.guardianSites[2].courtX) };
  for (const [x, y] of [[q.x + 40, q.bottom], [q.x + 30, q.top]]) {
    const P = g.P; stand(g, x, y); do g.growGuideMap(); while (g.guideMap.done < g.guideMap.floors.length);
    const way = g.guideWay(court.x, court.y); assert.ok(way.cost < Math.abs(x - court.x) + 1.7 * Math.abs(y - court.y) + 60, `${Math.round(way.cost)} from ${Math.round(y)}`);
    const seen = [], walked = follow(g, () => { if (P.st === 'ladder') { phone(g); const a = g.guideArrow({ id: 'summon', target: court }, 26); seen.push([Math.round(P.y - court.y), a.dir]); } return Math.abs(P.x - court.x) > 8 || P.y > court.y + 4 ? court : null; }, 48);
    assert.ok(walked < 9, `from ${Math.round(y)}: ${walked}`);
    assert.equal(seen[4][1], y > court.y ? 'up' : 'down'); assert.equal(seen.at(-1)[1], 'left', JSON.stringify(seen.slice(-3)));
  }
});

test('one arrow: on a landing within view, at an edge towards a step beyond it, none over a target in plain sight', () => {
  const g = garden(1, 2); g.growGuideMap(); phone(g);
  const ledge = g.stageLayout().platforms.find(p => !p.solid && Math.abs(p.x + p.w / 2 - g.P.x) < 50 && g.P.y - p.y > 20 && g.P.y - p.y < 70);
  const target = { x: ledge.x + ledge.w / 2, y: ledge.y };
  assert.ok(g.guideWay(target.x, target.y).first, 'this ledge takes at least one hop');
  assert.equal(g.guideArrow({ id: 'firefly', target: { x: target.x, y: target.y - 14 } }, 26), null, 'a light in view needs no arrow');
  assert.equal(g.guideArrow({ id: 'plant', target: { x: g.P.x + 20, y: g.P.y } }, 26), null, 'nor does a spot on the same floor');
  assert.equal(g.guideArrow({ id: 'plant' }, 26), null);
  assert.equal(g.guideArrow({ id: 'summon', target: { x: g.P.x + 9000, y: g.P.y } }, 26).dir, 'right', 'where no way is known it still names the direction');
  let hops = 0;
  for (const way of g.guideMap.floors.flatMap(f => f.ways).filter(q => !q.ladder && Math.abs(q.y - q.fy) < 40)) {
    stand(g, way.fx, way.fy);
    const step = g.guideWay(way.x, way.y).first;
    if (!step || step.ladder || Math.abs(step.x - g.P.x) > 50) continue;
    const arrow = g.guideArrow({ id: 'plant', target: way }, 26); hops++;
    assert.deepEqual([arrow.x + 2, arrow.y + 14, arrow.dir], [Math.round(step.x - g.camX), Math.round(step.y - g.camY), 'down'], 'the landing is marked');
  }
  assert.ok(hops > 50);
});

test('a plant beyond the screen gets an arrow, below the label and the garden event', () => {
  const g = garden(6, 1); g.growGuideMap(); phone(g);
  const p = plot({ x: g.P.x - 150, growth: .5 }); g.gardenPlots = [p];
  const q = g.levelGuideObjective(), arrow = g.guideArrow(q, 26);
  assert.equal(q.target, p); assert.ok(Number.isInteger(arrow.x) && Number.isInteger(arrow.y)); assert.equal(arrow.dir, 'left');
  const up = g.guideArrow({ id: 'raid', target: { x: g.P.x, y: g.P.y - 400 } }, 26);
  assert.equal(up.dir, 'up'); assert.ok(up.y >= 26 + 14, 'clear of the label and its timer');
  g.worldBanner = 4; g.rogueRun.secret = 'fireflies';
  assert.ok(g.guideArrow({ id: 'raid', target: { x: g.P.x, y: g.P.y - 400 } }, 26).y >= up.y);
});

test('the first instruction of a run names a seed that can be seen and walked to', () => {
  const seedId = g => { g.growGuideMap(); return g.levelGuideObjective().target; };
  for (const seed of [1, 2, 3, 11]) {
    const g = garden(1, seed); g.gardenSeeds = 0; g.updateSeedPickups(1);
    assert.ok(g.seedPickups.some(q => q.hidden), 'the garden also hides seeds');
    const target = seedId(g);
    assert.ok(!target.hidden, 'a hidden cache stays a secret'); assert.ok(Math.abs(target.x - g.P.x) < 60 && Math.abs(target.y - g.P.y) < 20, JSON.stringify(target));
  }
  const g = garden(6, 3), P = g.P, ledge = g.stageLayout().platforms.find(p => !p.solid && Math.abs(p.x + p.w / 2 - P.x) < 120 && P.y - p.y > 60), x = ledge.x + ledge.w / 2;
  g.gardenSeeds = 0;
  g.seedPickups = [{ id: 'above', x, y: ledge.y - 5, amount: 1 }, { id: 'floor', x: P.x - Math.sign(x - P.x) * (Math.abs(x - P.x) + 10), y: P.y - 5, amount: 1 }];
  assert.equal(seedId(g).id, 'floor', 'a seed on the floor comes before one just as near but a climb away');
});

test('ground seeds are only laid where a gardener can go', () => {
  for (const world of [5, 7, 12]) {
    const g = garden(world, 1), b = g.stageLayout().bounds;
    for (let i = Math.floor((b.x0 - 600) / 126); i <= (b.x1 + 600) / 126; i++) {
      const q = g.seedBucketSpawn(i);
      if (q) assert.ok(q.x > b.x0 && q.x < b.x1, `garden ${world}: seed at ${q.x - b.x0} of ${b.x1 - b.x0}`);
    }
  }
});
