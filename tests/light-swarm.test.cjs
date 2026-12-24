'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { enter, plantSpots, startTrail } = require('./light-trail-walker.cjs');
const { pair } = require('./light-pair.cjs');
const { follow, DT } = require('./guide-walker.cjs');

const GARDENS = Array.from({ length: 20 }, (_, i) => i + 1);
const plant = x => ({ id: 1, x, kind: 3, seed: 5, growth: .5, health: 1, moisture: .8, age: 0, dead: 0, hit: 0, pulse: 0 });
// The chase after the second wave, with the plant it starts from.
function scatter(room, stage, home) {
  startTrail(room, stage, 2, home);
  room.g.gardenPlots.push(plant(home));
  return room.g.rogueRun.firefly;
}
const under = (g, q, sink = 0) => Object.assign(g.P, { x: q.x, y: q.y + 12 + sink, vx: 0, vy: 0 });
const spots = (g, f) => [...g.openLights(f)].map(q => [q.x, q.y]);

test('after the second wave the slowest gardener gathers every light by the arrow alone and brings the last one home', () => {
  let swarms = 0, all = 0;
  for (const stage of GARDENS) {
    const room = enter(stage), { g } = room, P = g.P;
    for (const home of plantSpots(room, stage, 312)) {
      const f = scatter(room, stage, home), where = `garden ${stage}, plant ${Math.round(home - g.levelOriginX(stage))}`;
      all++; if (!g.openLights(f).length) continue; swarms++;
      const walked = follow(g, () => { g.updateFirefly(DT); const q = g.levelGuideObjective(); return g.openLights(f).length && g.rogueRun.firefly ? { x: q.target.x, y: q.target.y, jump: true } : null; });
      assert.ok(g.rogueRun.firefly === f && f.step === f.count - 1, `${where}: ${f.step} of ${f.count - 1} lights, ${walked}`);
      assert.ok(f.left > 2, `${where}: and there is time left for the way home`);
      under(g, f); g.updateFirefly(DT);
      assert.ok(!g.rogueRun.firefly && g.rogueRun.fireflyWard === 1, `${where}: the shield is won`);
      P.carried = false;
    }
  }
  assert.ok(swarms / all > .9, `nearly every plant has them: ${swarms} of ${all}`);
});

test('the lights hang apart over floors around the plant, within a jump and in the open', () => {
  let raised = 0, swarms = 0;
  for (const stage of GARDENS) {
    const room = enter(stage), { g, L, S } = room;
    for (const home of plantSpots(room, stage, 144)) {
      const f = scatter(room, stage, home), open = [...g.openLights(f)], where = `garden ${stage}, plant ${Math.round(home - g.levelOriginX(stage))}`;
      if (!open.length) continue; swarms++;
      assert.ok(open.length >= 3 && open.length <= 5 && f.count === open.length + 1, `${where}: ${open.length} lights and the way home`);
      if (open.some(q => g.surfaceY(home) - q.y - 36 > 20)) raised++;
      open.forEach((q, i) => {
        const floor = q.y + 36, ledge = S.at(L, q.x, floor, 1);
        assert.ok(ledge || Math.abs(g.bodyFloorY(q.x, floor) - floor) < 1, `${where}: a floor lies under each`);
        assert.ok(Math.abs(q.x - home) <= 160 && (ledge || !g.waterAt(q.x)), `${where}: near the plant and dry`);
        assert.ok(!S.solid(L, q.x, floor - 26, q.x, floor - 26) && !S.landing(L, q.x, floor - 50, q.x, floor - 5), `${where}: nothing is in the way of the jump`);
        open.slice(0, i).concat({ x: home, y: g.surfaceY(home) - 36 }).forEach(p => assert.ok(Math.hypot(q.x - p.x, (q.y - p.y) * 2) >= 44, `${where}: apart`));
      });
      assert.ok(f.limit > 10 && f.limit <= 60, `${where}: ${f.limit} s`);
    }
  }
  assert.ok(raised / swarms > .7, `most of them lead up as well: ${raised} of ${swarms}`);
});

