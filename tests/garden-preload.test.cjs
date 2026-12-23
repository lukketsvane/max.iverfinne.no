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

test('a picture or the turtle script that did not arrive is asked for again until it does', () => {
  const h = loadGame({ __pictures: true, __scenes: true }); h.window.MaxTurtleArtData = null;
  h.game.resetRogueRun('test'); visit(h, 3);
  const src = h.window.MaxSceneLevels.stages[3].art, image = h.images.find(q => q.src === src);
  for (let i = 0; i < 3; i++) {
    image.src = 'gone'; h.timers.length = 0; image.onerror();
    assert.equal(h.timers.length, 1); assert.ok(h.timers[0].delay >= 1000 && h.timers[0].delay <= 10000); assert.equal(image.src, 'gone', 'not at once');
    h.timers[0].callback(); assert.equal(image.src, src);
  }
  const scripts = () => h.document.body.children.filter(child => child.tagName === 'SCRIPT');
  assert.equal(scripts().length, 1); h.timers.length = 0; scripts()[0].onerror(); h.timers[0].callback();
  assert.equal(scripts().length, 2, 'a script needs a new element');
  visit(h, 4); assert.equal(scripts().length, 2, 'one request at a time');
});

test('until the picture is there its floors, ladders and ground are drawn plain, and never over it', () => {
  for (const stage of [2, 3, 8, 13, 19]) {
    const h = loadGame({ __pictures: true, __scenes: true }), g = h.game; g.resetRogueRun('test'); visit(h, stage);
    const L = g.stageLayout(), ledges = L.platforms.filter(p => p.art), ladders = L.ladders.filter(q => q.art), drawn = [];
    assert.ok(ledges.length);
    g.IW = L.art.w; g.IH = L.art.h; g.camX = L.art.x; g.camY = L.art.y; g.buildSurfCache();
    g.ctx = new Proxy({}, { get: (t, key) => key in t ? t[key] : key === 'fillRect' ? (x, y, w) => drawn.push([x, y, w]) : () => {} });
    g.drawPlatforms(0);
    for (const p of ledges) assert.ok(drawn.some(q => q[0] === p.x - L.art.x && q[1] === p.y - L.art.y && q[2] === p.w), `garden ${stage}: ledge ${p.id}`);
    for (const q of ladders) assert.ok(drawn.filter(r => Math.abs(r[0] - (q.x - L.art.x)) <= 8 && r[1] >= q.top - L.art.y && r[1] < q.bottom - L.art.y).length > 5, `garden ${stage}: ladder ${q.id}`);
    const soil = q => q[0] <= 200 && q[0] + q[2] > 200 && Math.abs(q[1] + L.art.y - g.surfaceY(L.art.x + 200)) <= 1;
    assert.equal(drawn.some(soil), !!L.scene, 'the frame draws the ground of every other garden itself');
    Object.assign(L.art.img, { complete: true, naturalWidth: L.art.w }); drawn.length = 0; g.drawPlatforms(0);
    assert.ok(!drawn.some(soil));
    for (const p of ledges) assert.ok(!drawn.some(q => q[0] === p.x - L.art.x && q[1] === p.y - L.art.y && q[2] === p.w), `garden ${stage}: ledge ${p.id} is in the picture`);
    const rungs = q => drawn.filter(r => r[2] > 10 && Math.abs(r[0] - (q.x - L.art.x)) <= 8 && r[1] >= q.top - L.art.y && r[1] < q.bottom - L.art.y).length;
    if (stage === 2) assert.ok(rungs(L.ladders.find(q => q.x === L.art.x + 648)) > 5, 'the picture shows an empty lift shaft, so its ladder is drawn');
  }
});

test('Play says so when a garden map did not arrive, instead of growing another garden than the host has', async () => {
  const h = loadGame({ __pictures: true, __scenes: true }), said = /Some gardens did not load\. Reload/;
  h.window.MaxNativeArt = { ready: async () => { throw new Error('checked later'); } };
  await assert.rejects(h.game.prepareNativeArt('tide'), error => !said.test(error.message));
  for (const id of ['MaxStageLayout', 'MaxPictureLevels', 'MaxSceneLevels', 'MaxLevelData', 'MaxTurtleGarden', 'MaxLevels', 'MaxPlaces', 'MaxExpeditions', 'MaxGuardianSites']) {
    const kept = h.window[id]; h.window[id] = null;
    await assert.rejects(h.game.prepareNativeArt('tide'), said, id); h.window[id] = kept;
  }
});
