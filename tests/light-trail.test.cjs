'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');
const { enter, plantSpots, startTrail, walkTrail } = require('./light-trail-walker.cjs');
const { pair } = require('./light-pair.cjs');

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

test('a gift starts the chase up to the moment the next wave comes, and that leaves time to breathe afterwards', () => {
  for (const [left, then] of [[.5, 8], [15, 15], [9999, 9999]]) {
    const { g } = enter(3); g.gardenPlots.push({ id: 1, x: g.P.x, kind: 3, seed: 5, growth: .5, health: 1, moisture: .8, age: 0, dead: 0, hit: 0, pulse: 0 });
    g.gardenWave = 1; g.dropRaidReward(); const gift = g.runLoot.find(q => q.choiceGroup); gift.choiceArmed = true; g.P.rewardJump = true; g.gardenRaidT = left;
    assert.equal(g.claimRunItem(gift), true); assert.ok(g.rogueRun.firefly, `${left} s before it`); assert.equal(g.gardenRaidT, then);
  }
});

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

// At the highest light of a trail, one frame after it was caught.
function catchTop(room, stage, wave, home) {
  const { g } = room, trail = startTrail(room, stage, wave, home), top = trail.at(-2), f = g.rogueRun.firefly;
  Object.assign(f, { step: trail.length - 2, x: top.x, y: top.y }); g.updateFirefly(0);
  Object.assign(g.P, { x: top.x, y: top.y + 12, vy: -40, grounded: false, platform: null, coyote: 0 });
  g.updateFirefly(dt); g.updateFirefly(dt);
  return { top, soil: g.surfaceY(home) };
}
function fly({ h, g }, goal, seconds = 12) {
  const P = g.P, seen = { sink: 0, high: P.y, time: 0 };
  do {
    const dx = goal() - P.x, axis = Math.abs(dx) < 3 ? 0 : Math.sign(dx);
    h.advance(dt * 1000); g.updatePlayer(dt, { axis, top: 88 }); g.updateFirefly(dt);
    seen.sink = Math.max(seen.sink, P.vy); seen.high = Math.min(seen.high, P.y); seen.time += dt;
  } while (!P.grounded && seen.time < seconds);
  return seen;
}

test('the highest light throws its gardener up, and the lights carry them home through the ledges', () => {
  let flights = 0, home = 0;
  for (const stage of GARDENS) {
    const room = enter(stage), { g } = room, P = g.P;
    for (const at of plantSpots(room, stage, 168)) {
      const { top, soil } = catchTop(room, stage, 3, at), flight = fly(room, () => at);
      flights++; if (!g.rogueRun.firefly && g.rogueRun.fireflyWard) home++;
      assert.ok(flight.sink <= 45.01 || !g.rogueRun.firefly, `garden ${stage}: sinks slowly until the light is home`);
      if (soil - top.y > 60) assert.ok(flight.time > 1.5, `garden ${stage} ${Math.round(at)}: a real flight, ${flight.time.toFixed(1)} s`);
      assert.ok(!P.carried, 'and only one');
    }
  }
  assert.ok(home / flights > .9, `steering home is enough: ${home} of ${flights}`);
});

test('holding down lets go of the lights', () => {
  const stage = 10, room = enter(stage), { g, L } = room, P = g.P;
  // Where a ladder starts under the light, holding down would take that instead.
  const at = plantSpots(room, stage, 72).find(x => { const top = startTrail(room, stage, 3, x).at(-2); return g.surfaceY(x) - top.y > 100 && !L.ladders.some(q => Math.abs(q.x - top.x) < 16); });
  const { soil } = catchTop(room, stage, 3, at);
  g.heldDown = true;
  const drop = fly(room, () => P.x);
  assert.ok(drop.sink > 100 && P.platform && P.y < soil - 60, 'falls back onto a ledge under the light');
  g.heldDown = false;
  Object.assign(P, { y: P.y - 60, vy: 0, grounded: false, platform: null });
  assert.ok(fly(room, () => P.x).sink > 100, 'after landing a fall is a fall again');
});

