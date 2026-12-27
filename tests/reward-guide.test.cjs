const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const copy = value => JSON.parse(JSON.stringify(value));
const master = { width: 836, height: 561, spawn: { x: 31, y: 380 }, ground: { x: 0, y: 381, w: 836, h: 180 }, art: 'assets/master-source-v1/map.png' };

function phone() {
  const h = loadGame({ __masterMap: master, __pictures: true, __randomSeed: 3 }), g = h.game;
  g.resetRogueRun('gift touch', { classId: 'mech' });
  Object.assign(g.P, { x: 200, y: 380, grounded: true, wet: false });
  g.gardenWave = 1; g.gardenRaidT = 16; g.tSec = 0;
  g.gardenPlots = [plot({ x: 200, growth: .4, moisture: 1 })];
  g.runLoot = []; g.dropRaidReward(); g.updateRunDirector(1 / 60);
  g.tSec = 4;
  g.IW = 146; g.IH = 195; g.camX = 127; g.camY = 240;
  const at = (item, event, dx = 0, dy = 0, id = 1) => h.pointer(event,
    (item.x - g.camX) * 960 / g.IW + dx, (item.y - 2 - g.camY) * 540 / g.IH + dy, id);
  const tap = item => { at(item, 'pointerdown'); at(item, 'pointerup'); };
  return { h, g, at, tap };
}

test('the last bird yields to three full seconds of guidance regardless of the wave clock', () => {
  const { g } = phone();
  g.gardenRaidActive = true; g.rogueRun.raidRemaining = 0;
  g.updateRunDirector(1 / 60);
  assert.equal(g.levelGuideObjective().text, '', 'no one-frame instruction to chase zero birds');
  g.tSec = 9.2; g.gardenRaidActive = false; g.updateRunDirector(1 / 60);
  for (const t of [9.2, 10.8, 12.17]) {
    g.tSec = t;
    assert.equal(g.levelGuideObjective().id, 'choice');
  }
  g.tSec = 12.25;
  assert.equal(g.levelGuideObjective().id, 'summon');
});

test('a gift tap shows the next real effect while only jumping earns it', () => {
  const { g, tap } = phone();
  assert.equal(g.levelGuideObjective().id, 'summon');
  for (const [index, ordinary, third] of [[0, 'JUMP HIGHER', 'DOUBLE JUMP'], [1, 'STRONGER CARE', 'RAIN DODGE'], [2, 'STRONGER ATTACKS', 'EMBER BURN']]) {
    const gift = g.runLoot[index];
    tap(gift);
    assert.equal(g.bombs.length, 0);
    assert.equal(g.levelGuideObjective().target, gift);
    assert.equal(g.levelGuideObjective().text, ordinary);
    assert.equal(g.levelGuideObjective().count, 0);
    g.rogueRun.traits[gift.type] = 2;
    tap(gift);
    assert.equal(g.levelGuideObjective().text, third);
    assert.equal(g.levelGuideObjective().count, 2);
    g.rogueRun.traits[gift.type] = 3;
    assert.equal(g.levelGuideObjective().text, ordinary, 'the fourth gift does not unlock the same move again');
    assert.equal(g.levelGuideObjective().count, 3);
    assert.equal(g.runLoot.length, 3);
    assert.equal(g.P.grounded, true);
    assert.ok(!g.jumpBuf && !g.rogueRun.firefly);
  }
});

test('checking a gift survives replacement snapshots but yields to danger, landing, timeout and blur', () => {
  const { h, g, tap } = phone();
  const dew = g.runLoot[1]; tap(dew);
  g.runLoot = copy(g.runLoot);
  assert.equal(g.levelGuideObjective().target, g.runLoot[1]);
  g.runLoot[1].choiceArmed = false;
  assert.equal(g.levelGuideObjective().ready, false);
  g.gardenRaidT = 2;
  assert.equal(g.levelGuideObjective().id, 'warning');
  g.gardenRaidActive = true;
  assert.equal(g.levelGuideObjective().id, 'raid');
  g.gardenRaidActive = false; g.gardenRaidT = 15;
  g.rogueRun.firefly = { step: 0, count: 3, left: 8, limit: 8, x: 240, y: 366, nx: 270, ny: 344 };
  assert.equal(g.levelGuideObjective().id, 'firefly');
  g.rogueRun.firefly = null; g.tSec = 10;
  assert.equal(g.levelGuideObjective().id, 'summon');
  tap(dew);
  assert.equal(g.levelGuideObjective().target.type, 'dew');
  h.emit('blur');
  assert.equal(g.levelGuideObjective().id, 'summon');
  tap(dew);
  g.runLoot[1].claiming = true;
  assert.equal(g.levelGuideObjective().id, 'summon');
});

