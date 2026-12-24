'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { enter, plantSpots, startTrail } = require('./light-trail-walker.cjs');
const { pair } = require('./light-pair.cjs');
const { follow, DT } = require('./guide-walker.cjs');
const { fakeAudio } = require('./game-harness.cjs');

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
  assert.ok(swarms / all > .85, `nearly every plant has them: ${swarms} of ${all}`);
});

test('whichever light is caught last, there is time to walk home from it', () => {
  let walks = 0; const late = [];
  for (const stage of GARDENS) {
    const room = enter(stage), { g, L, S } = room, P = g.P;
    for (const home of plantSpots(room, stage, 312)) {
      const f = scatter(room, stage, home), y = g.surfaceY(home);
      for (const q of [...g.openLights(f)]) {
        const ledge = S.at(L, q.x, q.y + 36, 1), time = 3 + (Math.abs(q.x - home) + Math.abs(q.y - y + 14)) / 30;
        Object.assign(P, { x: q.x, y: q.y + 36, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: ledge && ledge.id, ladderId: null, ladderRegrab: 0 }); g.tSec += 1; walks++;
        const took = follow(g, { x: home, y });
        if (!(took <= time)) late.push(`garden ${stage}, plant ${Math.round(home - g.levelOriginX(stage))}, light ${Math.round(q.x - home)},${Math.round(q.y - y)}: ${took} of ${time.toFixed(1)} s`);
      }
    }
  }
  assert.deepEqual(late, [], `${walks} ways home`);
});

