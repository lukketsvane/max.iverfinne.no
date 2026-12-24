'use strict';

const { loadGame } = require('./game-harness.cjs');

const dt = 1 / 60;

function enter(stage, { seed = 1, classId = 'bulwark' } = {}) {
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('test', { classId });
  Object.assign(g.rogueRun, { seed, world: stage });
  Object.assign(g, { activeStageLayout: null, started: false, runActive: true, menuPaused: false, gardenRaidActive: false, bossEvent: null });
  const L = g.stageLayout(), x = g.levelOriginX(stage); Object.assign(g.P, { x, y: g.surfaceY(x), grounded: true, st: 'free', platform: null }); g.growGuideMap(); // The guide's map begins at the entrance.
  return { h, g, L, S: h.window.MaxStageLayout };
}

// Dry, open soil across the room, every `step` px.
function plantSpots({ g, L, S }, stage, step) {
  const o = g.levelOriginX(stage), spots = [];
  const [from, to] = L.bounds ? [L.bounds.x0 + 14, L.bounds.x1 - 14] : [o - 420, o + 420];
  for (let x = from; x <= to; x += step) { const y = g.surfaceY(x); if (!g.waterAt(x) && !S.solid(L, x, y, x, y)) spots.push(x); }
  return spots;
}

function startTrail({ g }, stage, wave, home) {
  const y = g.surfaceY(home);
  g.gardenPlots.length = 0; g.floatKrek.length = 0; g.gardenWave = wave; g.rogueRun.fireflyWard = 0;
  g.rogueRun.firefly = { world: stage, wave, home, step: 0, x: home, y: y - 38 };
  g.lightFirefly(g.rogueRun.firefly);
  Object.assign(g.P, { x: home, y, vx: 0, vy: 0, grounded: true, st: 'free', wet: false, platform: null, coyote: .1, ladderId: null, ladderRegrab: 0, rewardJump: false });
  return g.fireflyTrail(g.rogueRun.firefly);
}

// Walks the trail with ordinary movement only. The lights carry the gardener home; where rock is in the way, holding
// down lets go of them and the walk goes straight back or steps down first.
// Returns how much of each light's time was left, or where it stopped.
function walkTrail(room, stage, wave, home, ways = ['sail', 'back', 'down']) {
  let result;
  for (const way of ways) {
    result = follow(room, startTrail(room, stage, wave, home), way);
    result.home = !room.g.rogueRun.firefly && room.g.rogueRun.fireflyWard === 1; result.way = way;
    if (result.home) break;
  }
  return result;
}

