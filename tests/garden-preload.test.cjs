const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

function visit(h, stage) { Object.assign(h.game.rogueRun, { world: stage }); h.game.activeStageLayout = null; h.game.stageLayout(); }

test('every painted room is fetched one garden early', () => {
  const stages = loadGame({ __pictures: true, __scenes: true }).window.MaxSceneLevels.stages;
  for (const stage of Object.keys(stages).map(Number)) {
    const h = loadGame({ __pictures: true, __scenes: true });
    h.game.resetRogueRun('test');
    visit(h, stage - 1);
    for (const src of [stages[stage].art, stages[stage].backdrop.art]) assert.equal(h.images.filter(image => image.src === src).length, 1, `garden ${stage - 1} asks for ${src}`);
    visit(h, stage);
    assert.equal(h.images.filter(image => image.src === stages[stage].art).length, 1, 'and only once');
  }
});

test('the large turtle picture waits until the garden before it', () => {
  const h = loadGame({ __pictures: true, __scenes: true });
  h.window.MaxTurtleArtData = null;
  h.game.resetRogueRun('test');
  const asked = () => h.document.body.children.filter(child => child.tagName === 'SCRIPT').map(child => child.src);
  visit(h, 1); visit(h, 2);
  assert.deepEqual(asked(), []);
  visit(h, 3); visit(h, 4);
  assert.deepEqual(asked(), ['turtle-garden-art-data.js']);
});
