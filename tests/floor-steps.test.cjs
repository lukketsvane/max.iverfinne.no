'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const dt = 1 / 60;

function enter(stage, classId) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('test', { classId });
  g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null; g.started = false;
  return { h, g, L: g.stageLayout(), S: h.window.MaxStageLayout };
}

// Neighbouring ledges whose tops differ by 1–6 px, walked from the lower one onto the higher one.
function smallSteps({ g, L, S }) {
  const found = [], ps = L.platforms.filter(p => p.id !== 'base' && !/^room/.test(p.id));
  for (const from of ps) for (const to of ps) for (const dir of [1, -1]) {
    const rise = from.y - to.y, gap = dir > 0 ? to.x - (from.x + from.w) : from.x - (to.x + to.w);
    if (from === to || to.solid || rise < 1 || rise > 6 || gap > 5 || gap < -4) continue;
    const edge = dir > 0 ? from.x + from.w : from.x, x = edge - dir * Math.min(10, from.w / 2);
    if (S.solid(L, x, from.y, x, from.y) || S.solid(L, edge + dir * 8, to.y, edge + dir * 8, to.y) || from.y > g.surfaceY(x) - 4) continue;
    found.push({ from, to, dir, edge, x });
  }
  return found;
}

test('a painted floor that rises a few pixels carries every walking gardener onward', () => {
  const steps = { 2: 0, 3: 0, 4: 0, 7: 0, 8: 0, 10: 0, 12: 0 };
  for (const classId of ['mech', 'herbalist', 'runner']) for (const stage of Object.keys(steps).map(Number)) {
    const room = enter(stage, classId), { h, g } = room;
    for (const { from, to, dir, edge, x } of smallSteps(room)) {
      Object.assign(g.P, { x, y: from.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: from.id });
      const where = `garden ${stage}, ${classId}: ${from.id} to ${to.id}`;
      for (let t = 0; t < .7 && dir * (g.P.x - edge) < Math.min(12, to.w / 2); t += dt) {
        h.advance(dt * 1000); g.updatePlayer(dt, { axis: dir, top: 48 });
        assert.ok(g.P.y <= from.y + 1e-6, `${where} drops the gardener through the floor`);
      }
      assert.ok(g.P.grounded && g.P.y <= to.y + 1e-6, `${where} leaves the gardener on the higher ledge`);
      steps[stage]++;
    }
  }
  for (const [stage, count] of Object.entries(steps)) assert.ok(count > 0, `garden ${stage} still has a floor that rises in small steps`);
});

test('a low bank or block is walked up without a jump, by every class', () => {
  let count = 0; const high = new Set();
  for (const classId of ['mech', 'bulwark', 'herbalist', 'runner', 'polge']) for (const stage of [2, 3, 4, 5, 10, 12, 13, 17, 18, 19]) {
    const { h, g, L, S } = enter(stage, classId), free = (x, y) => !S.solid(L, x, y, x, y);
    for (const p of L.platforms.filter(p => p.solid)) for (const dir of [1, -1]) {
      const edge = dir > 0 ? p.x : p.x + p.w, x = edge - dir * 10, soil = g.bodyFloorY(x, p.y), ledge = S.landing(L, x, p.y, x, soil), y = ledge ? ledge.y : soil, rise = y - p.y;
      if (rise <= 6 || rise > 10 || !free(x, y) || !free(edge + dir * 3, p.y) || !free(edge - dir * 5, y)) continue;
      Object.assign(g.P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: ledge ? ledge.id : null });
      for (let t = 0; t < 1 && dir * (g.P.x - edge) < 2; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: dir, top: 48 }); }
      assert.ok(dir * (g.P.x - edge) >= 2 && g.P.y <= p.y + 1e-6, `garden ${stage}, ${classId}: the ${rise.toFixed(0)} px high ${p.id} stops a walker`); count++; high.add(Math.round(rise));
    }
  }
  assert.ok(count >= 100 && high.has(9), `${count} banks`);
});

// Painted stairs: two ledges whose ends meet, one 7–14 px higher than the other. Painted treads often overlap a little, narrow ones a lot.
function stairs({ L, S, g }) {
  const found = [], ps = L.platforms.filter(p => !p.solid);
  for (const low of ps) for (const high of ps) for (const dir of [1, -1]) {
    const rise = low.y - high.y, gap = dir > 0 ? high.x - (low.x + low.w) : low.x - (high.x + high.w), edge = dir > 0 ? low.x + low.w : low.x;
    const tread = Math.min(low.w, high.w) <= 24 && (dir > 0 ? high.x + high.w > edge + 4 && low.x < high.x - 4 : high.x < edge - 4 && low.x + low.w > high.x + high.w + 4);
    if (rise >= 7 && rise <= 14 && gap <= 3 && (gap >= -4 || tread) && !S.solid(L, edge - dir * 6, low.y, edge + dir * 6, high.y) && low.y < g.surfaceY(edge) - 4) found.push({ low, high, dir, edge });
  }
  return found;
}

