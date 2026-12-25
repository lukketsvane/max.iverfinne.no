const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

function setup() {
  const h = loadGame(), g = h.game;
  g.resetRogueRun('test'); g.runActive = true;
  g.bossEvent = { stage: 1, siteId: 'site-a', status: 'ready', x: 120, y: -30,
    courtX: 100, courtY: 0, courtLeft: 40, courtRight: 170 };
  return h;
}

test('waves keep the shrine hidden, then the guide follows the actual court, summon and fight states', () => {
  const { game: g } = setup();
  g.gardenSeeds = 0; g.seedPickups = [];
  assert.equal(g.levelGuideObjective().id, 'seed');
  g.gardenSeeds = 2; assert.equal(g.levelGuideObjective().id, 'plant'); assert.equal(g.levelGuideObjective().target, undefined);
  g.gardenPlots = [plot({ x: 0, growth: .5, moisture: .8 })];
  g.gardenRaidT = 12;
  let q;
  for (const wave of [0, 1, 2]) {
    g.gardenWave = wave; q = g.levelGuideObjective();
    assert.equal(q.id, 'prepare'); assert.equal(q.target.x, 0, 'hidden destination remains hidden while waves remain');
  }
  g.gardenWave = 3;
  q = g.levelGuideObjective(); assert.equal(q.id, 'plant'); assert.equal(q.target.x, 100, 'an entry plant cannot substitute for the court');
  g.gardenPlots = [];
  assert.equal(g.levelGuideObjective().target.x, 100, 'losing the entry plant still leads to the court');
  g.gardenSeeds = 0; assert.equal(g.levelGuideObjective().id, 'seed');
  g.gardenPlots = [plot({ x: 100, growth: .2 })];
  q = g.levelGuideObjective(); assert.equal(q.id, 'summon'); assert.equal(q.target.x, 120);
  g.runEncounters = [{ active: true, done: false, x: 150, y: -20 }];
  q = g.levelGuideObjective(); assert.equal(q.id, 'trial'); assert.equal(q.target.x, 150, 'an unfinished trial can be found again'); assert.equal(q.target.y, -20);
  g.bossEvent.status = 'active';
  q = g.levelGuideObjective(); assert.equal(q.id, 'fight', 'a late joiner sees the ongoing shared boss fight'); assert.equal(q.target.x, 100);
});

test('the last raid, its gifts and its lights come before the shrine', () => {
  const { game: g } = setup();
  g.gardenWave = 3; g.gardenSeeds = 1; g.gardenPlots = [plot({ x: 0, growth: .5 })];
  g.gardenRaidActive = true; assert.equal(g.levelGuideObjective().id, 'raid');
  g.gardenRaidActive = false; g.rogueRun.firefly = { step: 0, count: 3, left: 5, limit: 5, x: 30, y: -40, nx: 60, ny: -60 };
  assert.equal(g.levelGuideObjective().id, 'firefly');
  g.rogueRun.firefly = null; g.tSec = 0;
  g.runLoot = [{ id: 1, type: 'dew', x: 20, y: -38, choiceGroup: '1:3', choiceWorld: 1, choiceWave: 3, choiceArmed: true }];
  assert.equal(g.levelGuideObjective().id, 'choice');
  g.tSec = 4; assert.equal(g.levelGuideObjective().id, 'plant', 'an open gift shares the label with the way on');
});

test('the guide only promises a Tend that works where the gardener stands', () => {
  const { game: g } = setup(), P = g.P, text = () => g.levelGuideObjective().text;
  const L = g.stageLayout(), ledge = L.platforms.find(p => !p.solid && !g.waterAt(p.x + p.w / 2) && g.surfaceY(p.x + p.w / 2) - p.y > 20), x = Math.round(ledge.x + ledge.w / 2);
  g.gardenSeeds = 1; g.gardenWave = 0; g.gardenRaidT = 12;
  Object.assign(P, { x, y: g.surfaceY(x), grounded: true, wet: false });
  assert.equal(text(), 'SPACE TO PLANT');
  Object.assign(P, { y: ledge.y }); assert.equal(text(), 'FIND SOIL TO PLANT'); assert.equal(g.levelGuideObjective().target.y, g.surfaceY(g.levelGuideObjective().target.x), 'the arrow leads down to soil');
  assert.equal(g.crouchGardenAction(), false, 'a seed cannot be sown on a ledge');
  g.gardenPlots = [plot({ x, growth: .5, moisture: .2 })];
  assert.equal(text(), 'WATER YOUR PLANT'); assert.equal(g.crouchGardenAction(), false);
  P.y = g.surfaceY(x); assert.equal(text(), 'SPACE TO WATER');
  P.y -= 12; P.grounded = false; assert.equal(text(), 'SPACE TO WATER', 'a hop does not make the label flicker');
});