test('cancelled touches, held fingers and movement never inspect a gift, and a swipe through one still jumps', () => {
  const { h, g, at } = phone(), feather = g.runLoot[0];
  for (const stop of ['pointercancel', 'lostpointercapture']) {
    at(feather, 'pointerdown'); at(feather, stop); at(feather, 'pointerup');
    assert.equal(g.levelGuideObjective().id, 'summon');
  }
  at(feather, 'pointerdown'); h.advance(300); at(feather, 'pointerup');
  at(feather, 'pointerdown'); at(feather, 'pointermove', 32); at(feather, 'pointerup', 32);
  assert.equal(g.levelGuideObjective().id, 'summon');
  at(feather, 'pointerdown'); at(feather, 'pointermove', 0, -48); at(feather, 'pointerup', 0, -48);
  assert.ok(g.jumpBuf > 0);
  assert.equal(g.levelGuideObjective().id, 'summon');
  for (let i = 0; i < 18; i++) {
    g.updatePlayer(1 / 60, g.readInput());
    g.updateRunDirector(1 / 60);
  }
  assert.equal(g.bombs.length, 0);
  assert.equal(g.rogueRun.traits.feathers, 1);
  assert.equal(g.runLoot.length, 0);
  assert.equal(g.levelGuideObjective().id, 'firefly');
});

test('a gift lost between press and release does not turn into a bomb, but open sky still attacks', () => {
  const { g, at, tap } = phone(), gift = g.runLoot[0];
  at(gift, 'pointerdown');
  g.runLoot = [];
  at(gift, 'pointerup');
  assert.equal(g.bombs.length, 0);
  assert.equal(g.levelGuideObjective().id, 'summon');
  tap(gift);
  assert.equal(g.bombs.length, 1);
});

test('the effect gives way to a direction, then a jump cue only on the right floor', () => {
  const { g, tap } = phone();
  const gift = g.runLoot[1];
  tap(gift);
  const cue = () => [g.levelGuideObjective().dir, g.levelGuideObjective().text];
  assert.deepEqual(cue(), ['left', 'STRONGER CARE']);
  g.tSec += 2.5;
  assert.deepEqual(cue(), ['left', 'MOVE LEFT']);
  g.P.x = gift.x - 16;
  assert.deepEqual(cue(), ['right', 'MOVE RIGHT']);
  g.P.x = gift.x;
  assert.deepEqual(cue(), ['up', 'SWIPE UP']);
  g.P.y += 32;
  assert.notEqual(cue()[1], 'SWIPE UP');
  gift.choiceArmed = false;
  assert.deepEqual(cue(), ['down', 'LAND FIRST']);
});

test('a quick mouse click checks the gift, while aiming or holding still attacks', () => {
  for (const action of ['click', 'move', 'hold', 'target']) {
    const { h, g } = phone(), gift = g.runLoot[0];
    const at = (type, dx = 0) => {
      const event = { type, pointerId: 1, button: 0, pointerType: 'mouse', preventDefault() {},
        clientX: (gift.x - g.camX) * 960 / g.IW + dx, clientY: (gift.y - 2 - g.camY) * 540 / g.IH };
      for (const listen of h.elements.get('stage').listeners[type]) listen(event);
      h.emit(type, event);
    };
    if (action === 'target') g.floatKrek = [Object.assign(g.makeKrek(1, false, 0), { x: gift.x, y: gift.y })];
    at('pointerdown');
    if (action === 'move') at('pointermove', 19);
    if (action === 'hold') h.advance(360);
    at('pointerup');
    assert.equal(g.charge, null);
    assert.equal(g.bombs.length, action === 'click' ? 0 : 1, action);
    if (action === 'click') {
      assert.equal(g.levelGuideObjective().text, 'JUMP HIGHER');
      g.tSec += 2.5;
      assert.equal(g.levelGuideObjective().text, 'JUMP TO CHOOSE');
    } else assert.equal(g.levelGuideObjective().id, 'summon');
  }
});

test('the attack on a pest covering the gift still wins a tap, even while steering', () => {
  const { g, at, tap } = phone(), gift = g.runLoot[2];
  g.floatKrek = [Object.assign(g.makeKrek(1, false, 0), { x: gift.x, y: gift.y })];
  at(g.runLoot[1], 'pointerdown', 0, 0, 2);
  at(g.runLoot[1], 'pointermove', 35, 0, 2);
  tap(gift);
  assert.equal(g.readInput().axis, 1);
  assert.equal(g.bombs.length, 1);
  assert.equal(g.levelGuideObjective().id, 'summon');
  g.floatKrek = [];
  tap(gift);
  assert.equal(g.levelGuideObjective().text, 'STRONGER ATTACKS');
  assert.equal(g.readInput().axis, 1);
  at(g.runLoot[1], 'pointercancel', 35, 0, 2);
});