test('painted stairs are walked up and down, without a fall', () => {
  let count = 0;
  for (const classId of ['mech', 'bulwark', 'herbalist', 'runner', 'polge']) for (const stage of [3, 7, 8, 9, 10, 12, 13, 15, 17, 18, 19]) {
    const room = enter(stage, classId), { h, g, L } = room, all = stairs(room);
    assert.ok(all.length, `garden ${stage} has painted stairs`);
    for (const { low, high, dir, edge } of all) for (const up of [true, false]) for (const top of [48, 88]) {
      const from = up ? low : high, to = up ? high : low, way = up ? dir : -dir, where = `garden ${stage}, ${classId}: ${from.id} ${up ? 'up' : 'down'} to ${to.id} at ${top}`;
      Object.assign(g.P, { x: edge - way * Math.min(10, from.w / 2), y: from.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: from.id });
      for (let t = 0; t < .6 && g.P.platform === from.id; t += dt) {
        h.advance(dt * 1000); g.updatePlayer(dt, { axis: way, top });
        assert.ok(g.P.grounded, `${where} leaves the ground`);
      }
      // Several floors may meet here: up comes first, then the smaller step.
      const next = L.platforms.find(p => p.id === g.P.platform), step = from.y - next.y; count++;
      assert.ok(g.P.y === next.y && step !== 0 && Math.abs(step) <= 14 && (step > 0 || !up) && (step > 0 !== up || Math.abs(step) <= Math.abs(from.y - to.y)), `${where} arrives on ${next.id}`);
    }
  }
  assert.ok(count > 1000);
});

test("Rattus' charge along the floor follows every rise that carries a walking gardener", () => {
  let count = 0;
  for (const stage of [2, 3, 4, 7, 8, 9, 10, 12, 13, 15, 17, 18, 19]) {
    const room = enter(stage, 'runner'), { h, g } = room, q = g.wrestlerState();
    const rises = smallSteps(room).concat(room.L.ground && room.L.ground.steps ? stairs(room).map(s => ({ from: s.low, to: s.high, dir: s.dir, edge: s.edge })) : []);
    for (const { from, to, dir, edge } of rises) {
      const x = edge - dir * Math.min(10, from.w / 2), where = `garden ${stage}: ${from.id} to ${to.id}`;
      Object.assign(g.P, { x, y: from.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: from.id, utilityCool: 0 });
      Object.assign(q, { momentum: 100, utilityCool: 0, drivePhase: 0, driveRecoveryT: 0 });
      g.floatKrek.length = g.gardenPlots.length = g.runHazards.length = 0;
      const aim = { x: x + dir * 80, y: from.y - 12 }, tag = ++count;
      assert.ok(g.rattusDrivingStartWorld(aim, tag), `${where}: the charge starts`); h.advance(600); assert.ok(g.rattusDrivingReleaseWorld(aim, tag), where);
      // Beside the edge of a painted room its wall stops everybody 9 px inside the picture.
      const end = room.L.scene ? dir * ((dir > 0 ? room.L.bounds.x1 : room.L.bounds.x0) - edge) - 9 : 12, over = () => dir * (g.P.x - edge) >= Math.min(12, to.w / 2, end);
      for (let t = 0; t < 1 && !over(); t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: 0, top: 48 }); g.updateRattusCombat(dt); }
      assert.ok(over() && g.P.y <= to.y + 1e-6, `${where} drops the charge through the floor`);
      assert.ok(q.driveTravel <= 80 + 1e-6, where);
    }
  }
  assert.ok(count > 100, `${count} rises`);
});

test("Rattus' charge goes on over every small rise of the ground that a running gardener takes", () => {
  let count = 0;
  for (const stage of [5, 7, 8, 10, 12, 13, 17, 19]) {
    const { h, g, L, S } = enter(stage, 'runner'), q = g.wrestlerState(), floor = x => g.bodyFloorY(x, 9999);
    for (let x = Math.ceil(L.bounds.x0) + 30; x < L.bounds.x1 - 30; x++) for (const dir of [1, -1]) {
      const rise = floor(x) - floor(x + dir), from = x - dir * 8; if (rise < 1 || rise > 6 || S.solid(L, from, floor(from), from, floor(from))) continue;
      const past = charge => {
        Object.assign(g.P, { x: from, y: floor(from), vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: null, utilityCool: 0 });
        Object.assign(q, { momentum: 100, utilityCool: 0, drivePhase: 0, driveRecoveryT: 0 }); g.floatKrek.length = g.gardenPlots.length = g.runHazards.length = 0;
        const aim = { x: from + dir * 80, y: g.P.y - 12 }, tag = ++count;
        if (charge) { if (!g.rattusDrivingStartWorld(aim, tag)) return NaN; h.advance(600); assert.ok(g.rattusDrivingReleaseWorld(aim, tag)); }
        for (let t = 0; t < .5; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: charge ? 0 : dir, top: 88 }); g.updateRattusCombat(dt); }
        return g.P.wet ? NaN : dir * (g.P.x - x);
      };
      // Where water or a wall stops a runner, it may stop the charge.
      const run = past(false); if (!(run >= 16)) continue;
      const drive = past(true); assert.ok(!(drive < 16), `garden ${stage}, x ${Math.round(x - g.levelOriginX(stage))}, ${rise.toFixed(1)} px up: a runner gets ${run.toFixed(0)} px past it, the charge ${drive.toFixed(0)}`);
    }
  }
  assert.ok(count > 100, `${count} rises`);
});