test('beside a rock or a drop the seed goes in at the feet instead of nowhere', () => {
  const h = loadGame({ __pictures: true, __scenes: true }), g = h.game, P = g.P; g.resetRogueRun('test'); g.runActive = true;
  const rock = x => h.window.MaxStageLayout.inRock(g.stageLayout(), x, g.surfaceY(x) - 3), spots = [];
  const blocks = { rock: q => rock(q + 6), drop: q => !rock(q + 6) && Math.abs(g.surfaceY(q + 6) - g.surfaceY(q)) > 12 };
  for (let world = 1; world <= 20; world++) {
    if (world > 1) g.enterLevel(world, 'test'); g.stageLayout();
    for (const [name, blocked] of Object.entries(blocks)) {
      const from = g.levelOriginX(world), x = Array.from({ length: 700 }, (_, i) => from + i).find(q => blocked(q) && !rock(q) && !rock(q - 6) && !g.waterAt(q) && !g.waterAt(q - 6));
      if (x === undefined) continue; spots.push(name);
      Object.assign(P, { x, y: g.surfaceY(x), face: 1, vx: 0, vy: 0, st: 'free', platform: null, grounded: true, wet: false });
      Object.assign(g, { gardenSeeds: 1, gardenPlots: [], bossEvent: null, runEncounters: [], runLoot: [], task: null }); g.rogueRun.choice = null;
      assert.match(g.levelGuideObjective().text, /^SPACE TO PLANT$/); g.crouchGardenAction();
      assert.equal(g.gardenPlots.length, 1, `garden ${world}: ${name} at ${x - from}`); assert.ok(Math.abs(g.gardenPlots[0].x - x) <= 6);
    }
  }
  assert.ok(['rock', 'drop'].every(name => spots.filter(q => q === name).length > 5), `only looked at ${spots}`);
});

test('a Tend at a raised shrine calls the guardian although a plant grows right below it', () => {
  const { game: g } = setup(), P = g.P, e = g.bossEvent;
  g.gardenPlots = [plot({ x: 120, growth: .5, moisture: .2 })]; e.x = 120; e.y = g.surfaceY(120) - 40; e.courtX = 120; e.courtLeft = 40; e.courtRight = 200;
  Object.assign(P, { x: 120, y: e.y, grounded: true, wet: false, st: 'free' }); g.gardenWave = 1; g.gardenRaidT = 12;
  assert.equal(g.interactBossEvent(), true); assert.equal(g.bossEvent.status, 'active');
});

test('while a roaming guardian lives the guide sends you to it instead of to a shrine that will not answer', () => {
  const { game: g } = setup();
  g.gardenWave = 3; g.gardenPlots = [plot({ x: 100, growth: .5, moisture: .9 })];
  assert.equal(g.levelGuideObjective().id, 'summon');
  const roaming = { boss: true, guardianStage: -1, overstay: true, hp: 9, x: -80, y: -20 }; g.floatKrek = [roaming];
  const q = g.levelGuideObjective(); assert.equal(q.text, 'BEAT THE GUARDIAN'); assert.equal(q.target, roaming);
  roaming.hp = 0; assert.equal(g.levelGuideObjective().id, 'summon');
});

test('in the fight the guide follows the guardian itself and can name it', () => {
  const { game: g } = setup();
  const boss = { boss: true, bossId: 'thorn-warden', bossName: 'THORN WARDEN', guardianStage: 1, hp: 20, x: 60, y: -20 };
  g.bossEvent.status = 'active'; g.floatKrek = [boss];
  const q = g.levelGuideObjective(); assert.equal(q.id, 'fight'); assert.equal(q.target, boss); assert.equal(q.target.bossName, 'THORN WARDEN');
});