test('a passing bird or a departing raider cannot steal a tap on a gift', () => {
  const { g, tap } = phone(), gift = g.runLoot[2];
  g.swans = [{ x: gift.x, y: gift.y + 6, kind: 'white' }];
  tap(gift);
  assert.equal(g.bombs.length, 0);
  assert.equal(g.levelGuideObjective().target, gift);
  g.swans = [];
  const bird = Object.assign(g.makeKrek(1, false, 0), { x: g.runLoot[1].x, y: gift.y });
  g.floatKrek = [bird]; g.scarePest(bird, g.P.x);
  tap(g.runLoot[1]);
  assert.equal(g.bombs.length, 0);
  assert.equal(g.levelGuideObjective().target, g.runLoot[1]);
});

test('superimposed waves draw one registered sprite and glow per site, and leave loose gifts alone', () => {
  const { g } = phone(), images = [];
  g.ctx.drawImage = (art, x, y) => images.push([art.width, art.height, x, y]);
  g.drawRunLoot(0);
  const single = images.splice(0);
  assert.equal(single.length, 6);
  g.gardenWave = 2; g.dropRaidReward();
  for (const q of g.runLoot) if (q.choiceWave === 2) q.ph = Math.PI / 2;
  g.drawRunLoot(0);
  const both = images.splice(0);
  assert.equal(both.length, 6);
  assert.ok(both.every(image => image.every(Number.isInteger)));
  for (const q of g.runLoot) if (q.choiceWave === 2) q.claiming = true;
  g.drawRunLoot(0);
  assert.deepEqual(images.splice(0), single, 'the previous wave shows through a pending claim');
  g.runLoot.push({ type: 'feathers', x: 200, y: 342, ph: 0 });
  g.drawRunLoot(0);
  assert.equal(images.length, 8);
});

function setup() {
  const h = loadGame({ __masterMap: master }), g = h.game;
  g.resetRogueRun('reward guide');
  g.P.x = 200; g.P.y = 380;
  g.gardenWave = 1; g.gardenRaidT = 16; g.tSec = 0;
  g.gardenPlots = [plot({ x: 200, growth: .4, moisture: 1 })];
  g.runLoot = ['feathers', 'dew', 'embers'].map((type, i) => ({ id: i + 1, type, x: 200 + i * 50, y: 368, owner: '', choiceGroup: '1:1', choiceWorld: 1, choiceWave: 1 }));
  return h;
}

test('reward guidance exposes only the nearest gift and three native stack pips, without changing the build', () => {
  const { game: g } = setup();
  g.rogueRun.traits = { feathers: 2, dew: 0, embers: 3 };
  const before = copy({ traits: g.rogueRun.traits, loot: g.runLoot });
  assert.equal(g.rewardGuideObjective().text, 'JUMP');
  assert.equal(g.rewardGuideObjective().count, 2);
  assert.equal(g.rewardGuideObjective().target.type, 'feathers');
  g.P.x = 250;
  assert.equal(g.rewardGuideObjective().count, 0);
  assert.equal(g.rewardGuideObjective().target.type, 'dew');
  g.P.x = 300;
  assert.equal(g.rewardGuideObjective().count, 3);
  assert.equal(g.rewardGuideObjective().target.type, 'embers');
  assert.deepEqual(copy({ traits: g.rogueRun.traits, loot: g.runLoot }), before);
});

test('reward choice alternates with guardian guidance and yields to the real raid, warning and chase', () => {
  const { game: g } = setup();
  assert.equal(g.levelGuideObjective().id, 'choice');
  g.tSec = 4;
  assert.equal(g.levelGuideObjective().id, 'summon');
  g.tSec = 0; g.gardenRaidT = 2;
  assert.equal(g.levelGuideObjective().id, 'warning');
  g.gardenRaidT = 16; g.gardenRaidActive = true;
  assert.equal(g.levelGuideObjective().id, 'raid');
  g.gardenRaidActive = false;
  g.rogueRun.firefly = { step: 0, count: 3, left: 8, limit: 8, x: 240, y: 366, nx: 270, ny: 344 };
  assert.equal(g.levelGuideObjective().id, 'firefly');
});

