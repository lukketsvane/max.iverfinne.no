'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');
const { enter } = require('./light-trail-walker.cjs');

// Real frames, keys and climbs. Only the walks between places, a plant's first growth and the strength of a hit are shortened.
test('one run plants, defends, wakes the shrine and climbs through all twenty gardens to the sunrise', () => {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game, P = g.P;
  g.resetRogueRun('test', { classId: 'mech', difficulty: 'easy' });
  g.rogueRun.seed = 1;
  Object.assign(g, { runActive: true, menuPaused: false, activeStageLayout: null });
  let frames = 0, held = '';
  const frame = () => { h.tick(1000 / 30); frames++; };
  const hold = key => { if (held) h.key('keyup', held); held = key; if (key) h.key('keydown', key); };
  const until = (what, limit, ok, step = () => {}) => {
    for (let t = 0; t < limit; t += 1 / 30) { if (ok()) return hold(''); step(); frame(); }
    assert.fail(`garden ${g.rogueRun.world} ${what} within ${limit} s: ${P.st} at ${P.x.toFixed(1)}, ${P.y.toFixed(1)}`);
  };
  const every = (n, act) => () => { if (frames % n === 0) act(); };
  const put = (x, y) => {
    const ledge = h.window.MaxStageLayout.at(g.stageLayout(), x, y, 1);
    Object.assign(P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: ledge ? ledge.id : null });
  };
  const at = (x, y, key) => { hold(''); put(x, y); frame(); hold(key); };
  const fight = () => { for (const k of [...g.floatKrek]) if (!k.boss) g.damagePest(k, 999); if (g.rogueRun.choice) g.chooseRoguePerk(0); };

  for (let stage = 1; stage <= 20; stage++) {
    assert.equal(g.rogueRun.world, stage);
    until('lands the gardener on dry floor', 10, () => P.grounded && !P.wet && Math.abs(P.vy) < 1);
    const shrine = g.bossEvent, planted = () => g.gardenPlots.find(p => !p.dead && Math.abs(p.x - shrine.courtX) < 30);
    put(shrine.x, shrine.y);
    until('keeps seeds at its shrine', 3, () => g.seedCollected[`guardian:${stage}:seeds`] && g.gardenSeeds > 0);
    until('takes a seed in the shrine court', 6, planted, every(40, () => at(shrine.courtX, shrine.courtY, ' ')));
    Object.assign(planted(), { growth: .6, moisture: 1 });
    Object.assign(g, { gardenWave: 2, gardenRaidT: 0 });
    until('starts its last wave', 5, () => g.gardenRaidActive, fight);
    until('ends its last wave', 60, () => !g.gardenRaidActive, fight);
    const gifts = g.runLoot.filter(q => q.choiceGroup === stage + ':3');
    assert.equal(gifts.length, 3, `garden ${stage} leaves a choice of three gifts`);
    until('gives a gift for a jump', 8, () => !g.runLoot.includes(gifts[0]), every(30, () => at(gifts[0].x, gifts[0].y + 38, 'ArrowUp')));
    assert.ok(g.rogueRun.firefly, `garden ${stage} lights its trail`);
    until('ends the trail at the plant', 10, () => !g.rogueRun.firefly, () => put(g.rogueRun.firefly.x, g.rogueRun.firefly.y + 12));
    assert.equal(g.rogueRun.fireflyWard, 1);
    until('wakes its guardian at the shrine', 10, () => g.liveBoss(), () => { fight(); if (frames % 40 === 0) at(shrine.x, shrine.y, ' '); });
    until('falls to the gardener', 60, () => g.rogueRun.clearedWorld === stage || g.runWon, () => {
      const boss = g.liveBoss(); fight();
      if (boss && frames % 6 === 0) { for (const node of boss.nodes || []) node.hp = 0; g.damagePest(boss, 999); }
    });
    if (stage === 20) break;
    const exit = g.gardenPlots.find(p => p.stalk && !p.dead);
    assert.ok(exit, `garden ${stage} grows its way out`);
    put(exit.x, g.surfaceY(exit.x));
    until('climbs out of the garden', 20, () => g.rogueRun.world === stage + 1, () => { fight(); if (P.st !== 'climb' && P.grounded && frames % 10 === 0) hold('ArrowUp'); });
  }
  assert.equal(g.runWon, true);
});

test('until the last wave is over a Tend at the shrine cares for a plant or sows a seed first, and wakes the guardian only when neither is there', () => {
  const tend = (wave, gap, seeds, raid) => {
    const { h, g } = enter(1); g.initRunStage();
    const e = g.bossEvent, y = g.surfaceY(e.x);
    assert.ok(Math.abs(e.y - y) <= 6 && e.x > e.courtLeft && e.x < e.courtRight, 'this shrine stands in its own court');
    const plant = { id: 1, x: e.x + gap, kind: 3, seed: 5, growth: .6, health: 1, moisture: .3, age: 0, dead: 0, hit: 0, pulse: 0 };
    g.gardenPlots.push(plant); g.runEncounters = []; g.gardenWave = wave; g.gardenRaidT = 20; g.gardenSeeds = seeds; g.gardenRaidActive = !!raid;
    Object.assign(g.P, { x: e.x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: null });
    h.advance(100); g.crouchGardenAction();
    return g.liveBoss() ? 'guardian' : plant.moisture > .3 ? 'water' : g.gardenPlots.length > 1 ? 'seed' : 'nothing';
  };
  assert.deepEqual([tend(1, 6, 2), tend(1, 40, 2), tend(1, 40, 0)], ['water', 'seed', 'guardian']);
  assert.equal(tend(3, 6, 2, true), 'water', 'the last wave is still on');
  assert.deepEqual([tend(3, 6, 2), tend(3, 40, 2)], ['guardian', 'guardian']);
});
