const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const data = {
  width: 836, height: 561, spawn: { x: 31, y: 380 },
  ground: { x: 0, y: 381, w: 836, h: 180 },
  art: 'assets/master-source-v1/map.png', masterNodeId: '1433:22060'
};
const SKIN = { mech: 'tide', polge: 'polge' };
const RUN_ROW = 2;

// Records the native cells that the real renderer draws for one body sheet.
function record(classId) {
  const h = loadGame({ __masterMap: data, __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game, cells = [];
  const art = { playerImage: (skin, sheet) => ({ skin, sheet, width: 256, height: 256 }), playerRow: (skin, sheet, row) => row };
  h.window.MaxNativeArt = new Proxy(art, { get: (target, key) => target[key] || (() => null) });
  let path = null, clip = null;
  const saved = [];
  Object.assign(g.ctx, {
    save() { saved.push(clip); }, restore() { clip = saved.pop() || null; },
    beginPath() { path = null; }, rect(x, y, w, height) { path = { x, y, w, height }; }, clip() { clip = path; },
    drawImage(image, sx, sy, sw, sh, dx, dy) {
      if (image?.sheet === 'main' && sw === 32 && sh === 32) cells.push({ skin: image.skin, row: sy / 32, cell: sx / 32, firstRow: clip ? clip.y - dy : 0 });
    }
  });
  g.resetRogueRun('test', { classId, skinId: SKIN[classId], difficulty: 'easy' });
  g.runActive = true; g.menuPaused = false;
  return { h, g, cells };
}
function sprint(classId) {
  const { h, cells } = record(classId);
  h.key('keydown', 'Shift'); h.key('keydown', 'ArrowRight');
  for (let i = 0; i < 90; i++) h.tick(1000 / 60);
  const run = cells.filter(q => q.skin === SKIN[classId] && q.row === RUN_ROW).map(q => q.cell);
  assert.ok(run.length > 60, 'the body is running: ' + run.length);
  return { cells, steps: run.filter((cell, i) => cell !== run[i - 1]) };
}

// Row 2 of Max's sheet is a whole performance: 0 standing start, 1 push-off, 2 foot strike,
// 3 passing, 4 support, 5 weight down, 6 brake, 7 turn. A sprint repeats the step alone, in
// the order the planted foot travels back under the body.
const STEP = { 1: 2, 2: 5, 5: 4, 4: 3, 3: 1 };

test('a sprinting Max repeats one complete step without standing up or braking', () => {
  const { steps } = sprint('mech');
  assert.ok(steps.length > 20, 'Max keeps stepping');
  for (let i = 1; i < steps.length; i++) assert.equal(steps[i], STEP[steps[i - 1]], 'drawn order ' + steps.slice(0, i + 1).slice(-6));
});

test('stray marks on the empty top pixel row of Max’s walk and run cells never reach the screen', () => {
  const { cells } = sprint('mech');
  assert.ok(cells.every(q => q.firstRow === 1), 'the native cell is drawn without its first row');
});

test('Pølge keeps his own authored run order', () => {
  const { steps } = sprint('polge');
  for (let i = 1; i < steps.length; i++) assert.equal(steps[i], (steps[i - 1] + 1) % 7);
});

test('a teammate sees the same step from the runner’s own animation clock', () => {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const { h, g, cells } = record('polge');
  const room = { host: ids[0], mode: 'garden', difficulty: 'easy', members: [{ id: ids[0], slot: 1, classId: 'polge' }, { id: ids[1], slot: 2, classId: 'mech' }] };
  g.beginCoop({ room, user: { id: ids[0] }, host: true, action() { return true; }, tick() {} });
  g.runActive = true; g.menuPaused = false;
  const seen = [];
  for (let frame = 0; frame < 5; frame++) {
    Object.assign(g.coop.members[ids[1]].avatar, { world: g.rogueRun.world, x: g.P.x + 20, y: g.P.y, vx: 88, skin: 'tide', classId: 'mech', anim: 'run', frame, st: 'free', grounded: true });
    cells.length = 0; h.tick(1000 / 60);
    seen.push(cells.find(q => q.skin === 'tide' && q.row === RUN_ROW)?.cell);
  }
  assert.deepEqual(seen.map(cell => STEP[cell]), [...seen.slice(1), seen[0]]);
});
