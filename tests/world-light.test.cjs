const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const W = 130, H = 173;
// A bare garden with the floors given, and what one light adds to a picture around it.
function room(platforms = [], ground = 400) {
  const h = loadGame({ __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId: 'mech' });
  Object.assign(g.stageLayout(), { platforms, ladders: [] }); g.stageLayout().terrain = null;
  h.window.__ground = ground; return { h, g, x: Math.round(g.P.x) };
}
function cast(g, q, bodies) {
  const px = new Uint8ClampedArray(W * H * 4), ox = q.x - 65, oy = q.y - 86;
  g.castLight(px, W, H, ox, oy, { r: 46, p: 1, c: [150, 108, 62], ...q }, bodies || []);
  // The mean over 4 by 4 pixels, because the light is dithered.
  return (x, y) => { let sum = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const X = x - ox + i, Y = y - oy + j; if (X >= 0 && X < W && Y >= 0 && Y < H) sum += px[(Y * W + X) * 4]; } return sum / 16; };
}

test('a floor and a wall stop the light a few pixels in', () => {
  const { g, x } = room(), y = Math.round(g.surfaceY(x)) - 200;
  Object.assign(g.stageLayout(), { platforms: [{ id: 'f', x: x - 60, y: y + 17, w: 120, depth: 6 }, { id: 'w', x: x - 40, y: y - 60, w: 14, h: 77, solid: true, depth: 6 }] });
  const at = cast(g, { x, y });
  assert.ok(at(x + 10, y) > 60, `beside the lamp ${at(x + 10, y)}`);
  assert.ok(at(x + 2, y + 17) > 25, 'the top of the floor is lit');
  assert.equal(at(x, y + 30), 0, 'nothing below the floor');
  assert.ok(at(x - 26 - 4, y) > 10, 'the face of the wall is lit');
  assert.equal(at(x - 44, y), 0, 'nothing behind the wall');
});

test('a lamp on the floor above leaves the light of the room below as it is', () => {
  const { g, x } = room(), y = Math.round(g.surfaceY(x)) - 200, px = new Uint8ClampedArray(W * H * 4), one = [];
  Object.assign(g.stageLayout(), { platforms: [{ id: 'f', x: x - 90, y: y + 10, w: 180, depth: 6 }] });
  const light = up => g.castLight(px, W, H, x - 65, y - 86, { x, y: y + (up ? -7 : 27), r: 46, p: 1, c: [150, 108, 62] }, []);
  const below = () => px.slice((86 + 24) * W * 4).reduce((a, v) => a + v, 0);
  light(false); one.push(below()); light(true); one.push(below()); assert.ok(one[0] > 1e5); assert.equal(one[1], one[0]);
});

test('the soil stops the light too, and a lamp held against a wall still shines', () => {
  const { g, x } = room(), y = Math.round(g.surfaceY(x)) - 17, at = cast(g, { x, y });
  assert.ok(at(x + 12, y) > 60); assert.equal(at(x, y + 17 + 12), 0);
  Object.assign(g.stageLayout(), { platforms: [{ id: 'w', x: x - 3, y: y - 40, w: 6, h: 40, solid: true, depth: 6 }] });
  const inside = cast(g, { x, y: y - 10 });
  assert.ok(inside(x + 12, y - 10) > 30, `out of the wall ${inside(x + 12, y - 10)}`);
});

test('a body throws a shadow, and the lamp in its own hand does not', () => {
  const { g, x } = room(), y = Math.round(g.surfaceY(x)) - 200;
  Object.assign(g.stageLayout(), { platforms: [] });
  const at = cast(g, { x, y }, [{ x: x + 14, y: y + 8, w: 7, h: 17 }]);
  assert.ok(at(x + 26, y) < at(x - 29, y) * .7, `behind the body ${at(x + 26, y)}, on the other side ${at(x - 29, y)}`);
  const own = cast(g, { x, y }, [{ x: x - 2, y: y + 17, w: 7, h: 17 }]), alone = cast(g, { x, y });
  assert.equal(own(x + 26, y), alone(x + 26, y)); assert.equal(own(x - 29, y), alone(x - 29, y));
});

test('a light at the edge of the picture does not wrap round to the other side', () => {
  const { g, x } = room(), y = Math.round(g.surfaceY(x)) - 200; Object.assign(g.stageLayout(), { platforms: [] });
  const sides = ox => {
    const px = new Uint8ClampedArray(W * H * 4); g.castLight(px, W, H, ox, y - 86, { x, y, r: 46, p: 1, c: [150, 108, 62] }, []);
    let left = 0, right = 0; for (let j = 0; j < H; j++) { left += px[(j * W + 2) * 4]; right += px[(j * W + W - 3) * 4]; } return [left > 0, right > 0];
  };
  assert.deepEqual(sides(x + 10), [true, false]); assert.deepEqual(sides(x - W - 10), [false, true]);
});

test('lanterns, fires, blasts and the lights of a chase shine, those of friends as well', () => {
  const { h, g } = room(); h.window.ImageData = class { constructor(w, i) { this.width = w; this.height = i; this.data = new Uint8ClampedArray(w * i * 4); } };
  Object.assign(g, { camX: g.P.x - 65, camY: g.P.y - 120, IW: W, IH: H }); g.P.lampLit = 0; g.booms.length = 0;
  const near = () => g.worldLights(1).filter(q => Math.abs(q.x - g.P.x) < 60 && Math.abs(q.y - g.P.y) < 60).length, dark = near();
  g.P.lampLit = 1; assert.equal(near(), dark + 1);
  g.booms.push({ x: g.P.x + 20, y: g.P.y, t: .05, radius: 22 }); assert.equal(near(), dark + 2);
  g.booms[0].t = .4; assert.equal(near(), dark + 1); g.booms[0].t = .05; g.booms[0].strike = 'jab'; assert.equal(near(), dark + 1, 'a fist gives no light');
  g.booms.length = 0; const alone = near(), friend = { x: g.P.x + 30, y: g.P.y, face: 1, st: 'lamp', lampLit: 1 };
  g.coop = { me: 'a', host: true, members: { a: { id: 'a' }, b: { id: 'b', draw: friend } } }; assert.equal(near(), alone + 1);
  friend.lampLit = 0; assert.equal(near(), alone); g.coop = null;
});

test('a lamp makes a dark room bright and leaves a bright sky alone', () => {
  for (const [stage, blend] of [[5, 'color-dodge'], [12, 'soft-light'], [20, 'soft-light']]) {
    const h = loadGame({ __randomSeed: 42 }), g = h.game, used = []; g.resetRogueRun('test', { classId: 'mech' }); g.rogueRun.world = stage; g.activeStageLayout = null; g.stageLayout();
    h.window.ImageData = class { constructor(w, i) { this.data = new Uint8ClampedArray(w * i * 4); } };
    Object.assign(g, { IW: W, IH: H, camX: g.P.x - 65, camY: g.P.y - 120 });
    g.ctx.putImageData = () => {}; const draw = g.ctx.drawImage; g.ctx.drawImage = () => used.push(g.ctx.globalCompositeOperation);
    g.P.lampLit = 0; g.booms.length = 0; g.P.lampLit = 1; g.drawWorldLight(1); g.drawWorldLight(1); g.ctx.drawImage = draw;
    assert.ok(used.includes(blend), `garden ${stage}: ${used}`); assert.equal(used.includes(blend === 'soft-light' ? 'color-dodge' : 'soft-light'), false);
  }
});