test('the clock counts from the gift, wherever it was taken', () => {
  for (const [stage, side] of [[8, 600], [8, 400], [17, -500], [3, 700], [6, 400], [10, -500]]) {
    const room = enter(stage), { g, L, S } = room, home = L.guardianSites[0].courtX, near = plantSpots(room, stage, 8).reduce((a, b) => Math.abs(b - home - side) < Math.abs(a - home - side) ? b : a);
    startTrail(room, stage, 2, home); g.gardenPlots.push(plant(home));
    const f = g.rogueRun.firefly = { world: stage, wave: 2, home, step: 0, x: near, y: g.surfaceY(near) - 38 }, where = `garden ${stage}, gift ${Math.round(near - home)} px from the plant`;
    g.lightFirefly(f); Object.assign(g.P, { x: near, y: g.surfaceY(near), vx: 0, vy: 0, grounded: true, st: 'free', platform: null }); g.tSec += 1;
    const swarm = !!f.swarm;
    const walked = follow(g, () => { g.updateFirefly(DT); const q = g.rogueRun.firefly && g.levelGuideObjective(); return q && f.step < f.count - 1 ? { x: q.target.x, y: q.target.y, jump: true } : null; });
    assert.ok(g.rogueRun.firefly === f && f.step === f.count - 1, `${where}: ${f.step} of ${f.count - 1} lights${swarm ? '' : ' of a trail'}, ${walked} of ${f.limit} s`);
  }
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
        assert.ok(!(L.ladders || []).some(l => Math.abs(l.x - q.x) <= 8 && floor > l.top && floor - 30 < l.bottom), `${where}: and Up is a jump there, not a ladder`);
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

test('the flight home never sinks past the plant into a pit, whichever light is the last', () => {
  // Beside each of these plants a deep pit opens, a ledge ends right above it, or the way home takes nearly all the time.
  let flights = 0;
  for (const [stage, off] of [[5, -168], [5, 72], [10, -776], [12, -350], [12, 658], [15, 115], [18, 326], [19, 387]]) {
    const room = enter(stage), { g, S, L } = room, P = g.P, o = g.levelOriginX(stage), n = g.openLights(scatter(room, stage, o + off)).length;
    for (let i = 0; i < n; i++) {
      const f = scatter(room, stage, o + off), lights = [...g.openLights(f)], last = lights[i], where = `garden ${stage}, plant ${off}, light ${Math.round(last.x - o)},${Math.round(last.y + 36)}`; g.rogueRun.fireflyWard = 0; flights++;
      for (const q of lights) if (q !== last) { under(g, q); g.updateFirefly(DT); }
      const ledge = S.at(L, last.x, last.y + 36, 3); Object.assign(P, { x: last.x, y: ledge ? ledge.y : last.y + 36, vx: 0, vy: 0, grounded: true, st: 'free', platform: ledge && ledge.id, carried: false }); g.tSec += 1;
      let low = -Infinity; const walked = follow(g, () => { g.updateFirefly(DT); const q = g.rogueRun.firefly; if (P.carried) low = Math.max(low, P.y); return q ? { x: q.x, y: q.y, jump: true } : null; });
      assert.ok(g.rogueRun.fireflyWard === 1, `${where}: home in time, ${walked}, at worst ${Math.round(low - g.surfaceY(o + off))} px below the plant`);
    }
  }
  assert.ok(flights > 24, `${flights} flights`);
});

test('the arrow brings the last light down to the soil of its plant, and up on foot where no flight reaches', () => {
  // A ledge hangs 15 px above these plants. Whoever stands on it is close by, but the light belongs further down.
  for (const [stage, off] of [[6, 60], [11, -36]]) {
    const room = enter(stage), { g, S, L } = room, P = g.P, home = g.levelOriginX(stage) + off, soil = g.surfaceY(home); startTrail(room, stage, 1, home); g.gardenPlots.push(plant(home));
    const f = g.rogueRun.firefly, ledge = S.landing(L, home, soil - 30, home, soil - 6); while (f.step < f.count - 1) { f.step++; g.lightFirefly(f); }
    Object.assign(P, { x: home, y: ledge.y, platform: ledge.id }); g.tSec += 1; g.rogueRun.fireflyWard = 0;
    const walked = follow(g, () => { g.updateFirefly(DT); return g.rogueRun.firefly ? g.levelGuideObjective().target : null; });
    assert.ok(g.rogueRun.fireflyWard === 1, `garden ${stage}: ${walked}`);
  }
  // This plant stands on top of a tower, 161 px above the light.
  const room = enter(17), { g, S, L } = room, P = g.P, o = g.levelOriginX(17), f = scatter(room, 17, o + 108), lights = [...g.openLights(f)], last = lights.reduce((a, b) => b.y > a.y ? b : a);
  for (const q of lights) if (q !== last) { under(g, q); g.updateFirefly(DT); }
  const ledge = S.at(L, last.x, last.y + 36, 3); Object.assign(P, { x: last.x, y: ledge.y, platform: ledge.id }); g.tSec += 1; g.growGuideMap(); P.y -= 24; Object.assign(P, { grounded: false, platform: null }); g.updateFirefly(DT); g.updateFirefly(DT);
  assert.ok(P.carried && g.lightsCarry());
  const q = g.levelGuideObjective(), step = g.guideWay(q.target.x, q.target.y).first; g.camX = Math.round(step.x) - 120; g.camY = Math.round(P.y) - 90; const arrow = g.guideArrow(q, 15);
  assert.ok(step.ladder && arrow.dir === 'up' && Math.abs(arrow.x + 2 - 120) <= 1, `the arrow stands at the ladder: ${JSON.stringify(arrow)}`);
});

test('a friend hears and sees every catch, also two at once', () => {
  const { host, guest, sync, phone } = pair(5), tones = [], f = scatter({ g: host }, 5, host.stageLayout().guardianSites[0].courtX);
  phone.window.AudioContext = fakeAudio(tones); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft');
  sync(); phone.tick(1000 / 60); tones.length = 0; guest.parts.length = 0;
  const caught = [...host.openLights(f)].slice(-2);
  for (const q of caught) { under(host, q); host.updateFirefly(DT); }
  sync(); phone.tick(1000 / 60);
  assert.deepEqual(tones.filter(q => [659, 784, 880].includes(q)), [659, 784]);
  for (const q of caught) assert.ok(guest.parts.filter(p => Math.hypot(p.x - q.x, p.y - q.y) < 3).length >= 10, 'and sees each of them burst where it hung');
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
  g.rogueRun.seed++; assert.ok(startTrail(room, 5, 1, home) !== trail, 'and so has another run');
});

test('the label counts them, says when to jump and turns amber near the end', () => {
  const room = enter(5), { g } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), n = f.count - 1, say = () => g.levelGuideObjective();
  g.IW = 130; for (let i = 0; i < 400; i++) g.growGuideMap();
  assert.equal(say().text, 'LIGHTS FOR A SHIELD');
  f.left = f.limit - 3; assert.equal(say().text, `CATCH THEM ALL  0/${n}`);
  const q = g.openLights(f)[0]; Object.assign(g.P, { x: q.x, y: q.y + 36 }); g.tSec += 1; g.growGuideMap();
  assert.equal(say().text, `JUMP FOR IT  0/${n}`); assert.deepEqual([say().target.x, say().target.y], [q.x, q.y], 'the nearest one');
  g.P.y = q.y - 12; assert.equal(say().text, `CATCH THEM ALL  0/${n}`, 'no jump reaches a light below the feet');
  under(g, q); g.updateFirefly(DT); Object.assign(g.P, { x: f.home, y: g.surfaceY(f.home) }); g.tSec += 1; g.growGuideMap();
  assert.equal(say().text, `CATCH THEM ALL  1/${n}`); const calm = say().ink;
  f.left = 3.5; assert.notEqual(say().ink, calm);
  while (g.openLights(f).length) { under(g, g.openLights(f)[0]); g.updateFirefly(DT); }
  assert.equal(say().text, `BRING IT HOME  ${n}/${n}`);
  for (const text of ['LIGHTS FOR A SHIELD', 'CATCH THEM ALL  5/5', 'JUMP FOR IT  5/5', 'BRING IT HOME  5/5']) assert.ok(text.length <= 19, `${text} fits one line of a phone`);
});

test('the arrow leads to the light that is nearest on foot, not as the crow flies', () => {
  let other = 0, all = 0;
  for (const stage of [2, 5, 8, 12, 19]) {
    const room = enter(stage), { g } = room;
    for (const home of plantSpots(room, stage, 144)) {
      const f = scatter(room, stage, home), open = [...g.openLights(f)]; if (!open.length) continue;
      g.tSec += 1; g.growGuideMap(); g.guideMap.light = null; all++;
      const cost = q => g.guideWay(q.x, q.y).cost, best = open.reduce((a, b) => cost(b) < cost(a) ? b : a), to = g.nearestLight(open);
      assert.equal(cost(to), cost(best));
      if (open.some(q => Math.hypot(q.x - g.P.x, q.y - g.P.y) < Math.hypot(best.x - g.P.x, best.y - g.P.y))) other++;
    }
  }
  assert.ok(other > 3, `the two differ at ${other} of ${all} plants`);
});

test('the arrow keeps to its light until another is far nearer, also for someone who turns late', () => {
  // The ways up and down differ: half way to one light the other was nearer, and half way back the first one again.
  for (const [stage, seed, off] of [[17, 2, 48], [20, 2, -572]]) {
    const room = enter(stage, { seed }), { g } = room, f = scatter(room, stage, g.levelOriginX(stage) + off), named = []; let caught = 0, turns = 0;
    const walked = follow(g, () => {
      g.updateFirefly(DT); if (!g.rogueRun.firefly || !g.openLights(f).length) return null;
      const open = [...g.openLights(f)], q = g.levelGuideObjective().target;
      if (named.length && named.at(-1) !== q.i && f.step === caught) turns++; caught = f.step; named.push(q.i);
      const late = open.find(p => p.i === named.at(-36)) || q; return { x: late.x, y: late.y, jump: true };
    }, 88);
    assert.ok(g.rogueRun.firefly === f && f.step === f.count - 1, `garden ${stage}: ${f.step} of ${f.count - 1} lights, ${walked}`);
    assert.ok(turns <= 1, `garden ${stage}: the arrow turned round ${turns} times without a catch`);
  }
  const room = enter(1), { g } = room, open = [...g.openLights(scatter(room, 1, room.L.guardianSites[1].courtX))];
  for (const q of [open[0], open.at(-1), open[0]]) { Object.assign(g.P, { x: q.x, y: q.y + 36, grounded: true, platform: null }); g.tSec += 1; g.growGuideMap(); assert.equal(g.nearestLight(open), q, 'right under another light it takes that one'); }
});

test('what has been caught circles whoever caught it', () => {
  const room = enter(5), { g } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), drawn = [];
  Object.assign(g, { IW: 130, IH: 173, camX: f.home - 65, camY: g.surfaceY(f.home) - 120, ctx: { fillRect(x, y, w, h) { drawn.push([x, y, w, h, this.fillStyle]); }, beginPath() {}, arc() {}, fill() {}, save() {}, restore() {}, drawImage() {} } });
  const near = () => { drawn.length = 0; g.drawFireflies(0); return drawn.filter(q => q[2] === 2 && q[3] === 2 && q[4] === '#fbf4cf' && Math.abs(q[0] + 1 - g.P.x + g.camX) <= 15 && Math.abs(q[1] + 13 - g.P.y + g.camY) <= 11).length; };
  for (let i = 1; i <= 2; i++) { under(g, g.openLights(f)[0]); g.updateFirefly(DT); assert.equal(near(), i, `${i} caught`); }
});

