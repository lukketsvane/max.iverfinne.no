const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const W = 96, H = 128, X = 48, Y = 92, FIRE = ['fff6d0', 'ffe08a', 'ffb443', 'f07a2c', 'c2432a', '7a2f24', '43292a'];
// A garden with the floors given and what a blast at x, y paints t seconds after it goes off.
function field(platforms = []) {
  const h = loadGame({ __randomSeed: 42 }), g = h.game; g.resetRogueRun('test', { classId: 'mech' });
  Object.assign(g.stageLayout(), { platforms, ladders: [] }); h.window.ImageData = class { constructor(w, i) { this.data = new Uint8ClampedArray(w * i * 4); } };
  let data; g.ctx.putImageData = image => { data = image.data; };
  const paint = (blast, t) => {
    g.drawBlast({ seed: 7, radius: 22, ...blast, t }, 60, 90); const seen = [];
    for (let i = 0; i < W * H; i++) if (data[i * 4 + 3]) seen.push({ x: i % W - X, y: Math.floor(i / W) - Y, c: [0, 1, 2].map(k => data[i * 4 + k].toString(16).padStart(2, '0')).join('') });
    return seen;
  };
  return { h, g, paint, x: Math.round(g.P.x), y: Math.round(g.surfaceY(g.P.x)) };
}

test('a blast is white first, then red, and leaves only smoke that thins out', () => {
  const { paint, x, y } = field(), at = t => { const p = paint({ x, y: y - 4 }, t); return { n: p.length, fire: p.filter(q => FIRE.includes(q.c)).length, white: p.filter(q => FIRE.indexOf(q.c) === 0 || FIRE.indexOf(q.c) === 1).length, red: p.filter(q => FIRE.indexOf(q.c) >= 4).length }; };
  const young = at(.05), hot = at(.16), late = at(.27), smoke = at(.5);
  assert.ok(young.white > young.n * .8, JSON.stringify(young)); assert.ok(hot.fire > 250 && hot.n > young.n, JSON.stringify(hot));
  assert.ok(late.red > late.white && late.red > 60, JSON.stringify(late)); assert.ok(smoke.n > 60 && smoke.fire === 0, JSON.stringify(smoke));
  assert.ok(at(.8).n < smoke.n * .7); assert.equal(at(1.3).n, 0);
});

test('fire spreads over the floor it stands on, and smoke stays under the ledge above it', () => {
  const low = field(), free = low.paint({ x: low.x, y: low.y - 4 }, .16), smoke = low.paint({ x: low.x, y: low.y - 4 }, .6);
  assert.ok(Math.max(...free.map(p => p.y)) <= 4 + 4, 'hardly into the ground'); assert.ok(Math.min(...smoke.map(p => p.y)) < -26);
  const { g, paint, x, y } = field(), roof = y - 4 - 24; Object.assign(g.stageLayout(), { platforms: [{ id: 'r', x: x - 60, y: roof - 6, w: 120, depth: 6 }] });
  const under = paint({ x, y: y - 4 }, .6); assert.ok(under.length > 40);
  assert.ok(Math.min(...under.map(p => p.y)) >= -25, `up to ${Math.min(...under.map(p => p.y))}`);
});

test('in water a blast throws up spray that falls back, without any fire', () => {
  const { g, paint, x, y } = field(), top = t => { const p = paint({ x, y, wet: true }, t); assert.equal(p.some(q => FIRE.includes(q.c)), false); return p.length ? -Math.min(...p.map(q => q.y)) : 0; };
  assert.ok(top(.05) < top(.2)); assert.ok(top(.3) > 18, `${top(.3)}`); assert.ok(paint({ x, y, wet: true }, .8).length < 30); assert.equal(paint({ x, y, wet: true }, 1.4).length, 0);
  Object.assign(g.stageLayout(), { platforms: [{ id: 'r', x: x - 60, y: y - 20, w: 120, depth: 6 }] }); assert.ok(top(.3) <= 14, 'the ledge above stops it');
});

test('what a blast has looked up for its picture is not sent to friends', () => {
  const { g, paint, x, y } = field(), blast = { id: 9, x, y: y - 4, t: .1, seed: 3, radius: 22 }; g.booms.push(blast); g.drawBlast(blast, 60, 90);
  assert.ok(blast.room); assert.equal('room' in g.coopPlain(blast), false); assert.equal(g.coopPlain(blast).radius, 22);
});