// Starts Rattus at x on the floor given; returns how far they get to that side, as a runner or in a charge.
let casts = 0;
function rush({ h, g }, x, y, id, dir, charge) {
  const q = g.wrestlerState(), aim = { x: x + dir * 80, y: y - 12 }; let top = y, low = y;
  Object.assign(g.P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: id, utilityCool: 0, face: dir });
  Object.assign(q, { momentum: 100, utilityCool: 0, drivePhase: 0, driveRecoveryT: 0 }); g.floatKrek.length = g.gardenPlots.length = g.runHazards.length = 0;
  if (charge) { assert.ok(g.rattusDrivingStartWorld(aim, ++casts)); h.advance(600); assert.ok(g.rattusDrivingReleaseWorld(aim, casts)); }
  for (let t = 0; t < (charge ? .5 : .75); t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: charge ? 0 : dir, top: 110 }); if (charge) g.updateRattusCombat(dt); top = Math.min(top, g.P.y); low = Math.max(low, g.P.y); if (g.P.wet) return null; }
  return { far: dir * (g.P.x - x), up: y - top, down: low - y };
}

test("no low edge stops Rattus' charge where a running gardener goes on, neither up nor down", () => {
  let count = 0;
  for (const stage of [4, 5, 7, 9, 12, 13, 15, 18]) {
    const room = enter(stage, 'runner'), { g, L, S } = room, seen = new Set();
    const edges = L.platforms.flatMap(p => [1, -1].map(side => ({ x: side > 0 ? p.x + p.w : p.x, y: p.y, side })));
    // And where the soil itself ends in a step.
    if (L.bounds) for (let x = Math.ceil(L.bounds.x0) + 30; x < L.bounds.x1 - 30; x++) if (Math.abs(g.bodyFloorY(x, 9999) - g.bodyFloorY(x + 1, 9999)) >= 1.5) edges.push({ x: x + .5, y: g.bodyFloorY(x, 9999), side: 1 });
    for (const { x: edge, y: top, side } of edges) {
      const step = g.floorUnder(edge + side * 3, top - 7) - g.floorUnder(edge - side * 3, top - 7), key = `${Math.round(edge)} ${Math.round(top)}`; if (Math.abs(step) < .9 || Math.abs(step) > 6 || seen.has(key)) continue; seen.add(key);
      for (const way of [1, -1]) for (const back of [8, 17.1]) {
        const x = edge - side * way * back, y = g.floorUnder(x, top - 7); if (Math.abs(y - top) > 7 || S.solid(L, x, y, x, y) || g.waterAt(x)) continue;
        const floor = S.at(L, x, y, 1), go = charge => rush(room, x, y, floor ? floor.id : null, side * way, charge), ran = go(false); if (!ran || ran.far < 66 || ran.down > 60) continue;
        const went = go(true); if (!went) continue; count++;
        assert.ok(went.far + went.up > 64, `garden ${stage}, edge ${Math.round(edge - g.levelOriginX(stage))} at ${Math.round(top)}, step ${step.toFixed(1)}, ${side * way > 0 ? 'right' : 'left'}: a runner gets ${ran.far.toFixed(0)} px, the charge ${went.far.toFixed(0)} px and ${went.up.toFixed(0)} up`);
      }
    }
  }
  assert.ok(count > 150, `${count} edges`);
  // The last gap a runner bridges, six pixels wide, on the way up garden 18.
  const room = enter(18, 'runner'), org = room.g.levelOriginX(18);
  for (let x = -107.2; x < -100.4; x += .7) { const went = rush(room, org + x, -409, 'l18', 1, true); assert.ok(went.far > 30, `from ${x.toFixed(1)}: ${went.far.toFixed(1)} px`); }
});

