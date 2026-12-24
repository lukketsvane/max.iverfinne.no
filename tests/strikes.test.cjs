'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

const AMBER = ['#d5ad63', '#ffd98c'];
// A garden around a spot of its ground, and what a strike paints there: rectangles, pictures and clouds.
function garden(stage) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('test', { classId: 'mech' }); g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null; g.stageLayout(); g.runHazards.length = 0;
  g.camX = Math.round(g.P.x) - 80; g.camY = Math.round(g.P.y) - 100;
  return { h, g };
}
function painted(g, strike, t = 0) {
  const boxes = [], images = [], real = g.ctx;
  g.ctx = { save() {}, restore() {}, translate() {}, scale() {}, putImageData() {}, fillRect(x, y, w, h) { boxes.push({ ink: this.fillStyle, x: x + g.camX, y: y + g.camY, w, h }); },
    drawImage(sheet, ...a) { images.push(a.length === 8 ? { x: a[4] + g.camX, y: a[5] + g.camY, w: a[6], h: a[7] } : { x: a[0] + g.camX, y: a[1] + g.camY }); } };
  try { g.drawStrike(strike, t); } finally { g.ctx = real; }
  return { boxes, images };
}
const marks = (g, strike) => new Set(painted(g, strike).boxes.filter(q => AMBER.includes(q.ink) && q.h === 1 && q.w === 1).map(q => q.x));
const strike = (g, type, x, r, tell, y) => { const s = g.addRunHazard(type, x, r, tell, 0, x + 40, g.surfaceY(x) - 60, y); s.total = 1; return s; };

test('a warning lies on the floor along everything the strike reaches, and fills up until it lands', () => {
  for (const stage of [2, 5, 11, 14]) {
    const { g } = garden(stage), x = Math.round(g.P.x) + 10;
    for (const type of ['root', 'spore', 'gust']) for (const r of [8, 12, 18]) {
      let full = 0;
      for (const tell of [.95, .5, .05]) {
        const on = marks(g, strike(g, type, x, r, tell));
        assert.ok(on.has(x - r) && on.has(x + r - 1), `garden ${stage}, ${type}: the ends show from the start`);
        assert.ok(Math.min(...on) >= x - r && Math.max(...on) < x + r, 'and nothing beyond them'); assert.ok(on.size > full); full = on.size;
      }
      assert.equal(full, 2 * r);
    }
    for (const q of painted(g, strike(g, 'root', x, 18, .05)).boxes.filter(b => AMBER.includes(b.ink) && b.w === 1)) assert.equal(q.y, Math.round(g.floorUnder(q.x + .4, g.surfaceY(x) - 10)) - 2, 'just above the floor of its own column');
  }
});

test('roots shoot out of the floor at once, stand while the strike lasts and sink back', () => {
  const { g } = garden(5), x = Math.round(g.P.x) + 10, s = strike(g, 'root', x, 14, 0), out = life => { s.life = life; return painted(g, s).images; };
  const tall = life => Math.max(0, ...out(life).map(q => q.h));
  assert.ok(tall(.45) >= 5, `${tall(.45)}`); assert.ok(tall(.38) >= 17); assert.ok(tall(.2) >= 17); assert.equal(tall(.18), tall(.3)); assert.ok(tall(.01) <= 4, `${tall(.01)}`); assert.equal(tall(0), 0);
  const roots = out(.3); assert.ok(roots.length >= 4, 'over the whole width');
  for (const q of roots) { assert.ok(Math.abs(q.x + 12 - x) <= 14, 'each foot inside the reach'); assert.equal(q.y + q.h, Math.round(g.surfaceY(q.x + 12)), 'and on the floor'); }
  s.absorbed = 1; assert.ok(tall(.4) <= 5, 'a stopped strike hardly breaks through');
});

test('a strike aimed at somebody in the air is shown where it hits, one on a gallery lies on that gallery', () => {
  const { g } = garden(5), x = Math.round(g.P.x) + 10, high = Math.round(g.surfaceY(x)) - 48;
  for (const q of painted(g, strike(g, 'gust', x, 10, .05, high)).boxes.filter(b => AMBER.includes(b.ink))) assert.equal(q.y, high - 2);
  const ledge = g.stageLayout().platforms.find(p => !p.solid && p.w > 60), at = ledge.x + ledge.w / 2;
  for (const q of painted(g, strike(g, 'root', at, 10, .05, ledge.y)).boxes.filter(b => AMBER.includes(b.ink) && b.w === 1)) assert.equal(q.y, Math.round(ledge.y) - 2);
  const low = Math.round(g.surfaceY(x)) - 48; Object.assign(g.stageLayout(), { platforms: [{ id: 'a', x: x - 40, y: low, w: 40, depth: 6 }, { id: 'b', x, y: low - 7, w: 40, depth: 6 }] });
  for (const q of painted(g, strike(g, 'root', x, 12, .05, low)).boxes.filter(b => AMBER.includes(b.ink) && b.w === 1 && Math.abs(b.x - x) > 3)) assert.equal(q.y, (q.x < x ? low : low - 7) - 2, 'and follows a step');
});