test('each light out of sight glints at the edge of the picture, below the label, however many boons push that down', () => {
  const room = enter(5), { g, h } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), drawn = [], home = g.surfaceY(f.home);
  Object.assign(g, { IW: 130, IH: 173, camX: f.home - 65, ctx: { fillRect(x, y, w, h) { drawn.push([x, y, w, h, this.fillStyle]); }, beginPath() {}, arc() {}, fill() {}, save() {}, restore() {}, drawImage() {} } });
  h.window.document.getElementById('perkMenu').getBoundingClientRect = () => ({ left: 200, top: 400, width: 500, height: 130 });
  let behind = 0, plain = 0; f.left = f.limit - 3;
  for (const boons of [0, 9, 17]) {
    g.rogueRun.perks = Object.fromEntries(h.window.MaxBuilds.perks.filter(q => q.id !== 'robot').slice(0, boons).map(q => [q.id, 1]));
    g.rogueRun.choice = boons ? [{ id: 'sap' }] : null; // All of them show only while one is chosen, from cards at the bottom.
    g.camY = home - 120; g.beginGuideLabels(); g.drawRunHud(); const label = g.guideLabelQueue[0].box, low = label.y + label.h + 2; g.flushGuideLabels();
    assert.equal(label.y, 15 + 11 * Math.max(0, Math.ceil(boons / 8) - 1), `${boons} boons`);
    for (let up = 60; up < 220; up += 4) {
      g.camY = home - up; drawn.length = 0; g.drawFireflies(0);
      const glints = drawn.filter(q => q[2] === 3 && q[3] === 3 && q[4] === '#f5d25a');
      const hidden = [...g.openLights(f)].filter(q => { const x = Math.round(q.x - g.camX), y = Math.round(q.y - g.camY); if (y > label.y && y < low) behind++; if (y >= 0 && y < label.y - 3 && x > 3 && x < 126) plain++; return x < 3 || x > 126 || y < 0 || y > 165 || y > label.y - 3 && y < low + 4; });
      assert.equal(glints.length, hidden.length, `${boons} boons, picture ${up} px up: one mark for each light out of sight, none for the others`);
      glints.forEach(q => assert.ok(q[0] >= 2 && q[0] + 3 <= 130 && q[1] >= low && q[1] + 3 <= 173, `inside the picture and below the label: ${q}`));
    }
  }
  assert.ok(behind > 3 && plain > 3, `${behind} behind the label, ${plain} above it`);
});