test('the seed decides where the lights hang, for everybody alike', () => {
  const seen = new Set();
  for (const seed of [1, 2, 3, 1]) {
    const room = enter(5, { seed }), home = room.L.guardianSites[0].courtX;
    seen.add(JSON.stringify(spots(room.g, scatter(room, 5, home))));
  }
  assert.equal(seen.size, 3, 'three seeds, three places; the first seed twice the same');
});

test('friends gather the lights together, in any order, also after the host has left', () => {
  const { ids, room, host, guest, sync, place } = pair(5), home = host.stageLayout().guardianSites[0].courtX, f = scatter({ g: host }, 5, home), n = f.count - 1;
  assert.ok(n >= 3);
  sync();
  assert.deepEqual(spots(guest, guest.rogueRun.firefly), spots(host, f), 'both see the same lights');
  // The friend takes the last one, the host the first.
  const lights = [...host.openLights(f)], theirs = lights.at(-1), away = { x: home, y: host.surfaceY(home) + 200 };
  Object.assign(host.P, away); place(theirs);
  host.updateFirefly(DT);
  assert.deepEqual(spots(host, f), lights.slice(0, -1).map(q => [q.x, q.y]), 'only the light a friend stands at is gone');
  assert.deepEqual([f.step, f.by], [1, 2]);
  place(away); under(host, lights[0]); host.updateFirefly(DT);
  assert.deepEqual([f.step, f.by], [2, 1]);
  sync();
  assert.deepEqual(spots(guest, guest.rogueRun.firefly), spots(host, f));
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  Object.assign(guest.P, away); guest.updateFirefly(DT);
  for (const q of [...guest.openLights(guest.rogueRun.firefly)].reverse()) { under(guest, q); guest.updateFirefly(DT); }
  const last = guest.rogueRun.firefly;
  assert.deepEqual([last.step, last.x, last.y], [n, home, guest.surfaceY(home) - 14], 'then only the way home is left');
  under(guest, last); guest.updateFirefly(DT);
  assert.ok(!guest.rogueRun.firefly && guest.rogueRun.fireflyWard === 1);
});

test('the light caught last throws its gardener up, whichever it is', () => {
  for (const order of [q => q, q => q.reverse()]) {
    const room = enter(5), { g } = room, P = g.P, f = scatter(room, 5, room.L.guardianSites[0].courtX);
    g.updateFirefly(0);
    const lights = order([...g.openLights(f)]);
    lights.forEach((q, i) => {
      under(g, q); Object.assign(P, { grounded: false, platform: null, coyote: 0, vy: -40 });
      g.updateFirefly(DT); g.updateFirefly(DT);
      assert.equal(!!P.carried, i === lights.length - 1, `light ${i + 1} of ${lights.length}`);
    });
    assert.ok(P.vy < -150);
    assert.deepEqual([f.nx, f.ny], [lights.at(-1).x, lights.at(-1).y], 'the flight home starts there');
  }
});

test('when time runs out the lights just go, and nothing is lost', () => {
  const room = enter(7), { g } = room, f = scatter(room, 7, room.L.guardianSites[0].courtX), before = JSON.stringify([g.gardenPlots, g.gardenSeeds, g.gardenWave, g.runLoot]);
  const first = g.openLights(f)[0]; under(g, first); g.updateFirefly(DT);
  assert.ok(f.step === 1 && f.left < f.limit && f.limit > 10, 'one clock for all of them, not a new one for each');
  Object.assign(g.P, { x: f.home, y: g.surfaceY(f.home) }); f.left = DT / 2;
  g.updateFirefly(DT);
  assert.ok(!g.rogueRun.firefly && !g.rogueRun.fireflyWard);
  assert.equal(JSON.stringify([g.gardenPlots, g.gardenSeeds, g.gardenWave, g.runLoot]), before);
});