test('beside a wall or at the edge of a gallery the mark is as wide as elsewhere, at the height it strikes', () => {
  const seen = { above: 0, below: 0 };
  for (const stage of [2, 8, 12]) {
    const { g } = garden(stage), ledges = g.stageLayout().platforms, spots = ledges.filter(q => q.w > 40).slice(0, 12).flatMap(q => [[q.x + 3, q.y], [q.x + q.w - 3, q.y]]);
    for (let x = Math.min(...ledges.map(q => q.x)); x < Math.max(...ledges.map(q => q.x)); x += 6) spots.push([x, g.surfaceY(x)]);
    for (const [x, y] of spots) {
      const off = Array.from({ length: 24 }, (_, i) => g.floorUnder(x + i - 12, y - 10) - y).filter(d => Math.abs(d) > 20); if (!off.length || off.length > 20) continue;
      const side = off[0] < 0 ? 'above' : 'below'; if (seen[side]++ > 30) continue;
      const boxes = painted(g, strike(g, 'gust', x, 12, .1, y)).boxes.filter(q => AMBER.includes(q.ink) && q.h === 1 && q.w === 1);
      assert.equal(new Set(boxes.map(q => q.x)).size, 24, `garden ${stage}, ${x}: whole`); assert.ok(boxes.every(q => Math.abs(q.y - y) < 24), `garden ${stage}, ${x}: at its height, ${side}`);
    }
  }
  assert.ok(seen.above > 5 && seen.below > 5, JSON.stringify(seen));
});

test('drawing a strike throws no dice and leaves nothing for friends to receive', () => {
  const { h, g } = garden(6), x = Math.round(g.P.x) + 10; let rolls = 0; const dice = h.window.Math.random; h.window.Math.random = () => { rolls++; return dice(); };
  for (const type of ['root', 'spore', 'gust']) for (const tell of [.6, 0]) {
    const s = strike(g, type, x, 12, tell), before = JSON.stringify(g.coopPlain(s)); painted(g, s, 3); painted(g, s, 4); assert.equal(JSON.stringify(g.coopPlain(s)), before, type);
  }
  assert.equal(rolls, 0);
});

test('a friend sees a strike move between two messages, but never before the host lets it land', () => {
  const { host, guest, sync } = pair(5); sync(); Object.assign(host.P, { x: guest.P.x, y: guest.P.y }); sync();
  const x = Math.round(guest.P.x) + 10; strike(host, 'root', x, 14, .3); sync();
  const s = guest.runHazards.find(q => q.type === 'root'); guest.camX = x - 60; guest.camY = guest.P.y - 90; const t0 = 10, first = marks(guest, s, t0).size;
  const at = t => painted(guest, s, t); at(t0); const later = at(t0 + .14); assert.ok(later.boxes.filter(q => AMBER.includes(q.ink) && q.w === 1).length > first);
  s.tell = .1; assert.ok(Math.max(...at(t0 + 2).images.map(q => q.h)) <= 6, 'only the tips while the host still warns');
  s.tell = 0; s.seen = undefined; at(20); assert.ok(Math.max(...at(20.07).images.map(q => q.h)) >= 17);
});

test('seeds and gifts are painted once, with a dark edge all round, and lie on whole pixels', () => {
  const { h, g } = garden(14), made = []; h.document.createElement = () => { const c = { cells: new Map(), getContext: () => ({ fillRect(x, y) { c.cells.set(`${x},${y}`, this.fillStyle); } }) }; made.push(c); return c; };
  const real = g.ctx, places = []; g.ctx = { save() {}, restore() {}, translate(...a) { places.push(...a); }, scale() {}, drawImage(sheet, x, y) { places.push(x, y); } };
  for (const name of ['seed', 'feathers', 'embers', 'dew']) { g.drawSmallArt(name, 40, 50); g.drawSmallArt(name, 40, 50, true); }
  g.ctx = real; assert.ok(places.every(Number.isInteger)); assert.equal(made.length, 4);
  for (const { cells, width, height } of made) {
    const edge = [...cells.values()].filter(c => c === '#14100f').length; assert.ok(edge >= 12);
    for (const [at, ink] of cells) if (ink !== '#14100f') { const [x, y] = at.split(',').map(Number); assert.ok(x > 0 && y > 0 && x < width - 1 && y < height - 1); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(cells.has(`${x + i},${y + j}`), 'nothing bright touches the background'); }
  }
});
