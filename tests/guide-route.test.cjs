const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const DT = 1 / 60;

function garden(world, seed) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: seed }), g = h.game;
  g.resetRogueRun('guide', { classId: 'bulwark', difficulty: 'easy' });
  g.rogueRun.seed = seed; g.runActive = true; g.menuPaused = false; g.activeStageLayout = null;
  if (world > 1) g.enterLevel(world, 'local'); else g.initRunStage();
  for (let i = 0; i < 480 && !g.P.grounded; i++) g.updatePlayer(DT, { axis: 0, top: 48 });
  return g;
}
function phone(g) { g.IW = 130; g.IH = 173; g.camX = Math.round(g.P.x) - 65; g.camY = Math.round(g.P.y) - 110; }

// The slowest gardener walks to the foot of each step the guide names, then hops, climbs or drops, and knows nothing else.
// A function names the spot anew in every frame and none once they are there.
function follow(g, target, top = 48) {
  const P = g.P; let step = null, spot = target;
  const toward = x => Math.abs(x - P.x) < 1.5 ? 0 : Math.sign(x - P.x);
  for (let t = 0; t < 90; t += DT) {
    g.tSec += DT; g.growGuideMap();
    if (typeof target === 'function') { if (P.grounded && !target()) return t; spot = target() || spot; }
    else if (P.grounded && Math.abs(P.x - spot.x) <= 10 && Math.abs(P.y - spot.y) <= 6) return t;
    let axis = 0, climb = 0;
    if (P.st === 'ladder') { climb = step && step.y < step.fy ? -1 : 1; if (step && step.y < step.fy ? P.y < step.y - 1 : P.y > step.y - 5) axis = climb = 1; }
    else if (!P.grounded) axis = step ? toward(step.x) : 0;
    else {
      const way = g.guideWay(spot.x, spot.y);
      if (!way) return 'no known way';
      step = way.first;
      if (!step) axis = toward(spot.x);
      else if (Math.abs(P.x - step.fx) >= 2) axis = toward(step.fx);
      else if (step.ladder) climb = step.y < step.fy ? -1 : 1;
      else {
        const fall = step.y - step.fy;
        axis = Math.sign(step.x - P.x);
        if (fall <= 6 || Math.abs(step.x - step.fx) > 40 * Math.sqrt(2 * fall / 430) + 2) { g.heldUp = true; g.doJump(false); }
      }
    }
    g.heldL = axis < 0; g.heldR = axis > 0; g.heldDown = climb > 0;
    if (climb) g.heldUp = climb < 0; else if (P.vy > 0 || P.grounded && !step) g.heldUp = false;
    // Whoever runs slows down in front of the edge they step or jump off.
    g.updatePlayer(DT, { axis, top: P.grounded && Math.abs(P.x - (step ? step.fx : spot.x)) > 12 ? top : 48 });
  }
  return 'out of time';
}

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
