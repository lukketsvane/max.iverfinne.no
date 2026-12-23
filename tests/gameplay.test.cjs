const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const idle = { axis: 0, top: 48 };
const right = { axis: 1, top: 88 };

function setup() {
  const h = loadGame(), g = h.game;
  Object.assign(g.P, { x: 0, y: g.surfaceY(0), vx: 0, vy: 0, grounded: true, wet: false, st: 'free' });
  g.sheet2Ready = true; g.gardenRaidT = 9999; g.krekSpawnT = 9999;
  return h;
}

function simulate(g, duration, input = idle, hz = 120) {
  for (let n = 0; n < Math.round(duration * hz); n++) g.updatePlayer(1 / hz, input);
}

function pest(g, p, kind = 0) {
  const k = Object.assign(g.makeKrek(1, false, kind), {
    x: p.x, y: g.surfaceY(p.x) - 18, vx: 0, vy: 0, kind, bite: 0, target: p, pressure: 0,
  });
  g.gardenPlots = [p]; g.floatKrek = [k];
  return k;
}

test('player trajectory is consistent at 30, 60 and 120 Hz', () => {
  const states = [30, 60, 120].map(hz => {
    const { game: g } = setup();
    simulate(g, .2, right, hz); g.doJump(false);
    simulate(g, .4, right, hz); simulate(g, .2, idle, hz);
    return { x: g.P.x, y: g.P.y, vx: g.P.vx, vy: g.P.vy };
  });
  for (const s of states.slice(1)) for (const key of Object.keys(s)) assert.ok(Math.abs(s[key] - states[0][key]) < .01, key);
});

test('jump buffers landing, allows coyote time, and never grabs a nearby stalk', () => {
  const { game: g } = setup();
  g.gardenPlots = [plot({ stalk: true, growth: 2 })];
  g.doJump(false); g.updatePlayer(1 / 60, idle);
  assert.equal(g.climb, null); assert.ok(g.P.vy < -140); assert.equal(g.P.st, 'free');
  Object.assign(g.P, { y: g.surfaceY(0) - 2, vy: 45, grounded: false, coyote: 0 });
  g.doJump(false); simulate(g, .1);
  assert.ok(g.P.vy < -110, 'a press shortly before landing becomes a jump');
  Object.assign(g.P, { y: g.surfaceY(0) - 8, vy: 0, grounded: false, coyote: .08 });
  g.doJump(false); g.updatePlayer(1 / 60, idle); assert.ok(g.P.vy < -140);
});

test('running then swiping up recognises the new stroke and preserves steering', () => {
  const h = setup(), g = h.game;
  h.pointer('pointerdown', 120, 400); h.advance(300);
  h.pointer('pointermove', 360, 400); assert.equal(g.readInput().axis, 1);
  h.pointer('pointermove', 364, 362); assert.ok(g.jumpBuf > 0); assert.equal(g.readInput().axis, 1);
  g.updatePlayer(1 / 60, g.readInput()); assert.ok(g.P.vy < 0);
  h.pointer('pointermove', 368, 340); assert.equal(g.jumpBuf, 0, 'one jump per stroke');
});

test('a finger that keeps steering jumps with every flick up, however low it returned', () => {
  for (const low of [20, 45, 80]) {
    const h = setup(), g = h.game, move = (x, y) => h.pointer('pointermove', x, y); let jumps = 0;
    h.pointer('pointerdown', 120, 400); for (let x = 160; x <= 360; x += 40) move(x, 400);
    for (let flick = 0; flick < 5; flick++) {
      for (let y = 390; y >= 400 - 45; y -= 9) { g.jumpBuf = 0; move(360, y); if (g.jumpBuf) jumps++; }
      for (let y = 365; y <= 355 + low; y += 10) { g.jumpBuf = 0; move(360, y); if (g.jumpBuf) jumps++; }
      assert.equal(g.readInput().axis, 1, 'still steering');
    }
    assert.equal(jumps, 5, `back down ${low} px`);
  }
});

test('only an intentional short horizontal flick dodges; held drags and iOS cancellation do not', () => {
  for (const [duration, end, dodges] of [[100, 'pointerup', true], [300, 'pointerup', false], [100, 'pointercancel', false], [100, 'lostpointercapture', false]]) {
    const h = setup(), g = h.game;
    h.pointer('pointerdown', 400, 300); h.pointer('pointermove', 460, 302); h.advance(duration);
    h.pointer(end, 460, 302); g.updatePlayer(1 / 120, g.readInput());
    assert.equal(g.P.dodgeT > 0, dodges); assert.equal(g.readInput().axis, 0);
  }
});

test('a second finger can attack while the first keeps steering', () => {
  const h = setup(), g = h.game;
  const k = pest(g, plot({ x: 40 }));
  h.pointer('pointerdown', 300, 350); h.pointer('pointermove', 360, 350); h.advance(300);
  const x = (k.x - g.camX) * 960 / g.IW, y = (k.y - g.camY) * 540 / g.IH;
  h.pointer('pointerdown', x, y, 2); h.advance(50); h.pointer('pointerup', x, y, 2);
  assert.equal(g.bombs.length, 1); assert.equal(g.readInput().axis, 1); assert.equal(g.dodgeBuf, 0);
});

test('fast projectiles hit small pests at 30, 60 and 120 Hz without tunnelling', () => {
  for (const hz of [30, 60, 120]) {
    const { game: g } = setup();
    const k = pest(g, plot({ x: 100 })); k.y = -110;
    g.bombs = [{ x: 76, y: -110, vx: 900, vy: 0, st: 'fly', fuse: 1, t: .1, hop: 0, spin: 0 }];
    for (let n = 0; n < hz / 10 && g.floatKrek.length; n++) g.updateBombs(1 / hz);
    assert.equal(g.floatKrek.length, 0, `${hz} Hz`); assert.equal(g.bombs.length, 0);
  }
});

test('cancellation clears queued actions and a fresh attempt starts with ready abilities', () => {
  const h = setup(), g = h.game;
  h.pointer('pointerdown', 200, 300); h.pointer('pointermove', 200, 260);
  assert.ok(g.jumpBuf > 0); h.pointer('pointercancel', 200, 260); assert.equal(g.jumpBuf, 0);
  g.P.dodgeCool = .6; g.bombCool = .3; g.requestDodge(1);
  g.resetRogueRun(); assert.equal(g.P.dodgeCool, 0); assert.equal(g.bombCool, 0); assert.equal(g.dodgeBuf, 0);
});

test('a gardener who sat down or lit the lantern still answers the first Tend', () => {
  for (const st of ['lampUp', 'lamp', 'lampDn', 'toSit', 'rest', 'unsit']) for (const key of ['ArrowDown', ' ']) {
    const h = loadGame({ __randomSeed: 1 }), g = h.game;
    g.resetRogueRun('SIT', { classId: 'mech', difficulty: 'easy' }); Object.assign(g, { runActive: true, sheet2Ready: true, gardenSeeds: 0 });
    for (let i = 0; i < 60; i++) h.tick(16);
    const p = plot({ id: 5, x: g.P.x, growth: .3, moisture: .2 }); g.gardenPlots = [p]; g.floatKrek = [];
    Object.assign(g.P, { y: g.surfaceY(g.P.x), st, autoIdlePose: true }); h.tick(16); const dry = p.moisture;
    h.key('keydown', key); h.tick(16); h.key('keyup', key);
    for (let i = 0; i < 90; i++) h.tick(16);
    assert.ok(p.moisture > dry + .1, `${st}, ${JSON.stringify(key)}: ${dry} to ${p.moisture}`);
  }
});