test("Rattus' charge passes the low doors of every generated place", () => {
  let count = 0;
  for (const stage of [6, 11, 14, 16]) {
    const room = enter(stage, 'runner'), { g } = room;
    for (let seed = 1; seed <= 9; seed++) {
      g.rogueRun.seed = seed; g.activeStageLayout = null; const L = g.stageLayout(), foot = L.platforms.find(p => /:pf$/.test(p.id)); if (!foot) continue;
      for (const dir of [1, -1]) for (const back of [6, 20.3, 34.6]) {
        const x = (dir > 0 ? foot.x : foot.x + foot.w) - dir * back, y = g.bodyFloorY(x, 9999); if (g.waterAt(x) || room.S.solid(L, x, y, x, y)) continue;
        const ran = rush(room, x, y, null, dir, false); if (!ran || ran.far < 66) continue; const went = rush(room, x, y, null, dir, true); count++;
        assert.ok(went.far + went.up > 64, `garden ${stage}, seed ${seed}, ${dir > 0 ? 'left' : 'right'} door, ${back} px before it: a runner gets ${ran.far.toFixed(0)} px, the charge ${went.far.toFixed(0)} px`);
      }
    }
  }
  assert.ok(count > 60, `${count} charges`);
});

test('the rubble stairs of garden 2 carry a gardener who just holds the key to the top', () => {
  for (const classId of ['mech', 'bulwark', 'herbalist', 'runner', 'polge', 'sligo']) {
    const { h, g, L } = enter(2, classId);
    for (const first of ['r37', 'r30']) for (const top of [48, 88]) for (const hz of [30, 60, 120]) for (let k = 0; k < 6; k++) {
      const block = L.platforms.find(p => p.id === first), x = block.x + k * 1.3; let highest = 0;
      Object.assign(g.P, { x, y: block.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: null });
      for (let t = 0; t < 2.5; t += 1 / hz) { h.advance(1000 / hz); g.updatePlayer(1 / hz, { axis: 1, top }); highest = Math.min(highest, g.P.y); }
      assert.ok(highest <= -42, `${classId} from ${first} + ${(k * 1.3).toFixed(1)} at ${top}, ${hz} steps a second, stops at ${highest.toFixed(1)}`);
    }
  }
});

test('a jump against a block rises as high as a jump beside it', () => {
  let count = 0;
  for (const classId of ['mech', 'bulwark', 'herbalist', 'runner', 'polge', 'sligo']) for (const stage of [2, 5, 13, 17]) {
    const { h, g, L, S } = enter(stage, classId);
    for (const p of L.platforms.filter(p => p.solid && p.id !== 'base' && !/^room/.test(p.id))) for (const dir of [1, -1]) {
      const x = dir > 0 ? p.x - 4 : p.x + p.w + 4, y = g.bodyFloorY(x, p.y), rise = y - p.y;
      if (rise < 7 || rise > 34 || g.waterAt(x) || S.solid(L, x, y - 1, x, y - 1)) continue;
      const peak = axis => {
        Object.assign(g.P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: null });
        g.heldUp = true; g.doJump(false); let top = y;
        for (let t = 0; t < .5; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis, top: 48 }); top = Math.min(top, g.P.y); }
        g.heldUp = false; return y - top;
      };
      const beside = peak(0), against = peak(dir); count++;
      assert.ok(against >= beside - 1, `garden ${stage}, ${classId}, ${p.id}: ${against.toFixed(1)} instead of ${beside.toFixed(1)} px`);
    }
  }
  assert.ok(count > 100, String(count));
});

test('a head that only clips the corner of a block slides round it, and the jump is never swallowed', () => {
  const { h, g, L } = enter(1, 'mech'), P = g.P, y = g.surfaceY(L.origin);
  const jump = (x, axis = 0) => {
    Object.assign(P, { x, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: .1, ladderId: null, platform: null });
    g.heldUp = true; g.doJump(false); let top = y;
    for (let t = 0; t < .5; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis, top: 48 }); top = Math.min(top, P.y); }
    g.heldUp = false; return y - top;
  };
  for (const side of [-1, 1]) for (const above of [0, 4, 12]) {
    const x = L.origin, free = (L.platforms.length = 0, jump(x)), block = clip => { L.platforms = [{ id: 'roof', solid: true, x: side < 0 ? x + 4 - clip : x - 44 + clip, y: y - 18 - above - 40, w: 40, h: 40 }]; };
    for (const clip of [1, 2, 3]) {
      block(clip); assert.ok(jump(x) > free - 1, `${clip} px under a corner ${above} px up: ${jump(x).toFixed(1)} of ${free.toFixed(1)} px`);
      assert.ok(Math.abs(P.x - x) <= clip + .01, 'and lands beside it');
    }
    block(8); assert.ok(jump(x) <= above + .01, 'a real ceiling stays one');
  }
});

test('Up and Down take the ladder that leads that way, also where two stand side by side', () => {
  let count = 0;
  for (let stage = 1; stage <= 20; stage++) {
    const { g, L, S } = enter(stage, 'mech'), P = g.P;
    for (const q of L.ladders || []) for (const [dir, y] of [[-1, q.bottom], [1, q.top]]) for (let x = q.x - 7; x <= q.x + 7; x++) {
      const on = S.at(L, x, y, 2), feet = on ? on.y : g.bodyFloorY(x, y);
      if (Math.abs(feet - y) > 4 || S.solid(L, x, feet, x, feet)) continue;
      Object.assign(P, { x, y: feet, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: on ? on.id : null, ladderId: null, ladderRegrab: 0 });
      g.heldUp = dir < 0; g.heldDown = dir > 0; g.updatePlayer(dt, { axis: 0, top: 48 }); g.heldUp = g.heldDown = false; count++;
      assert.equal(P.st, 'ladder', `garden ${stage}, ${dir < 0 ? 'up' : 'down'} at ${x - L.origin}, ${Math.round(feet)}`);
    }
  }
  assert.ok(count > 1000, String(count));
});