test('a chase says follow until the high light is near, and a gift left behind does not turn the arrow back', () => {
  const { game: g } = setup(), P = g.P;
  g.gardenWave = 1; g.gardenRaidT = 16; g.tSec = 0; g.IW = 130; P.x = 0;
  g.gardenPlots = [plot({ x: 0, growth: .5, moisture: .9 })];
  const f = g.rogueRun.firefly = { step: 0, count: 2, left: 5, limit: 5, x: 140, y: -60, nx: 0, ny: -14 };
  assert.equal(g.levelGuideObjective().text, 'LIGHTS FOR A SHIELD', 'first it says what they are for');
  f.left = 3; assert.match(g.levelGuideObjective().text, /^CHASE THE LIGHT +1\/2$/);
  f.x = 10; assert.match(g.levelGuideObjective().text, /^CHASE THE LIGHT/, 'no jump from here reaches a light that high above');
  f.y = P.y - 36; assert.match(g.levelGuideObjective().text, /^JUMP FOR IT/);
  f.step = 1; f.x = 90; assert.match(g.levelGuideObjective().text, /^BRING IT HOME/);
  g.rogueRun.firefly = null;
  g.runLoot = [{ id: 1, type: 'dew', x: 40, y: -38, choiceGroup: '1:1', choiceWorld: 1, choiceWave: 1, choiceArmed: true }];
  assert.equal(g.levelGuideObjective().id, 'choice');
  g.runLoot[0].x = 400; assert.equal(g.levelGuideObjective().id, 'prepare');
  Object.assign(g.runLoot[0], { x: 40, y: P.y - g.IH }); assert.equal(g.levelGuideObjective().id, 'prepare', 'nor does one a whole screen above');
});

test('the exit plant can be taken from any ledge it grows past, and the guide says so exactly there', () => {
  const { game: g } = setup(), P = g.P;
  g.rogueRun.clearedWorld = 1; const p = plot({ id: 'exit', x: 60, stalk: true }), soil = g.surfaceY(60); g.gardenPlots = [p];
  g.ctx = new Proxy({}, { get: (t, key) => key in t ? t[key] : () => {} });
  for (const [up, dx, works] of [[0, 0, true], [-5, 0, true], [80, 5, true], [200, 0, true], [240, 0, false], [0, 14, false], [-12, 0, false]]) {
    Object.assign(P, { x: 60 + dx, y: soil - up, grounded: true, wet: false, st: 'free', platform: null }); g.climb = null; p.skySeeds = 1;
    assert.equal(g.stalkInReach(p), works);
    assert.equal(g.requestClimb(p, true), works, `${up} px up, ${dx} px aside`);
    if (works) assert.ok(P.st === 'climb' && Math.abs(P.y - (soil - up)) <= 6, 'the climb starts where it was taken hold of');
  }
});

test('cleared guide targets only a living physical exit and disappears outside normal runs', () => {
  const { game: g } = setup();
  g.rogueRun.clearedWorld = 1;
  g.gardenPlots = [plot({ x: 20, stalk: true, dead: true }), plot({ x: 60, stalk: true })];
  let q = g.levelGuideObjective(); assert.equal(q.id, 'exit'); assert.equal(q.target.x, 60);
  g.climb = { exit: true }; assert.equal(g.levelGuideObjective().text, 'CLIMB');
  g.gardenPlots[1].dead = true; assert.equal(g.levelGuideObjective().target, null);
  g.rogueRun.ended = true; assert.equal(g.levelGuideObjective(), null);
  g.rogueRun.ended = false; g.runActive = false; assert.equal(g.levelGuideObjective(), null);
});

test('final encounter guide reveals the current act and a living nearby seal to late joiners', () => {
  const { game: g } = setup();
  g.rogueRun.world = 20; g.bossEvent = { stage: 20, status: 'active', courtX: 100, courtY: 0 };
  g.P.x = 90;
  const boss = { bossId: 'hollow-crown', guardianStage: 20, hp: 70, x: 120, y: -32, crownStage: 1, nodes: [] };
  g.floatKrek = [boss];
  assert.equal(g.levelGuideObjective().text, 'CROWN');
  boss.crownStage = 2; boss.nodes = [{ x: 88, y: -9, hp: 0 }, { x: 70, y: -9, hp: 1 }, { x: 140, y: -9, hp: 1 }];
  let q = g.levelGuideObjective();
  assert.equal(q.text, 'BREAK SEALS'); assert.equal(q.label, 'SEAL'); assert.equal(q.target.x, 70);
  assert.equal(boss.nodes[0].x, 88, 'local guidance cannot reorder the replicated objectives');
  boss.crownStage = 3;
  assert.equal(g.levelGuideObjective().text, 'CROWN');
  boss.crownStage = 4;
  assert.equal(g.levelGuideObjective().text, 'BREAK CORES');
  boss.nodes.forEach(n => { n.hp = 0; });
  assert.equal(g.levelGuideObjective().text, 'CROWN');
  boss.hp = 0;
  assert.equal(g.levelGuideObjective().text, 'GUARDIAN', 'a defeated body cannot leave an old act instruction');
});