test('a chase keeps its label, count and clock while boon cards are open', () => {
  const room = enter(5), { g, h } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), n = f.count - 1; g.camX = Math.round(g.P.x) - 120; g.camY = Math.round(g.P.y) - 90;
  const words = () => { g.beginGuideLabels(); g.drawRunHud(); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); return text; };
  f.left = f.limit - 3; g.rogueRun.choice = ['sap', 'blast', 'growth'];
  const cards = h.window.document.getElementById('perkMenu'); // four screen pixels to one of the picture
  cards.getBoundingClientRect = () => ({ left: 0, top: 400, width: 960, height: 130 }); assert.deepEqual(words(), [`CATCH THEM ALL  0/${n}`]);
  // Cards that fill the top push the label below them, and the arrow further down still.
  cards.getBoundingClientRect = () => ({ left: 0, top: 0, width: 960, height: 240 }); assert.deepEqual(words(), [`CATCH THEM ALL  0/${n}`]);
  const up = g.guideArrow({ ...g.levelGuideObjective(), target: { x: g.P.x, y: g.P.y - 400 } }, 15); assert.ok(up.y >= 60 + 17, JSON.stringify(up));
  g.rogueRun.firefly = null; assert.deepEqual(words(), [], 'other words still wait until a boon is chosen');
});