test('sparks on the way home reward steering and make the plant grow', () => {
  const caught = f => { let n = 0; for (let b = f.got | 0; b; b &= b - 1) n++; return n; };
  let offered = 0, straight = 0, steered = 0;
  for (const stage of GARDENS) {
    const room = enter(stage), { g } = room, P = g.P;
    for (const at of plantSpots(room, stage, 168)) for (const steer of [false, true]) {
      catchTop(room, stage, 3, at);
      const f = g.rogueRun.firefly, sparks = g.lightSparks(f), plant = { id: 1, x: at, kind: 3, seed: 5, growth: .5, health: .7, moisture: .5, age: 0, dead: 0, hit: 0, pulse: 0 };
      for (const q of sparks) assert.ok(q.y < f.y && q.y > f.ny - 52 && Math.abs(q.x - f.home) < 330, `garden ${stage}: along the way`);
      g.gardenPlots.push(plant);
      fly(room, () => (steer && sparks.find(q => !(f.got & q.bit) && q.y > P.y - 20) || { x: at }).x);
      if (steer) { offered += sparks.length; steered += caught(f); } else straight += caught(f);
      if (!g.rogueRun.firefly) assert.ok(Math.abs(plant.growth - .5 - .08 * caught(f)) < 1e-9, 'every spark is worth the same');
    }
  }
  assert.ok(steered / offered > .85, `a steady hand catches them: ${steered} of ${offered}`);
  assert.ok(straight / offered < .5, `flying straight does not: ${straight} of ${offered}`);
});

test('whoever caught the highest light brings it home, a teammate only once they are gone', () => {
  const { ids, room, host, guest, sync, place } = pair(3), dry = { g: host, L: host.stageLayout(), S: enter(3).S };
  const home = plantSpots(dry, 3, 72).find(x => host.surfaceY(x) - startTrail(dry, 3, 3, x).at(-2).y > 80);
  const trail = startTrail(dry, 3, 3, home), top = trail.at(-2), at = q => ({ x: q.x, y: q.y + 12, vx: 0, vy: 0, grounded: false, st: 'free', wet: false, platform: null });
  Object.assign(host.rogueRun.firefly, { step: trail.length - 2, x: top.x, y: top.y });
  Object.assign(host.P, at(top)); sync(); Object.assign(guest.P, at(top));
  guest.updateFirefly(dt); host.updateFirefly(dt); sync(); guest.updateFirefly(dt); host.updateFirefly(dt);
  assert.ok(host.P.carried && host.P.vy < -200);
  assert.ok(guest.P.carried && guest.P.vy < -200, 'a guest beside the light flies as well');
  guest.P.carried = false; Object.assign(guest.P, at({ x: home, y: 0 }));
  guest.rogueRun.firefly.step--; Object.assign(guest.rogueRun.firefly, top); guest.updateFirefly(dt); sync(); Object.assign(guest.P, at({ x: home, y: 0 })); guest.updateFirefly(dt);
  assert.ok(!guest.P.carried && !guest.P.vy, 'one far from it does not');
  assert.equal(host.rogueRun.firefly.by, 1);
  assert.equal(JSON.stringify(guest.lightSparks(guest.rogueRun.firefly)), JSON.stringify(host.lightSparks(host.rogueRun.firefly)));
  place(trail.at(-1));
  host.updateFirefly(dt);
  assert.ok(host.rogueRun.firefly, 'waiting at the plant is not enough');
  sync(); guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  Object.assign(guest.P, at(trail.at(-1))); guest.updateFirefly(dt);
  assert.ok(!guest.rogueRun.firefly && guest.rogueRun.fireflyWard === 1, 'the one who is left finishes it');
});

test("a guest who catches the last light flies home in their own game", () => {
  const { host, guest, sync, place, phone } = pair(5), room = { g: host, L: host.stageLayout() }, home = room.L.guardianSites[0].courtX;
  for (const wave of [1, 2, 3]) {
    const trail = startTrail(room, 5, wave, home), f = host.rogueRun.firefly, open = [...host.openLights(f)], top = open[0] || trail.at(-2);
    if (open.length) open.slice(1).forEach(q => { delete f['x' + q.i]; delete f['y' + q.i]; });
    Object.assign(f, { step: f.count - 2, x: top.x, y: top.y }); sync();
    Object.assign(guest.P, { x: top.x, y: top.y + 12, vx: 0, vy: 0, grounded: false, st: 'free', wet: false, platform: null, carried: false }); phone.tick(1000 / 60);
    place(top); host.updateFirefly(dt); assert.equal(f.step, f.count - 1, `wave ${wave}: the host counts it`); sync();
    const from = guest.P.y; let highest = from, carried = 0;
    for (let i = 0; i < 60; i++) { phone.tick(1000 / 60); highest = Math.min(highest, guest.P.y); carried += guest.P.carried; }
    assert.ok(from - highest > 40 && carried > 30, `wave ${wave}: thrown up ${Math.round(from - highest)} px and carried for ${carried} pictures`);
  }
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
