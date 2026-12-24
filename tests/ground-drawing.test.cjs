const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

function garden(stage, dx = 0) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('GROUND', { classId: 'polge' }); g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null; g.stageLayout();
  g.camX = g.levelOriginX(stage) + dx - g.IW / 2; g.camY = g.surfaceY(g.levelOriginX(stage) + dx) - g.IH * .6;
  g.buildSurfCache();
  return { h, g };
}
const strokes = (g, draw) => { const list = []; g.ctx.fillRect = (x, y, w, hh) => list.push([x, y, w, hh, g.ctx.fillStyle]); draw(); delete g.ctx.fillRect; return list; };

test('the ground follows the surface to the pixel, in one stroke per level stretch', () => {
  for (const stage of [1, 2, 4, 6, 11, 14, 16, 20]) for (const dx of [-300, 0, 170]) {
    const { g } = garden(stage, dx), cx = Math.round(g.camX), cy = Math.round(g.camY), tops = Array.from({ length: g.IW }, (_, i) => Math.round(g.surfaceY(cx + i)) - cy);
    const steps = tops.filter((y, i) => i && y !== tops[i - 1]).length + 1, list = strokes(g, () => g.drawGround()), picture = new Map();
    for (const [x, y, w, hh, color] of list) for (let i = x; i < x + w; i++) for (let j = y; j < y + hh; j++) picture.set(i + ',' + j, color);
    const [lit, top, soil] = [0, 1, 2].map(d => picture.get('0,' + (tops[0] + d)));
    assert.equal(new Set([lit, top, soil]).size, 3);
    for (let i = 0; i < g.IW; i++) for (let j = 0; j < g.IH; j++) {
      const d = j - tops[i], want = d < 0 ? undefined : d === 0 ? lit : d === 1 ? top : soil;
      if (picture.get(i + ',' + j) !== want) assert.fail(`garden ${stage}, column ${i}, row ${j}`);
    }
    assert.ok(list.length <= steps * 3, `garden ${stage}: ${list.length} strokes for ${steps} level stretches`);
    // The tint of the region lies over the soil exactly once, two pixels below the edge.
    const tint = strokes(g, () => g.drawBiomeSoil(0)).filter(s => s[3] > 4), covered = tops.map(() => []);
    for (const [x, y, w, hh] of tint) for (let i = x; i < x + w; i++) covered[i].push([y, y + hh]);
    covered.forEach((c, i) => { if (tops[i] + 6 < g.IH) assert.deepEqual(c, [[Math.max(0, tops[i] + 2), g.IH]], `garden ${stage}, column ${i}`); });
    assert.ok(tint.length <= steps + 2, `garden ${stage}: ${tint.length} tinted strokes`);
  }
});

test('the height of a pixel of ground is worked out once', () => {
  const { h, g } = garden(11), sin = Math.sin; let calls = 0;
  const fresh = garden(11).g;
  h.window.Math.sin = x => { calls++; return sin(x); };
  g.camX += 9000; g.buildSurfCache(); assert.ok(calls > 0);
  calls = 0; g.buildSurfCache(); assert.equal(calls, 0, 'the same view needs no new heights');
  for (const x of [g.camX, g.camX + 4096, g.camX - 4096, g.camX + .5, g.camX].map(v => Math.round(v * 2) / 2)) assert.equal(g.surfaceY(x), fresh.surfaceY(x));
});

test('ground that is baked for a garden is not painted over by the plain one', () => {
  for (const stage of [6, 11, 14, 16]) {
    const { h, g } = garden(stage); g.started = true; Object.assign(g.P, { x: g.levelOriginX(stage), y: g.surfaceY(g.levelOriginX(stage)) }); h.tick(17);
    const soil = strokes(g, () => g.drawGround()).reduce((a, b) => b[3] > a[3] ? b : a)[4], plain = () => strokes(g, () => h.tick(17)).filter(([, , w, hh, color]) => hh > 40 && w < g.IW && color === soil).length;
    assert.ok(plain() > 0, `garden ${stage} without baked ground stands on the plain one`);
    h.window.ImageData = class { constructor(data, w, i) { Object.assign(this, { data, width: w, height: i }); } };
    assert.equal(plain(), 0, `garden ${stage}`);
  }
});