test('objective and long district labels fit narrow phones at either viewport edge', () => {
  const { game: g } = setup();
  for (const width of [106, 130, 180, 320]) {
    g.IW = width;
    for (const text of ['Sporeglass Conservatory', 'Grow a plant in its court', 'EXPLOREFORTHEAMBERSHRINE']) {
      const lines = g.guideLines(text, width - 8);
      assert.ok(lines.length > 0 && lines.every(line => line.length * 6 - 1 <= width - 16));
      for (const x of [-100, width / 2, width + 100]) {
        const bounds = g.drawGuideLabel(text, x, 20);
        assert.ok(bounds.x >= 0 && bounds.x + bounds.w <= width, `${text} fits ${width}px`);
      }
    }
    const stack = g.drawGuideStack(['DEW RELAY - 3 GUARDS', '2 SEEDS / ATTACK', 'TEND - LEAVE TO WITHDRAW'], 0, 140);
    assert.ok(stack[stack.length - 1].y + stack[stack.length - 1].h <= 140);
    stack.slice(1).forEach((b,i) => assert.ok(b.y >= stack[i].y + stack[i].h + 2, 'wrapped labels never overlap'));
  }
});

function turtleDrawing(seed = 1) {
  const h = loadGame({ __randomSeed: 123 }), g = h.game;
  g.resetRogueRun('Native court cues'); g.rogueRun.seed = seed; g.enterLevel(4, 'local', true);
  const L = g.stageLayout(), labels = [], arrows = [], rectangles = [], guide = [], rows = []; let atShrine = false;
  const context = {
    Image: class {}, loadImg: () => ({}), window: h.window,
    worldLevel: () => g.rogueRun.world, stageLayout: () => L, relicRunMode: () => false,
    drawArrow: (...args) => arrows.push(args),
    rect: (...args) => rectangles.push(args), safeTopArt: () => 15, exitStalk: () => null, openChoice: () => context.rogueRun.choice
  };
  // Exercise the real private draw body together with its real target guide;
  // only the drawing sinks are observed, without adding a production API.
  for (const file of ['run-director.inc.js', 'level-guide.inc.js']) vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), context);
  Object.assign(context, { P: g.P, rogueRun: g.rogueRun, bossEvent: g.bossEvent,
    guardianView: { key: '', found: false }, gardenPlots: [], gardenSeeds: 2, seedPickups: [],
    runEncounters: [], floatKrek: [], runActive: true, warp: null, IW: 130, IH: 282,
    gardenWave: 0, FINAL_WAVE: 3, gardenRaidActive: false, gardenRaidT: 20, tSec: 0, coop: null,
    lastPad: null, kitTouch: null, climb: null, bossSeen: { t: 0 }, seedDown: () => false, seedReviveNearby: () => false, worldBanner: 0, secretWord: () => 'FIREFLIES',
    nearestGardenPlot: x => context.gardenPlots.reduce((best, p) => !best || Math.abs(p.x - x) < Math.abs(best.x - x) ? p : best, null),
    drawGuideLabel: (text, cx, y) => { if (atShrine) labels.push([text, cx, y]); else { guide.push(text); rows.push(y); } return { x: 0, y: y - 2, w: 0, h: 11 }; },
    liveBoss: () => null, bodyFloorY: g.bodyFloorY, surfaceY: g.surfaceY, dryX: x => x, waterAt: g.waterAt, performance: h.window.performance,
    playerWetAt: (x, y) => { const pool = g.waterAt(x); return !!(pool && y > pool.level + 1); }, pickupShown: q => !q.hidden, combatLineClear: g.combatLineClear,
    camX: L.origin - 65, camY: L.authoredSoilY - 190 });
  function draw() { context.tSec += 1; labels.length = arrows.length = rectangles.length = guide.length = rows.length = 0; atShrine = true; context.drawBossEvent(0); atShrine = false; context.drawLevelGuide(0); }
  return { g, L, context, labels, arrows, rectangles, guide, rows, draw };
}