test('where fewer than three fit, the second chase is a trail like the others', () => {
  const room = enter(9), { g } = room, few = plantSpots(room, 9, 6).find(home => !g.openLights(scatter(room, 9, home)).length);
  if (few !== undefined) {
    const f = scatter(room, 9, few);
    assert.ok(!f.swarm && f.count >= 1 && f.count === g.fireflyTrail(f).length);
  }
  for (const wave of [1, 3]) { startTrail(room, 9, wave, room.L.guardianSites[0].courtX); assert.equal(g.openLights(g.rogueRun.firefly).length, 0, `wave ${wave} keeps its trail`); }
});

test('a trail is worked out once and kept for all its lights', () => {
  const room = enter(5), { g } = room, home = room.L.guardianSites[0].courtX, trail = startTrail(room, 5, 1, home), f = g.rogueRun.firefly;
  under(g, trail[0]); g.updateFirefly(DT);
  assert.ok(f.step === 1 && g.fireflyTrail(f) === trail);
  assert.ok(startTrail(room, 5, 3, home) !== trail && startTrail(room, 5, 1, home + 40) !== trail, 'another wave or plant has its own');
});

test('the label counts them, says when to jump and turns amber near the end', () => {
  const room = enter(5), { g } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), n = f.count - 1, say = () => g.levelGuideObjective();
  g.IW = 130; for (let i = 0; i < 400; i++) g.growGuideMap();
  assert.equal(say().text, 'LIGHTS FOR A SHIELD');
  f.left = f.limit - 3; assert.equal(say().text, `CATCH THEM ALL  0/${n}`);
  const q = g.openLights(f)[0]; Object.assign(g.P, { x: q.x, y: q.y + 36 }); g.tSec += 1; g.growGuideMap();
  assert.equal(say().text, `JUMP FOR IT  0/${n}`); assert.deepEqual([say().target.x, say().target.y], [q.x, q.y], 'the nearest one');
  under(g, q); g.updateFirefly(DT); Object.assign(g.P, { x: f.home, y: g.surfaceY(f.home) }); g.tSec += 1; g.growGuideMap();
  assert.equal(say().text, `CATCH THEM ALL  1/${n}`); const calm = say().ink;
  f.left = 3.5; assert.notEqual(say().ink, calm);
  while (g.openLights(f).length) { under(g, g.openLights(f)[0]); g.updateFirefly(DT); }
  assert.equal(say().text, `BRING IT HOME  ${n}/${n}`);
  for (const text of ['LIGHTS FOR A SHIELD', 'CATCH THEM ALL  5/5', 'JUMP FOR IT  5/5', 'BRING IT HOME  5/5']) assert.ok(text.length <= 19, `${text} fits one line of a phone`);
});

test('each light beyond the screen glints at its edge, below the label', () => {
  const room = enter(5), { g } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), drawn = [];
  Object.assign(g, { IW: 130, IH: 173, camX: f.home - 65, camY: g.surfaceY(f.home) - 120, ctx: { fillRect(x, y, w, h) { drawn.push([x, y, w, h, this.fillStyle]); }, beginPath() {}, arc() {}, fill() {}, save() {}, restore() {} } });
  g.drawFireflies(0);
  const off = [...g.openLights(f)].filter(q => q.x < g.camX + 3 || q.x > g.camX + 126 || q.y < g.camY + 32 || q.y > g.camY + 165), glints = drawn.filter(q => q[2] === 3 && q[3] === 3 && q[4] === '#f5d25a');
  assert.ok(off.length >= 2, 'some hang beyond a phone screen');
  assert.equal(glints.length, off.length);
  glints.forEach(q => assert.ok(q[0] >= 2 && q[0] + 3 <= 130 && q[1] >= 31 && q[1] + 3 <= 173, `inside the picture: ${q}`));
});
