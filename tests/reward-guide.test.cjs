const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const copy = value => JSON.parse(JSON.stringify(value));
const master = { width: 836, height: 561, spawn: { x: 31, y: 380 }, ground: { x: 0, y: 381, w: 836, h: 180 }, art: 'assets/master-source-v1/map.png' };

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