test('turtle entry court teaches planting before discovery without revealing a hidden shrine or modifying the run', () => {
  const h = turtleDrawing(), s = h.context, before = JSON.stringify({ L: h.L, event: s.bossEvent, player: s.P, plots: s.gardenPlots, seeds: s.gardenSeeds });
  h.draw();
  assert.equal(s.guardianView.found, false); assert.equal(s.levelGuideObjective().id, 'plant');
  assert.ok(!s.levelGuideObjective().target); assert.equal(h.arrows.length, 0, 'hidden shrine receives no target arrow');
  assert.deepEqual(h.labels.map(q => q[0]), ['PLANT']); assert.deepEqual(h.guide, ['SPACE TO PLANT']);
  assert.equal(h.labels[0][1], Math.round(s.bossEvent.courtX - s.camX), 'entry label anchors to the actual soil court');
  assert.equal(JSON.stringify({ L: h.L, event: s.bossEvent, player: s.P, plots: s.gardenPlots, seeds: s.gardenSeeds }), before);
  s.gardenSeeds = 0; h.draw(); assert.equal(h.labels.length, 0, 'no planting prompt without a seed');
  s.gardenSeeds = 2; s.gardenPlots = [plot({ x: s.bossEvent.courtX, growth: 0 })];
  h.draw(); assert.equal(h.labels.length, 0, 'an already planted court does not ask for a duplicate seed');
  s.gardenPlots = []; s.P = { ...s.P, x: s.P.x + 180 }; h.draw();
  assert.equal(h.labels.length, 0, 'entry instruction is local to the known court');
});

test('the climb is offered only while the exit plant is in reach', () => {
  const h = turtleDrawing(), s = h.context, p = plot({ x: s.P.x, stalk: true }); let near = true;
  Object.assign(s, { exitStalk: () => p, stalkInReach: () => near }); s.rogueRun.clearedWorld = 4;
  h.draw(); assert.deepEqual(h.guide, ['SPACE TO CLIMB']);
  near = false; h.draw(); assert.deepEqual(h.guide, ['REACH THE STALK']);
});

test('on arrival the garden event is named under the guide, clear of the boons and the garden count', () => {
  const h = turtleDrawing();
  h.context.worldBanner = 4; h.draw();
  assert.deepEqual(h.guide, ['SPACE TO PLANT', 'FIREFLIES']); assert.ok(h.rows[1] >= h.rows[0] + 11);
  h.context.secretWord = () => ''; h.draw(); assert.deepEqual(h.guide, ['SPACE TO PLANT'], 'a garden without an event names none');
});

test('every turtle shrine uses one real court pointer instead of a false downward instruction', () => {
  const h = turtleDrawing(), s = h.context, bounds = s.window.MaxTurtleArt.inspect(h.L).bounds;
  s.gardenWave = 3;
  for (const site of h.L.guardianSites) {
    s.bossEvent = { ...s.bossEvent, siteId: site.id, x: site.x, y: site.y, status: 'ready' };
    s.P = { ...s.P, x: site.x, y: site.y };
    s.camX = site.x - 65; s.camY = Math.max(bounds.y, site.y - 190);
    s.guardianView = { key: `${s.rogueRun.seed}:4:${site.id}`, found: true };
    const before = JSON.stringify(h.L); h.draw();
    assert.deepEqual(h.labels.map(q => q[0]), ['PLANT']);
    const target = s.levelGuideObjective().target;
    assert.equal(target.x, s.bossEvent.courtX); assert.equal(target.y, s.bossEvent.courtY);
    const step = s.guideWay(target.x, target.y).first;
    assert.equal(h.arrows.length, step ? 1 : 0, site.id + ': one pointer, and none over a court on the same floor');
    if (step) {
      const x = (step.ladder ? step.fx : step.x) - s.camX, onStep = step.ladder && step.y < step.fy ? 'up' : 'down';
      assert.equal(h.arrows[0][2], x < 7 ? 'left' : x > s.IW - 7 ? 'right' : onStep, site.id + ': towards the next step, or on it');
    }
    assert.equal(JSON.stringify(h.L), before);
    s.gardenPlots = [plot({ x: s.bossEvent.courtX, growth: .2 })]; h.draw();
    assert.deepEqual(h.labels.map(q => q[0]), ['TEND']); assert.equal(s.levelGuideObjective().id, 'summon');
    assert.equal(h.arrows.length, 1); assert.equal(h.arrows[0][2], 'down', 'ready TEND points at the shrine itself');
    s.gardenPlots = []; s.bossEvent.status = 'active'; h.draw();
    assert.ok(h.arrows.every(q => q[2] !== 'down'), 'remote active court retains only its actual fight target');
    s.bossEvent.status = 'ready';
  }
});