test('a held key rests at every landing, and a fresh press or a step aside takes the next ladder', () => {
  let ends = 0, next = 0;
  for (let stage = 1; stage <= 20; stage++) {
    const { g, L, S } = enter(stage, 'mech'), P = g.P;
    for (const q of L.ladders || []) for (const dir of [-1, 1]) {
      const end = dir < 0 ? q.top : q.bottom, hold = on => { g.heldUp = on && dir < 0; g.heldDown = on && dir > 0; g.updatePlayer(dt, { axis: 0, top: 48 }); };
      const from = dir < 0 ? q.bottom : q.top, on = S.at(L, q.x, from, 6);
      Object.assign(P, { x: q.x, y: on ? on.y : from, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: on ? on.id : null, ladderId: null, ladderRegrab: 0 });
      for (let t = 0; t < Math.abs(end - from) / 48 + 1; t += dt) hold(true);
      assert.ok(P.st !== 'ladder' && Math.abs(P.y - end) < 7, `garden ${stage}, ${q.id} ${dir < 0 ? 'up' : 'down'}: ${P.st} at ${Math.round(P.y)} instead of ${end}`); ends++;
      if (!L.ladders.some(l => Math.abs(l.x - q.x) <= 8 && Math.abs((dir < 0 ? l.bottom : l.top) - end) <= 3)) continue;
      hold(false); if (dir < 0) g.doJump(false); next++;
      for (let t = 0; t < .6 && P.st !== 'ladder'; t += dt) hold(true); // Down first gets a crouching gardener up.
      assert.ok(P.st === 'ladder' && P.ladderId !== q.id, `garden ${stage}: a fresh press leads on from ${q.id}`); hold(false);
      Object.assign(P, { x: q.x, y: from, grounded: true, st: 'free', platform: on ? on.id : null, ladderId: null, ladderRegrab: 0 });
      for (let t = 0; t < Math.abs(end - from) / 48 + 1; t += dt) hold(true);
      const beside = L.ladders.find(l => l !== q && Math.abs(l.x - q.x) <= 8 && Math.abs((dir < 0 ? l.bottom : l.top) - end) <= 3), side = Math.sign(beside.x - q.x);
      for (let t = 0; t < .6 && Math.abs(P.x - q.x) < 2; t += dt) g.updatePlayer(dt, { axis: side, top: 48 });
      for (let t = 0; t < .6 && P.st !== 'ladder'; t += dt) hold(true);
      assert.ok(P.st === 'ladder' && P.ladderId === beside.id, `garden ${stage}: so does a step aside with the key still held`); hold(false);
    }
  }
  assert.ok(ends > 200 && next > 1, `${ends} ${next}`);
});

test('the floors the guide knows can be walked across, and every hop up it names arrives', () => {
  const bad = []; let count = 0;
  for (const stage of [1, 2, 4, 10, 16]) {
    const { h, g, L } = enter(stage, 'bulwark'), P = g.P, o = L.origin, put = q => { h.advance(700); Object.assign(P, { x: q.x, y: q.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: q.on || (L.platforms.find(p => Math.abs(p.y - q.y) < .01 && q.x >= p.x - 3 && q.x <= p.x + p.w + 3) || {}).id || null, coyote: .1, ladderId: null, ladderRegrab: 0, land: 0 }); };
    put({ x: o, y: g.playerSupportY(o, g.surfaceY(o)) }); g.growGuideMap(); while (g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
    for (const f of g.guideMap.floors) {
      for (let i = 5; i + 6 < f.path.length; i++) if (f.path[i].on !== f.path[i + 1].on) for (const dir of [1, -1]) {
        const from = f.path[dir > 0 ? i - 4 : i + 5], to = f.path[dir > 0 ? i + 3 : i - 2], low = Math.max(...f.path.slice(i - 5, i + 7).map(q => q.y)); put(from); count++;
        for (let t = 0; t < .8 && (to.x - P.x) * dir > 0; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: dir, top: 48 }); }
        if (P.y > low + 4) bad.push(`garden ${stage}: walking ${dir > 0 ? 'right' : 'left'} across ${Math.round(f.path[i].x - o)}, ${Math.round(f.path[i].y)} falls to ${Math.round(P.y)}`);
      }
      for (const w of f.ways) if (!w.ladder && w.fy - w.y > 6) {
        let best = Infinity; count++;
        for (const lead of [0, -1, 1]) {
          put({ x: w.fx + lead, y: w.fy }); g.heldUp = true; g.doJump(false);
          for (let t = 0; t < 1.5 && (t < .1 || !P.grounded); t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: Math.abs(w.x - P.x) < 1.5 ? 0 : Math.sign(w.x - P.x), top: 48 }); if (P.vy > 0) g.heldUp = false; }
          g.heldUp = false; best = Math.min(best, P.y - w.y);
        }
        if (best > 6) bad.push(`garden ${stage}: the hop from ${Math.round(w.fx - o)}, ${Math.round(w.fy)} to ${Math.round(w.x - o)}, ${Math.round(w.y)} ends ${Math.round(best)} px too low`);
      }
    }
  }
  assert.deepEqual(bad, []); assert.ok(count > 500, String(count));
});