test('no altar puts its word over a light while they hang', () => {
  const room = enter(5), { g } = room, f = scatter(room, 5, room.L.guardianSites[0].courtX), light = g.openLights(f)[0], words = () => { g.beginGuideLabels(); g.drawRunExploration(0); const text = [...g.guideLabelQueue].map(q => q.text); g.flushGuideLabels(); return text; };
  Object.assign(g.P, { x: light.x, y: light.y + 36 }); g.camX = Math.round(light.x) - 120; g.camY = Math.round(light.y) - 60; Object.assign(g.runEncounters[0], { x: light.x, y: light.y + 36, cost: 1, done: false, locked: false, active: false, floor: null });
  assert.ok(!words().includes('TRIAL')); g.rogueRun.firefly = null; assert.ok(words().includes('TRIAL'), words().join());
});

test('the words for a gift stay clear of the label at the top, also in a jump on a phone held sideways', () => {
  for (const [IW, IH, text] of [[173, 130, 'Jump higher'], [130, 173, 'Stronger attacks']]) {
    const room = enter(5), { g, h } = room; scatter(room, 5, room.L.guardianSites[0].courtX); h.tick(16);
    h.images.filter(q => /font-5x7/.test(q.src)).forEach(q => Object.assign(q, { complete: true, naturalWidth: 96 })); Object.assign(g, { IW, IH, ANCHOR: Math.round(IH * (IH > IW ? .673 : .7)) });
    const boxes = [], ctx = g.ctx; g.ctx = new Proxy(ctx, { get: (q, key) => key === 'fillRect' ? (x, y, w, h) => boxes.push({ ink: q.fillStyle, x, y, w, h }) : typeof q[key] === 'function' ? q[key].bind(q) : q[key], set: (q, key, value) => { q[key] = value; return true; } });
    const floor = g.P.y, camY = Math.round(floor) - g.ANCHOR;
    for (let up = 0; up <= 60; up += 4) {
      g.pickupNotice = { type: 'feathers', count: 1, text, life: 2 }; Object.assign(g.P, { y: floor - up, vy: 0, grounded: false, platform: null }); g.camY = camY; boxes.length = 0; h.tick(1);
      const notice = boxes.find(q => q.ink === 'rgba(12,20,22,.85)'), label = boxes.find(q => q.ink === 'rgba(5,12,15,.86)');
      assert.ok(notice && label, `${boxes.length} boxes`);
      assert.ok(notice.y >= label.y + label.h + 2 || notice.y + notice.h <= label.y, `${IW}x${IH}, ${up} px up: rows ${notice.y} to ${notice.y + notice.h} behind the label at ${label.y} to ${label.y + label.h}`);
      assert.ok(notice.y + notice.h <= Math.round(g.P.y - g.camY) - 14 || up > 24, `${up} px up: above the feet, ${notice.y + notice.h}`);
    }
  }
});