test("the shrine's word waits while a gift that hangs beside it is still to be picked", () => {
  const h = turtleDrawing(), s = h.context, site = h.L.guardianSites[0];
  s.gardenWave = 3; s.bossEvent = { ...s.bossEvent, siteId: site.id, x: site.x, y: site.y, status: 'ready' };
  s.P = { ...s.P, x: site.x, y: site.y }; s.camX = site.x - 65; s.camY = site.y - 190;
  s.gardenPlots = [plot({ x: s.bossEvent.courtX, growth: .2 })];
  h.draw(); assert.deepEqual(h.labels.map(q => q[0]), ['TEND']);
  s.ctx = { fillRect() {} }; // the three pips under a gift
  s.runLoot = [{ id: 1, type: 'dew', x: site.x, y: site.y - 38, owner: '', choiceGroup: '4:3', choiceWorld: 4, choiceWave: 3 }];
  h.draw(); assert.equal(h.labels.length, 0, 'the gift hangs where the word stands');
  s.runLoot = []; h.draw(); assert.deepEqual(h.labels.map(q => q[0]), ['TEND'], 'the word returns with the choice');
});

test('new court cues stay scoped to the actual turtle source and leave other gardens and relic modes unchanged', () => {
  const h = turtleDrawing(), s = h.context;
  const realLayout = s.stageLayout;
  s.stageLayout = () => ({ ...h.L, pixelMillSourceKey: 'a'.repeat(64) }); h.draw();
  assert.equal(h.labels.length, 0); assert.equal(s.guardianView.found, false, 'stale source cannot expose entry instruction');
  s.P = { ...s.P, x: s.bossEvent.x, y: s.bossEvent.y };
  s.camX = s.P.x - 65; s.camY = s.P.y - 190; h.draw();
  assert.deepEqual(h.labels.map(q => q[0]), ['PLANT BELOW']);
  assert.ok(h.arrows.length <= 1, 'the shrine draws no arrow of its own while its court has no plant');
  s.stageLayout = realLayout; s.relicRunMode = () => true; h.draw();
  assert.equal(h.labels.length, 0); assert.equal(h.arrows.length, 0);
});

test('words in the world stand one above the other instead of covering each other', () => {
  const { game: g } = setup(), boxes = [];
  g.ctx.fillRect = (x, y, w, h) => { if (h >= 11) boxes.push({ x, y, w, h }); };
  g.beginGuideLabels();
  g.drawGuideLabel('PLANT BELOW', 70, 80); g.drawGuideLabel('TEND', 78, 77); g.drawGuideLabel('YEET', 60, 72); g.drawGuideLabel('TEND', 200, 80);
  assert.equal(boxes.length, 0, 'nothing is drawn before the whole picture is ready'); g.flushGuideLabels();
  assert.equal(boxes.length, 4); assert.deepEqual([boxes[0].y, boxes[3].y], [78, 78], 'the first word and a word further on keep their places');
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'no word covers another')));
  assert.ok(boxes[2].y >= 78 - 2 * 13, 'the stack stays tight');
});

test('the arrow stands above a shrine in sight until the shrine marks itself up close', () => {
  const { game: g } = setup(), P = g.P, q = { id: 'summon', target: { x: P.x + 60, y: P.y } };
  Object.assign(g, { IW: 180, IH: 240 }); g.camX = P.x - 90; g.camY = P.y - 180;
  const far = g.guideArrow(q, 26); assert.equal(far.dir, 'down'); assert.ok(Math.abs(far.x + 2 - (q.target.x - g.camX)) <= 1 && far.y < q.target.y - g.camY - 24, 'over the altar, not on it');
  q.target.x = P.x + 40; assert.equal(g.guideArrow(q, 26), null);
  assert.equal(g.guideArrow({ id: 'plant', target: { x: P.x + 60, y: P.y } }, 26), null);
});