function follow({ h, g, L, S }, trail, way) {
  const last = trail.length - 1, stands = trail.map((q, i) => ({ x: q.x, y: q.y + (i === last - 1 && last ? 36 : 14) })), P = g.P, spare = [];
  const floorHere = () => { const ledge = S.at(L, P.x, P.y, 1); return g.walkFloor(P.x, ledge ? ledge.y : g.bodyFloorY(P.x, P.y), 200); };
  const ladders = [], launched = [];
  let total = 0;
  const done = i => !g.rogueRun.firefly || g.rogueRun.firefly.step > i;
  const frame = (axis, up = 0) => {
    h.advance(dt * 1000); total += dt;
    const before = g.rogueRun.firefly && { ...g.rogueRun.firefly };
    g.heldUp = up < 0; g.heldDown = up > 0 || !up && way !== 'sail' && !P.grounded && done(last - 1); g.heldL = axis < 0; g.heldR = axis > 0;
    g.updatePlayer(dt, { axis, top: 48 });
    g.updateFirefly(dt);
    if (before && (!g.rogueRun.firefly || g.rogueRun.firefly.step !== before.step)) spare.push(+(before.left / before.limit).toFixed(2));
  };
  const jump = axis => { g.heldL = axis < 0; g.heldR = axis > 0; g.doJump(false); frame(axis); };
  const until = (ok, step, limit = 25) => { for (let t = 0; t < limit && g.rogueRun.firefly; t += dt) { if (ok()) return true; step(); } return ok(); };
  const toward = x => Math.abs(x - P.x) < 1.5 ? 0 : Math.sign(x - P.x);
  const walkTo = (x, ok, limit) => { let px = P.x, still = 0; return until(ok || (() => P.grounded && Math.abs(P.x - x) < 2), () => {
    if (still > .2 && P.grounded) { jump(toward(x)); still = 0; } else frame(toward(x));
    still = Math.abs(P.x - px) < .1 ? still + dt : 0; px = P.x;
  }, limit); };
  const ride = (q, dir) => walkTo(q.x, () => P.grounded && Math.abs(P.x - q.x) < (P.vx ? 2 : 5)) && until(() => Math.abs(P.y - (dir < 0 ? q.top : q.bottom)) < 6 && P.grounded, () => frame(0, dir));
  for (let i = 0; i < last; i++) {
    until(() => P.grounded, () => frame(0), 2);
    const to = stands[i], floor = floorHere(), ladder = (L.ladders || []).find(l => l.x === to.x && l.top === to.y && floor.some(q => Math.abs(q.x - l.x) <= 4 && Math.abs(q.y - l.bottom) <= 6));
    if (ladder) { ladders[i] = ladder; if (!ride(ladder, -1)) return { at: i, spare, total }; }
    else {
      const ledge = S.at(L, to.x, to.y, 1);
      const points = floor.filter(q => ledge && S.hopable(0, { x: q.x, y: q.y, w: 0 }, ledge) && !S.solid(L, q.x, ledge.y, q.x, ledge.y));
      const gap = q => Math.max(ledge.x - q.x, q.x - ledge.x - ledge.w, 0);
      if (!points.length && ledge) return { at: i, spare, total, why: 'no launch' };
      if (ledge) {
        const launch = points.reduce((a, b) => gap(b) - gap(a) < -.01 || Math.abs(gap(b) - gap(a)) < .01 && Math.abs(b.x - P.x) < Math.abs(a.x - P.x) ? b : a);
        // The highest light throws whoever jumps through it, so there is no landing to wait for.
        const thrown = () => i === last - 1 && done(i);
        for (let n = 0; n < 4 && !thrown() && !(P.grounded && Math.abs(P.y - to.y) < 7); n++) {
          if (!walkTo(launch.x)) break;
          launched[i] = P.y; jump(toward(to.x));
          until(() => thrown() || P.grounded, () => frame(Math.abs(P.x - to.x) > Math.min(6, ledge.w / 3) ? toward(to.x) : 0), 3);
        }
        if (!done(i) && !(P.grounded && Math.abs(P.y - to.y) < 7)) return { at: i, spare, total, why: 'missed hop' };
      }
    }
    if (!done(i) && !walkTo(to.x, () => done(i) || P.grounded && Math.abs(P.x - to.x) < 2)) return { at: i, spare, total, why: 'walk' };
    for (let n = 0; n < 3 && !done(i); n++) { jump(0); until(() => done(i) || P.grounded, () => frame(toward(to.x)), 2); }
    if (!done(i)) return { at: i, spare, total, why: 'light' };
  }
  if (way === 'sail') {
    for (let n = 0; n < 8 && !done(last); n++) {
      const x = stands[last].x + [0, 5, -5][n % 3];
      walkTo(x, () => done(last) || P.grounded && Math.abs(P.x - x) < 2, 12);
      if (!done(last)) { jump(0); until(() => done(last) || P.grounded, () => frame(toward(x)), 8); }
    }
    return { at: last, spare, total, why: done(last) ? '' : 'sail home' };
  }
  // Step off an end of any ledge that is above the next stand: the nearer open one first, then the other.
  const descend = y => { for (let n = 0; n < 6 && !done(last) && P.y < y - 4; n++) {
    until(() => P.grounded, () => frame(0), 2);
    const over = S.at(L, P.x, P.y, 1), from = P.y; if (!over || from >= y - 4) break;
    const ends = [over.x - 7, over.x + over.w + 7].sort((a, b) => !!S.solid(L, a, over.y, a, over.y) - !!S.solid(L, b, over.y, b, over.y) || !!S.at(L, a, over.y, 6) - !!S.at(L, b, over.y, 6) || Math.abs(a - P.x) - Math.abs(b - P.x));
    walkTo(ends[n % 2], () => done(last) || P.grounded && P.y > from + 4, 3);
  } };
  const homeFloor = () => until(() => P.grounded, () => frame(0), 2) && floorHere().some(q => Math.abs(q.x - stands[last].x) < 3 && Math.abs(q.y - stands[last].y) < 4);
  for (let i = last - 1; i >= 0 && !done(last) && !homeFloor(); i--) {
    descend(stands[i].y);
    const down = i ? stands[i - 1] : stands[last];
    if (ladders[i] && !ride(ladders[i], 1)) return { at: last, spare, total, why: 'ladder home' };
    if (way === 'down' && launched[i] !== undefined) { descend(launched[i]); if (homeFloor()) break; }
    if (!walkTo(down.x, () => done(last) || P.grounded && Math.abs(P.x - down.x) < 2)) return { at: last, spare, total, why: 'way home' };
  }
  if (!done(last) && !homeFloor()) descend(stands[last].y);
  walkTo(stands[last].x, () => done(last) || P.grounded && Math.abs(P.x - stands[last].x) < 2);
  if (!done(last)) frame(0);
  return { at: last, spare, total, why: done(last) ? '' : 'way home' };
}

module.exports = { enter, plantSpots, startTrail, walkTrail };
