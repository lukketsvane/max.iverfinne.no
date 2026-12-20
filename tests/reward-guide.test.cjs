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

test('reward guidance previews actual specialization milestones and remains read-only', () => {
  const { game: g } = setup();
  g.rogueRun.traits = { feathers: 2, dew: 0, embers: 3 };
  const before = copy({ traits: g.rogueRun.traits, loot: g.runLoot });
  assert.equal(g.rewardGuideObjective().text, 'JUMP TO CHOOSE / DOUBLE JUMP');
  g.P.x = 250;
  assert.equal(g.rewardGuideObjective().text, 'JUMP TO CHOOSE / CARE 1/3');
  g.P.x = 300;
  assert.equal(g.rewardGuideObjective().text, 'JUMP TO CHOOSE / STRONGER ATTACKS');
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
  g.rogueRun.firefly = { step: 0, left: 8, x: 240, y: 366 };
  assert.equal(g.levelGuideObjective().id, 'firefly');
});

test('guidance never advertises another owner, an old world, a future reward or a pending claim', () => {
  const { game: g } = setup();
  const me = { id: 'me', traits: { feathers: 0, dew: 2, embers: 0 } };
  g.coop = { me: 'me', members: { me } };
  g.runLoot.forEach(item => { item.owner = 'other'; });
  assert.equal(g.rewardGuideObjective(), null);
  const dew = g.runLoot[1]; dew.owner = 'me';
  assert.equal(g.rewardGuideObjective().text, 'JUMP TO CHOOSE / RAIN DODGE');
  dew.choiceArmed = false;
  assert.equal(g.rewardGuideObjective().text, 'LAND THEN JUMP / RAIN DODGE');
  dew.choiceArmed = true;
  dew.claiming = true;
  assert.equal(g.rewardGuideObjective(), null);
  dew.claiming = false; dew.choiceWorld = 2;
  assert.equal(g.rewardGuideObjective(), null);
  dew.choiceWorld = 1; dew.choiceWave = 2;
  assert.equal(g.rewardGuideObjective(), null);
});