test('a gardener struck off a ledge lands below and stays there', () => {
  const { h, g, L } = enter(5, 'mech'), ledge = L.platforms.find(p => p.id === 'l1'); let below = 0;
  for (let back = 1; back < 40; back += 2) {
    Object.assign(g.P, { x: ledge.x + back, y: ledge.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, hurt: 0, platform: 'l1' });
    g.floatKrek.length = g.gardenPlots.length = g.runHazards.length = 0;
    g.addRunHazard('strike', g.P.x + 6, 14, 0, 1, g.P.x + 6, g.P.y - 40, g.P.y);
    for (let t = 0; t < 2.4; t += dt) {
      const y = g.P.y; h.advance(dt * 1000); g.updatePlayer(dt, { axis: t > .03 && t < 1.6 ? -1 : 0, top: 88 }); g.updateHazardContact(); g.updateRunHazards(dt);
      assert.ok(y - g.P.y < 15, `struck ${back} px from the edge: from ${y.toFixed(0)} back up to ${g.P.y.toFixed(0)}`);
    }
    if (g.P.y > ledge.y + 20) below++;
  }
  assert.ok(below > 0, 'some hits throw the gardener down');
});

test('a gardener who stops at the very edge of a rock block can jump or falls off, never hangs in between', () => {
  for (const classId of ['mech', 'herbalist', 'runner']) {
    const { h, g, L, S } = enter(5, classId), stops = [];
    for (const p of L.platforms.filter(p => p.solid && p.h > 20 && !/^room/.test(p.id))) for (const dir of [-1, 1]) for (let past = 2.5; past < 5; past += .25) {
      const edge = dir > 0 ? p.x + p.w : p.x, x = edge + dir * past, below = Math.min(g.surfaceY(edge + dir * 8), ...L.platforms.filter(q => q !== p && x > q.x - 4 && x < q.x + q.w + 4 && q.y > p.y - 1).map(q => q.y));
      if (g.surfaceY(edge) < p.y || below < p.y + 12 || S.solid(L, x, p.y, x, p.y)) continue;
      Object.assign(g.P, { x, y: p.y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, coyote: 0, ladderId: null, platform: p.id });
      for (let t = 0; t < .5; t += dt) { h.advance(dt * 1000); g.updatePlayer(dt, { axis: 0, top: 48 }); }
      assert.ok(g.P.grounded || g.P.y > p.y + 6, `${classId} hangs ${past} px past the edge of ${p.id}`);
      stops.push(p.id);
    }
    assert.ok(stops.length > 10, 'the depot has free block edges to stop on');
  }
});

test("Sligo's cells walk every rise that carries Sligo itself", () => {
  let count = 0;
  for (const stage of [2, 3, 4, 7, 8, 9, 10, 12, 13, 15, 17, 18, 19]) {
    const room = enter(stage, 'sligo'), { h, g } = room, c = g.sligoColony(null); g.sligoFeed(c, c.bodies[0], 100);
    const cell = c.bodies.find(b => b.sligoId !== c.active);
    const rises = smallSteps(room).concat(room.L.ground && room.L.ground.steps ? stairs(room).map(s => ({ from: s.low, to: s.high, dir: s.dir, edge: s.edge })) : []);
    for (const { from, to, dir, edge } of rises) {
      // The active body stands further on, on the higher floor, so the cell follows it across the edge.
      Object.assign(g.P, { x: edge + dir * Math.min(30, to.w - 4), y: to.y, vx: 0, vy: 0, grounded: true, st: 'free', platform: to.id, face: -dir });
      Object.assign(cell, { x: edge - dir * Math.min(10, from.w / 2), y: from.y, vx: 0, vy: 0, grounded: true, st: 'free', platform: from.id, jumpWait: 9, bombCool: 9, skillCool: 0, tun: 0, curled: false, sligoMass: .25 });
      const where = `garden ${stage}: ${from.id} to ${to.id}`; let arrived = false;
      for (let t = 0; t < .8 && !arrived; t += dt) {
        h.advance(dt * 1000); g.updateSligoLife(dt);
        assert.ok(cell.y <= from.y + 1e-6, `${where} drops the cell through the floor`);
        arrived = cell.grounded && cell.y < from.y;
      }
      assert.ok(arrived, `${where} carries the cell up`); count++;
    }
  }
  assert.ok(count > 100, `${count} rises`);
});

