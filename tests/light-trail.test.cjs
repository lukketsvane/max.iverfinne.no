'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');
const { enter, plantSpots, startTrail, walkTrail } = require('./light-trail-walker.cjs');

const GARDENS = Array.from({ length: 20 }, (_, i) => i + 1), dt = 1 / 60;
const climb = (trail, home) => { let x = home, y = trail.at(-1).y, sum = 0; for (const q of trail.slice(0, -1)) { sum += Math.abs(q.x - x) + Math.abs(q.y - y); x = q.x; y = q.y; } return sum; };

test('the slowest gardener can walk every light trail home in all twenty gardens', () => {
  for (const stage of GARDENS) {
    const room = enter(stage), homes = plantSpots(room, stage, 168);
    assert.ok(homes.length >= 4, `garden ${stage} has open soil`);
    for (const wave of [1, 3]) for (const home of homes) {
      const run = walkTrail(room, stage, wave, home);
      assert.ok(run.home, `garden ${stage}, wave ${wave}, plant ${home - room.g.levelOriginX(stage)}: ${run.why} at light ${run.at}`);
      assert.ok(run.total < 25, `garden ${stage} keeps a chase short: ${run.total.toFixed(1)} s`);
    }
  }
});

test('lights climb the garden around the plant and lead further every wave', () => {
  let climbing = 0, all = 0;
  const way = [0, 0, 0];
  for (const stage of GARDENS) {
    const room = enter(stage), { g, L } = room;
    for (const home of plantSpots(room, stage, 96)) {
      const waves = [1, 2, 3].map(wave => startTrail(room, stage, wave, home)), soil = g.surfaceY(home);
      all++; if (waves[2].some(q => soil - q.y > 60)) climbing++;
      waves.forEach((trail, i) => {
        assert.deepEqual({ ...trail.at(-1) }, { x: home, y: soil - 14 }, 'the last light is at the plant');
        way[i] += climb(trail, home);
        for (const q of trail) {
          assert.ok(!L.bounds || q.x >= L.bounds.x0 && q.x <= L.bounds.x1, 'inside the room');
          assert.ok(Math.abs(q.x - home) <= 280, 'never far from the plant');
        }
      });
    }
  }
  assert.ok(climbing / all > .6, `most trails leave the floor: ${climbing} of ${all}`);
  assert.ok(way[1] > way[0] * 1.15 && way[2] > way[1] * 1.15, `each wave leads further: ${way.map(Math.round)}`);
});

test('cramped soil still ends the chase at the plant', () => {
  for (const stage of [9, 10, 12, 13, 15, 17]) {
    const room = enter(stage), { g } = room;
    for (const home of plantSpots(room, stage, 6)) {
      startTrail(room, stage, 1, home);
      for (let n = 0; n < 40 && g.rogueRun.firefly; n++) { Object.assign(g.P, { x: g.rogueRun.firefly.x, y: g.rogueRun.firefly.y + 12 }); g.updateFirefly(dt); }
      assert.ok(!g.rogueRun.firefly && g.rogueRun.fireflyWard === 1, `garden ${stage} ${home}`);
    }
  }
});

test('the next wave waits while the lights are out, and the roaming guardian also waits during a wave', () => {
  const room = enter(3), { g } = room, home = plantSpots(room, 3, 72)[3];
  startTrail(room, 3, 1, home);
  g.gardenPlots.push({ id: 1, x: home, kind: 3, seed: 5, growth: .5, health: 1, moisture: .8, age: 0, dead: 0, hit: 0, pulse: 0 });
  g.gardenRaidT = 9;
  g.rogueRun.worldElapsed = 20;
  g.updateGardenFun(.5); g.updateOverstay(.5);
  const due = g.rogueRun.overstay.at;
  g.updateOverstay(.5);
  assert.equal(g.gardenRaidT, 9);
  assert.equal(g.rogueRun.overstay.at, due + .5);
  g.rogueRun.firefly = null;
  g.updateGardenFun(.5); g.updateOverstay(.5);
  assert.equal(g.gardenRaidT, 8.5);
  assert.equal(g.rogueRun.overstay.at, due + .5);
  g.gardenRaidActive = true;
  g.updateOverstay(.5);
  assert.equal(g.rogueRun.overstay.at, due + 1);
});

function pair(stage) {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const room = { id: 'lights', difficulty: 'medium', host: ids[0], members: ids.map((id, i) => ({ id, slot: i + 1, classId: ['mech', 'bulwark'][i] })) };
  const games = ids.map(id => {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
    g.beginCoop({ room, user: { id }, host: id === ids[0], tick() {}, action() { return true; } });
    return g;
  });
  const [host, guest] = games, sync = () => guest.coopState(JSON.parse(JSON.stringify(host.coopCapture())));
  Object.assign(host.rogueRun, { world: stage, clearedWorld: 0 });
  Object.assign(host, { activeStageLayout: null, gardenRaidActive: false, bossEvent: null });
  return { ids, room, host, guest, sync };
}