test('the live choice cue draws only one native arrow and three stack pips, without a prose panel', () => {
  const { game: g } = setup(), rectangles = [], images = [];
  g.IW = 160; g.IH = 240; g.camX = 150; g.camY = 220;
  g.rogueRun.traits.feathers = 2;
  g.ctx = new Proxy({ fillRect(...args) { rectangles.push(args); }, drawImage(...args) { images.push(args); } }, { get(target, key) { return key in target ? target[key] : () => {}; } });
  g.drawLevelGuide(0);
  assert.equal(images.length, 0, 'no text glyphs or new overlay');
  assert.equal(rectangles.filter(rect => rect[2] === 2 && rect[3] === 2).length, 3);
  assert.ok(rectangles.length > 3, 'the arrow is drawn with native one-pixel squares');
  assert.ok(rectangles.every(rect => rect.every(Number.isInteger) && rect[2] <= 2 && rect[3] <= 2), 'there is no background card or fractional pixel');
});

test('guidance never advertises another owner, an old world, a future reward or a pending claim', () => {
  const { game: g } = setup();
  const me = { id: 'me', traits: { feathers: 0, dew: 2, embers: 0 } };
  g.coop = { me: 'me', members: { me } };
  g.runLoot.forEach(item => { item.owner = 'other'; });
  assert.equal(g.rewardGuideObjective(), null);
  const dew = g.runLoot[1]; dew.owner = 'me';
  assert.equal(g.rewardGuideObjective().text, 'JUMP');
  assert.equal(g.rewardGuideObjective().count, 2);
  dew.choiceArmed = false;
  assert.equal(g.rewardGuideObjective().text, 'LAND');
  assert.equal(g.rewardGuideObjective().ready, false);
  dew.choiceArmed = true;
  dew.claiming = true;
  assert.equal(g.rewardGuideObjective(), null);
  dew.claiming = false; dew.choiceWorld = 2;
  assert.equal(g.rewardGuideObjective(), null);
  dew.choiceWorld = 1; dew.choiceWave = 2;
  assert.equal(g.rewardGuideObjective(), null);
});

test('the gifts of a wave hang in front of the plant, in the twenty gardens as in the flat room', () => {
  for (const saved of [{}, { __masterMap: master }]) {
    const h = loadGame(saved), g = h.game, painted = [];
    g.resetRogueRun('gifts'); g.menuPaused = false; g.runActive = true;
    if (!saved.__masterMap) g.enterLevel(6, 'local');
    h.tick();
    g.gardenPlots = [plot({ x: g.P.x, growth: 1, moisture: 1 })];
    g.runLoot = [{ id: 1, type: 'dew', x: g.P.x, y: g.P.y - 26, ph: 0, owner: '', choiceGroup: '1:1', choiceWorld: g.rogueRun.world, choiceWave: 1 }];
    g.ctx.fillRect = () => painted.push(g.ctx.fillStyle); g.ctx.drawImage = sheet => painted.push(sheet.width === 9 && sheet.height === 12 ? 'dew' : '');
    h.tick();
    const plant = painted.lastIndexOf('#27342b'), gift = painted.lastIndexOf('dew');
    assert.ok(plant >= 0 && gift >= 0, 'both are on the screen');
    assert.ok(gift > plant, saved.__masterMap ? 'flat room' : 'real garden');
  }
});

test('a gift that hangs high in the garden sheds a little of itself down to the ground, so that whoever passes below looks up', () => {
  const { game: g } = loadGame({ __pictures: true, __scenes: true, __randomSeed: 3 });
  for (const world of [1, 3, 7, 13, 16]) {
    g.resetRogueRun('gift'); if (world > 1) g.enterLevel(world, 'local', true); else g.initRunStage();
    const high = g.runLoot.filter(q => g.surfaceY(q.x) - q.y > 60); assert.ok(high.length, `garden ${world} hangs a gift up high`);
    for (const q of high) for (const t of [0, 7.3]) {
      const fall = g.giftFall(q, t), ys = fall.map(d => d.y);
      assert.ok(Math.min(...ys) < q.y + 40 && Math.max(...ys) > g.surfaceY(q.x) - 40 && Math.max(...ys) <= g.surfaceY(q.x), `garden ${world} from the gift to the ground`);
      assert.ok(fall.every(d => Math.abs(d.x - q.x) < 8 && Number.isInteger(d.x) && Number.isInteger(d.y)));
    }
  }
  const q = g.runLoot.find(q => g.surfaceY(q.x) - q.y > 60);
  assert.equal(g.giftFall({ ...q, y: g.surfaceY(q.x) - 40 }, 1).length, 0, 'a gift you can see needs none');
  assert.equal(g.giftFall({ ...q, choiceGroup: '16:1' }, 1).length, 0, 'nor do the three gifts of a wave');
  g.coop = { me: 'a', host: true }; assert.equal(g.giftFall({ ...q, owner: 'b' }, 1).length, 0, 'a friend sees their own'); assert.ok(g.giftFall({ ...q, owner: 'a' }, 1).length); g.coop = null;
});