test('the garden event stays to be read after a boon was chosen on arrival', () => {
  const { game: g } = setup(); g.worldBanner = 4; g.rogueRun.choice = [{ id: 'sap' }];
  for (let i = 0; i < 100; i++) g.updateWarp(.1);
  assert.equal(g.worldBanner, 4); g.rogueRun.choice = null; g.updateWarp(1); assert.equal(g.worldBanner, 3);
});

test('late in a run one row shows the latest boons, clear of the garden tally, and the label keeps its height', () => {
  const { game: g } = loadGame({ __randomSeed: 3 }); g.resetRogueRun('ROW', { classId: 'mech' }); Object.assign(g, { IW: 130, IH: 173 }); Object.assign(g.rogueRun, { seed: 1, world: 18, choice: null }); g.activeStageLayout = null; g.stageLayout();
  const perks = g.rogueRun.perks, ids = rows => [...rows].map(row => [...row].map(b => b.id)), top = () => { g.beginGuideLabels(); g.drawRunHud(); const { y } = g.guideLabelQueue[0].box; g.flushGuideLabels(); return y; };
  const clear = rows => rows.forEach(row => assert.ok(4 + row.length * 11 <= 130 - 4 - g.levelTallyLayout(18).width - 2, 'nothing under the tally'));
  assert.equal(g.hudBoonRows().length, 0); const label = top();
  const owned = ['growth', 'water', 'yield', 'regen', 'bloom', 'tender', 'spread', 'bark', 'mulch', 'stride', 'spring', 'shield'];
  for (const id of owned) { perks[id] = 1; const rows = g.hudBoonRows(); assert.equal(rows.length, 1); assert.equal(rows[0][0].id, id, 'the newest stands first'); clear(rows); assert.equal(top(), label); }
  assert.deepEqual(ids(g.hudBoonRows()), [owned.slice(-7).reverse()]);
  perks.water = 2; assert.deepEqual(ids(g.hudBoonRows())[0].slice(0, 2), ['water', 'shield']); assert.equal(g.hudBoonRows()[0][0].count, 2);
  g.rogueRun.choice = ['magnet']; const all = g.hudBoonRows(); clear(all); assert.deepEqual(ids(all).flat().sort(), [...owned].sort()); assert.equal(all.length, 2);
  g.rogueRun.firefly = {}; assert.equal(g.hudBoonRows().length, 1, 'but never over a chase of lights'); g.rogueRun.firefly = null; g.rogueRun.choice = null;
  g.rogueRun.perks = { ...perks }; for (const id of owned) g.rogueRun.perks[id] = 0; assert.equal(g.hudBoonRows().length, 0);
  for (const id of [...owned].reverse()) { g.rogueRun.perks[id] = id === 'water' ? 2 : 1; assert.equal(ids(g.hudBoonRows())[0][0], id, 'also in the next run'); }
  g.IW = 1; assert.equal(g.hudBoonRows()[0].length, 1, 'a window that has no width for a moment does not hang the game');
});

test('open cards that hang over the boons of a low screen push them to the bottom', () => {
  const h = loadGame({ __randomSeed: 3 }), g = h.game; g.resetRogueRun('LOW', { classId: 'mech' }); Object.assign(g, { IW: 125, IH: 167 }); Object.assign(g.rogueRun, { seed: 1, world: 9, choice: ['magnet'] }); g.activeStageLayout = null; g.stageLayout();
  for (const id of ['growth', 'water', 'yield', 'regen', 'bloom', 'tender', 'spread', 'bark', 'mulch']) g.rogueRun.perks[id] = 2;
  const cards = h.window.document.getElementById('perkMenu'), fill = g.ctx.fillRect, s = 960 / 125, n = g.hudBoonRows().length; assert.equal(n, 2);
  const rows = (left, top, width) => {
    const ys = new Set(); cards.getBoundingClientRect = () => ({ left: left * s, top: top * s, width: width * s, height: 58 * s });
    g.ctx.fillRect = (x, y, w, hh) => { if (w === 1 && hh === 1 && g.ctx.fillStyle === '#ece8dc' && (x - 13) % 11 === 0) ys.add(y); }; g.drawRunHud(); g.ctx.fillRect = fill; return Math.max(...ys) - 8;
  };
  assert.equal(rows(4, 2, 117), 167 - 12, 'the last row stands at the bottom'); assert.equal(rows(4, 105, 117), 3 + 11, 'cards at the bottom leave the rows at the top');
  assert.equal(rows(95, 2, 30), 3 + 11, 'and so do cards beside them');
});
