'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fakeAudio } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

const DT = 1 / 30, AMBER = '226,170,91';
const plant = (x, extra = {}) => ({ id: 1, x, kind: 3, seed: 5, growth: .6, health: 1, moisture: 1, age: 0, dead: 0, hit: 0, pulse: 0, ...extra });

test('a friend hears and sees the last three seconds before a wave just like the host', () => {
  const { host, guest, sync, phone, ids } = pair(5), x = host.stageLayout().guardianSites[0].courtX, tones = [];
  host.gardenPlots.push(plant(x)); host.P.x = x; host.P.y = host.surfaceY(x);
  Object.assign(host.coop.members[ids[1]].avatar || {}, { x, y: host.P.y });
  phone.window.AudioContext = fakeAudio(tones); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft');
  const second = () => { const from = tones.length; guest.parts.length = 0; host.krekSpawnT = 99; for (let t = 0; t < 1; t += DT) { host.updateGardenFun(DT); sync(); phone.tick(1000 * DT); } return tones.slice(from).filter(q => [220, 275, 330].includes(q)); };
  host.gardenWave = 1; host.gardenRaidT = 3.99;
  sync(); phone.tick(1000 * DT); tones.length = 0;
  assert.deepEqual(second(), [220]);
  const sparks = guest.parts.filter(p => p.c === AMBER);
  assert.ok(sparks.some(p => p.x < guest.P.x) && sparks.some(p => p.x > guest.P.x), 'sparks at both edges of the own screen');
  assert.deepEqual([...second(), ...second()], [275, 330], 'one tick a second, each higher than the last');
  second(); assert.ok(host.gardenRaidActive); assert.deepEqual(second(), [], 'and none during the wave');
});

test('nothing is announced where no wave can come', () => {
  for (const [why, change] of [
    ['without a grown plant', g => { g.gardenPlots[0].growth = .1; }],
    ['after the last wave', g => { g.gardenWave = 3; }],
    ['in a won garden', g => { g.rogueRun.clearedWorld = 5; }],
    ['while the guardian of the shrine is awake', g => { const q = g.stageLayout().guardianSites[0]; g.bossEvent = { stage: 5, siteId: q.id, siteIndex: 0, x: q.x, y: q.y, courtX: q.courtX, courtY: q.courtY, courtLeft: q.courtLeft, courtRight: q.courtRight, status: 'active', startedAt: 0 }; }],
  ]) {
    const { host, sync, guest, phone } = pair(5), x = host.stageLayout().guardianSites[0].courtX, tones = [];
    host.gardenPlots.push(plant(x)); host.gardenWave = 1; host.gardenRaidT = 2.5; change(host);
    phone.window.AudioContext = fakeAudio(tones); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft'); guest.parts.length = 0;
    for (let i = 0; i < 3; i++) { sync(); phone.tick(1000 * DT); }
    assert.ok(!tones.some(q => [220, 275, 330].includes(q)) && !guest.parts.some(p => p.c === AMBER), why);
  }
});