test('a cell of Sligo that lands on the outermost pixels of a block slides off, also at 20 and 30 frames a second', () => {
  const { h, g, L, S } = enter(2, 'sligo'), c = g.sligoColony(null); g.sligoFeed(c, c.bodies[0], 100);
  const cell = c.bodies.find(b => b.sligoId !== c.active), blocks = L.platforms.filter(p => p.solid && /^r\d/.test(p.id) && p.w >= 8);
  let falls = 0;
  for (const hz of [20, 30]) for (const p of blocks) for (const side of [-1, 1]) for (const high of [40, 45, 50]) {
    const x = side > 0 ? p.x + p.w + 3.7 : p.x - 3.7;
    if (S.solid(L, x, p.y - high, x, p.y - 1) || S.landing(L, x, p.y - high, x, p.y - 1)) continue;
    // The active body waits straight below, so the cell has no reason to walk or jump.
    Object.assign(g.P, { x: x + 18 + cell.sligoId * 9, y: p.y + 4, vx: 0, vy: 0, grounded: true, face: 1 });
    Object.assign(cell, { x, y: p.y - high, vx: 0, vy: 330, grounded: false, st: 'free', platform: null, jumpWait: 9, bombCool: 9, tun: 0, curled: false, sligoMass: .25 });
    for (let i = 0; i < 2 * hz; i++) { h.advance(1000 / hz); g.updateSligoLife(1 / hz); }
    assert.ok(cell.grounded, `${p.id}, side ${side}, ${hz} frames: the cell hangs at ${cell.x - p.x},${cell.y - p.y}`); falls++;
  }
  assert.ok(falls > 100, `${falls} falls`);
});

test('walking out of a pond never stops the game, whichever step leaves the water', () => {
  for (const [stage, shore, way] of [[10, -151, 1], [9, -470, -1]]) {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 5 }), g = h.game, key = way > 0 ? 'ArrowRight' : 'ArrowLeft';
    g.resetRogueRun('NEW', { classId: 'mech', difficulty: 'easy' }); g.rogueRun.seed = 1; g.enterLevel(stage);
    const edge = g.levelOriginX(stage) + shore; let leaving = 0;
    // A wading step splashes every 10 px, so sixty starts a sixth of a pixel apart cover every step that can cross the shore.
    for (let i = 0; i < 60; i++) {
      const x = edge - way * (8 + i / 6);
      Object.assign(g.P, { x, y: g.surfaceY(x), vx: 0, vy: 0, st: 'free', grounded: true, platform: null }); g.floatKrek = [];
      h.key('keydown', key);
      for (let f = 0; f < 70 && way * (g.P.x - edge) < 8; f++) { h.tick(1000 / 60); if (g.P.wet && !g.waterAt(g.P.x)) leaving++; }
      h.key('keyup', key); h.tick(1000 / 60);
    }
    assert.ok(leaving > 10, `garden ${stage}: ${leaving} walks crossed the shore in the middle of a frame`);
  }
});

test('an error in one frame never ends the game', () => {
  const h = loadGame(), g = h.game; let asked = 0;
  g.resetRogueRun('NEW', { classId: 'mech' }); h.window.requestAnimationFrame = () => { asked++; };
  h.tick(16); assert.equal(asked, 1, 'every frame asks for the next one, once');
  g.ctx.fillRect = () => { throw new Error('one bad pixel'); };
  assert.throws(() => h.tick(16), /one bad pixel/); assert.equal(asked, 2, 'also the frame that fails');
});

test('the stone footing of a place is walked onto from the soil on both sides', () => {
  const { game: g } = loadGame({ __randomSeed: 1 });
  for (const [world, seed] of [[6, 41], [6, 51], [11, 4], [11, 36], [14, 1], [14, 16], [16, 4], [16, 5], [20, 1], [20, 2]]) for (const dir of [1, -1]) {
    g.resetRogueRun('T', { classId: 'bulwark', difficulty: 'easy' }); g.rogueRun.seed = seed; g.runActive = true; g.activeStageLayout = null; g.enterLevel(world, 'local');
    const pf = g.stageLayout().platforms.find(p => /:pf$/.test(p.id)), edge = dir > 0 ? pf.x : pf.x + pf.w, x = edge - dir * 45;
    Object.assign(g.P, { x, y: g.surfaceY(x), vx: 0, vy: 0, grounded: true, st: 'free', platform: null });
    for (let i = 0; i < 120 && (g.P.x - edge) * dir < 8; i++) g.updatePlayer(1 / 60, { axis: dir, top: 48 });
    assert.ok((g.P.x - edge) * dir >= 8 && Math.abs(g.P.y - pf.y) < .01, `garden ${world}, seed ${seed}, going ${dir > 0 ? 'right' : 'left'}: stopped ${((edge - g.P.x) * dir).toFixed(1)} px before the footing`);
  }
});

