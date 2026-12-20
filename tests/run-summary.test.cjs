const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');
const copy = value => JSON.parse(JSON.stringify(value));

test('finished run metadata captures the actual local build without retaining mutable game references', () => {
  const h = loadGame(), g = h.game, saved = [];
  g.resetRogueRun('summary', { classId: 'mech', difficulty: 'hard' });
  g.rogueRun.level = 7;
  g.rogueRun.perks.stride = 2;
  g.rogueRun.traits = { feathers: 3, embers: 1, dew: 0 };
  h.window.MaxRunRecords = { save(value) { saved.push(copy(value)); return { record: { id: 'finished' }, persisted: true }; } };
  const expected = copy(g.runResultInfo());
  g.finalizeRogueRun(false);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0].runInfo, expected);
  assert.equal(saved[0].runInfo.difficulty, 'hard');
  assert.equal(saved[0].runInfo.boons.stride, 2);
  assert.equal(saved[0].runInfo.traits.feathers, 3);
  g.rogueRun.perks.stride = 9;
  g.rogueRun.traits.feathers = 9;
  g.finalizeRogueRun(false);
  assert.equal(saved.length, 1, 'a finalized run is not recorded again');
  assert.deepEqual(saved[0].runInfo, expected);
});

test('result metadata uses the accepted local member rather than a temporary remote actor or team build', () => {
  const h = loadGame(), g = h.game;
  g.resetRogueRun('summary', { classId: 'mech', difficulty: 'insane' });
  const me = { id: 'me', classId: 'herbalist', skin: 'moon', skills: h.window.MaxSkillLoadouts.clean('herbalist'), perks: { stride: 1 }, traits: { feathers: 0, embers: 2, dew: 3 } };
  g.coop = { me: 'me', members: { me } };
  g.rogueRun.perks = { blast: 8 };
  g.rogueRun.traits = { feathers: 8 };
  const info = g.runResultInfo();
  assert.deepEqual(copy(info.skills), copy(me.skills));
  assert.deepEqual(copy(info.boons), { stride: 1 });
  assert.deepEqual(copy(info.traits), { feathers: 0, embers: 2, dew: 3 });
  info.boons.stride = 99;
  info.traits.dew = 99;
  info.skills.special = 'invalid';
  assert.equal(me.perks.stride, 1);
  assert.equal(me.traits.dew, 3);
  assert.notEqual(me.skills.special, 'invalid');
});

test('Last Seed retains build metadata without granting ordinary campaign records or a victory', () => {
  const h = loadGame(), g = h.game;
  g.resetRogueRun('summary', { classId: 'polge', difficulty: 'medium', mode: 'last-seed' });
  g.rogueRun.perks.stride = 1;
  let saved;
  h.window.MaxRunRecords = { save(value) { saved = copy(value); return { record: { id: 'last-seed' }, persisted: true }; } };
  g.finalizeRogueRun(false);
  assert.equal(saved.mode, 'last-seed');
  assert.equal(saved.won, false);
  assert.equal(saved.runInfo.boons.stride, 1);
  assert.equal(saved.runInfo.difficulty, 'medium');
});