test('a teammate sees the same lights and finishes the climb after the host leaves', () => {
  const { ids, room, host, guest, sync } = pair(1), home = host.levelOriginX(1);
  const trail = startTrail({ g: host }, 1, 3, home), light = host.rogueRun.firefly;
  assert.ok(trail.length >= 3);
  Object.assign(host.P, { x: light.x, y: light.y + 12 }); host.updateFirefly(dt);
  assert.equal(light.step, 1);
  sync();
  assert.deepEqual({ ...guest.rogueRun.firefly }, { ...light });
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  for (let step = 1; step < trail.length; step++) {
    const next = guest.rogueRun.firefly;
    assert.deepEqual([next.step, next.x, next.y], [step, trail[step].x, trail[step].y]);
    Object.assign(guest.P, { x: next.x, y: next.y + 12 }); guest.updateFirefly(dt);
  }
  assert.ok(!guest.rogueRun.firefly);
  assert.equal(guest.rogueRun.fireflyWard, 1);
});

test('a guest ignores a damaged chase', () => {
  const { host, guest, sync } = pair(6), home = host.levelOriginX(6);
  startTrail({ g: host }, 6, 2, home);
  sync();
  assert.ok(guest.rogueRun.firefly);
  for (const bad of [{ step: -1 }, { step: 1.5 }, { step: 99 }, { count: 41 }, { left: 0 }, { left: 99 }, { limit: 61, left: 61 }, { x: null }, { ny: 'up' }, { home: undefined }, { world: 5 }, { wave: 1 }]) {
    const state = JSON.parse(JSON.stringify(host.coopCapture()));
    Object.assign(state.firefly, bad);
    guest.coopState(state);
    assert.ok(!guest.rogueRun.firefly, JSON.stringify(bad));
  }
});

test('every wave gift hangs over floor the slowest gardener can walk to', () => {
  for (const stage of GARDENS) {
    const room = enter(stage), { h, g, L, S } = room, P = g.P, homes = plantSpots(room, stage, 192);
    g.gardenPlots.push({ id: 1, x: homes[homes.length >> 1], kind: 3, seed: 5, growth: .5, health: 1, moisture: .8, age: 0, dead: 0, hit: 0, pulse: 0 });
    for (const x of homes) {
      const place = () => Object.assign(P, { x, y: g.surfaceY(x), vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: null, coyote: .1, ladderId: null, rewardJump: false });
      place(); g.gardenWave = 1; g.rogueRun.rewardWaves = 0; g.runLoot = [];
      g.dropRaidReward();
      const gifts = [...g.runLoot], xs = gifts.map(q => q.x).sort((a, b) => a - b);
      assert.equal(gifts.length, 3);
      assert.ok(xs[1] - xs[0] >= 28 && xs[2] - xs[1] >= 28, `garden ${stage} keeps its gifts apart`);
      for (const gift of gifts) {
        assert.ok(!S.inRock(L, gift.x, gift.y), `garden ${stage} hides no gift in rock`);
        if (Math.abs(gift.x - x) > 130) continue; // the whole choice went back to the plant
        place(); let got = false, still = 0, before = x;
        for (let t = 0; t < 8 && !got; t += dt) {
          h.advance(dt * 1000);
          const dx = gift.x - P.x, axis = Math.abs(dx) < 2 ? 0 : Math.sign(dx);
          g.heldL = axis < 0; g.heldR = axis > 0;
          if (P.grounded && (Math.abs(dx) < 6 || still > .12)) { g.doJump(false); still = 0; }
          g.updatePlayer(dt, { axis, top: 48 });
          still = axis && Math.abs(P.x - before) < .2 ? still + dt : 0; before = P.x;
          got = Math.hypot(P.x - gift.x, P.y - 12 - gift.y) < 14 && P.rewardJump;
        }
        assert.ok(got, `garden ${stage}: from ${Math.round(x - g.levelOriginX(stage))} to the gift ${Math.round(gift.x - x)} px away`);
      }
    }
  }
});

test('all three gifts of a wave hang within a phone screen where the floor leaves room for that', () => {
  for (const world of [3, 7, 11, 15, 17]) {
    const { game: g } = loadGame({ __pictures: true, __scenes: true, __randomSeed: 1 });
    g.resetRogueRun('T', { classId: 'mech', difficulty: 'easy' }); g.rogueRun.seed = 1; g.activeStageLayout = null; g.enterLevel(world, 'local');
    const x = g.P.x, far = Math.max(...g.giftSpots(x, g.surfaceY(x)).map(q => Math.abs(q.x - x)));
    assert.ok(far <= 58, `garden ${world}: a gift hangs ${far} px away`);
  }
});