test('nobody hangs on a wall built of two blocks, in whatever order they come', () => {
  // The top of the lower block looked like a step: it lifted the feet, and the upper block pushed them out again, for as long as the key was held.
  const { g, S } = enter(1, 'mech'), P = g.P, x = g.levelOriginX(1) + 240;
  for (const top of [48, 88]) {
    Object.assign(P, { x, y: 20, vx: 0, vy: 0, grounded: false, st: 'free', platform: null, ladderRegrab: 9, coyote: 0 }); g.heldR = true; let t = 0;
    for (; t < 1.5 && !P.grounded; t += 1 / 60) g.updatePlayer(1 / 60, { axis: 1, top });
    assert.ok(P.grounded && P.y === 86 && t < .8, `beside the ladder of garden 1: ${P.y.toFixed(1)} after ${t.toFixed(2)} s`);
  }
  const low = { id: 'low', x: 250, y: 48, w: 30, h: 38, solid: true }, high = { id: 'high', x: 250, y: -12, w: 30, h: 60, solid: true };
  for (const platforms of [[low, high], [high, low]]) for (let y = 40; y < 60; y += .5) {
    const hit = S.solid({ platforms }, 246, y - 1, 247, y); assert.ok(hit.wall && hit.x === 246 && hit.y === y && !hit.top, `${platforms.map(p => p.id)} at ${y}: ${JSON.stringify(hit)}`);
  }
  assert.equal(S.solid({ platforms: [low] }, 246, 51, 247, 52).step, true, 'without a block on top it is a step');
});

test('a skill that needs a footing starts wherever the feet hold, also on the last pixels of a ledge', () => {
  const kits = [['herbalist', 'mycelState', 'utilityCool'], ['bulwark', 'cairnState', 'braceT']];
  for (const [classId, state, clock] of kits) for (const over of [-1, 0, 1, 2, 2.9]) for (const face of [1, -1]) {
    const { h, g, L, S } = enter(3, classId), P = g.P;
    const p = L.platforms.find(q => { const edge = face > 0 ? q.x + q.w : q.x, x = edge + face * 8; return !q.solid && q.w >= 40 && !S.at(L, x, q.y, 14) && !S.solid(L, edge, q.y, x, q.y) && g.bodyFloorY(x, q.y) - q.y > 40; });
    Object.assign(P, { x: (face > 0 ? p.x + p.w : p.x) + face * over, y: p.y, vx: 0, vy: 0, st: 'free', grounded: true, platform: p.id, face });
    g.floatKrek = []; g.krekSpawnT = 9999; h.advance(17); assert.ok(P.grounded, 'the feet hold');
    h.key('keydown', 'v'); h.advance(17); h.key('keyup', 'v');
    assert.ok(g[state]()[clock] > 0, `${classId}, ${over} px past the edge, facing ${face}`);
  }
  // Mycel's drift lands there too, and waters her plant.
  for (const over of [0, 2.9]) for (const face of [1, -1]) {
    const { g, L } = enter(3, 'herbalist'), P = g.P, p = L.platforms.find(q => !q.solid && q.w >= 40), x = (face > 0 ? p.x + p.w : p.x) + face * over; g.mycelState().culture = 6;
    Object.assign(P, { x: p.x + 20, y: p.y, vx: 0, vy: 0, st: 'free', grounded: true, platform: p.id, face }); assert.equal(g.mycelDriftWorld({ x: P.x + face * 40, y: P.y - 12 }, 1), true);
    const d = g.mycelState().drift; d.seenAir = 1; g.mycelLanding(undefined, p, { x, y: p.y - 2, vy: 90, grounded: false }, { x, y: p.y, vy: 0, grounded: true, platform: p.id }, { world: 3, serial: d.serial, source: 'physics' });
    assert.equal(d.landingConsumed, 1, `Drift, ${over} px past the edge, facing ${face}`);
  }
  // Ridge needs 80 px of ledge in front of it.
  for (const over of [-1, 0, 1, 2, 2.9]) for (const face of [1, -1]) {
    const { h, g, L } = enter(3, 'bulwark'), P = g.P, p = L.platforms.find(q => q.id === (face > 0 ? 'l10' : 'l8')), edge = face > 0 ? p.x : p.x + p.w;
    Object.assign(P, { x: edge - face * over, y: p.y, vx: 0, vy: 0, st: 'free', grounded: true, platform: p.id, face }); g.cairnState().strata = 3;
    g.floatKrek = []; g.krekSpawnT = 9999; h.advance(17); assert.ok(P.grounded, 'the feet hold'); const free = g.cairnRidgePlacement(null, face);
    assert.ok(free.valid, `Ridge, ${over} px past the edge, facing ${face}: ${free.reason}`);
  }
});
