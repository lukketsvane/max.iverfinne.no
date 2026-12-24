'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { enter } = require('./light-trail-walker.cjs');

const VIEWS = { portrait: [130, 173], landscape: [173, 130] };

// Runs the whole game frame by frame and returns how much of the picture lies below the feet in each frame of the fall.
function fall(view, stage, ledge, side, classId = 'mech', stompAt = 0) {
  const { h, g, L, S } = enter(stage, { classId }), P = g.P, p = L.platforms.find(q => q.id === ledge), x = side < 0 ? p.x + 4 : p.x + p.w - 4;
  [g.IW, g.IH] = VIEWS[view]; g.ANCHOR = Math.round(g.IH * (g.IH > g.IW ? .673 : .7));
  g.krekSpawnT = 999; g.worldBanner = 0;
  Object.assign(P, { x, y: S.support(L, p.id, x).y, vx: 0, vy: 0, grounded: true, st: 'free', platform: p.id });
  h.tick(1000 / 60); h.tick(1000 / 60);
  const top = P.y, key = side < 0 ? 'ArrowLeft' : 'ArrowRight', below = []; let low = -Infinity; h.key('keydown', key);
  for (let i = 0; i < 300 && !(P.grounded && P.y > top + 30); i++) {
    h.tick(1000 / 60); low = Math.max(low, g.camY); if (!P.grounded) below.push(g.IH - (P.y - g.camY)); if (i === 24) h.key('keyup', key);
    if (stompAt && !P.pounce && P.y > top + stompAt) h.key('keydown', 'e');
  }
  const drop = P.y - top; for (let i = 0; i < 90; i++) { h.tick(1000 / 60); low = Math.max(low, g.camY); }
  return { below, drop, view: [g.IW, g.IH], past: low - g.camY };
}
// A gardener at rest on the shrine court of garden 5.
function stand(classId) {
  const { h, g, L } = enter(5, { classId }), P = g.P, x = L.guardianSites[0].courtX;
  [g.IW, g.IH] = VIEWS.portrait; g.ANCHOR = Math.round(173 * .673); g.krekSpawnT = 999;
  Object.assign(P, { x, y: g.surfaceY(x), vx: 0, vy: 0, grounded: true, st: 'free', platform: null });
  for (let i = 0; i < 30; i++) h.tick(1000 / 60);
  return { h, g, P };
}

test('a long fall never leaves the picture, and the floor shows before the feet reach it', () => {
  for (const view of Object.keys(VIEWS)) for (const [stage, ledge, side, drop] of [[9, 'l23', 1, 300], [7, 'l29', -1, 300], [11, 'exp:11:room2', 1, 300]]) {
    const q = fall(view, stage, ledge, side), where = `${view}, garden ${stage}, ${ledge}`;
    assert.deepEqual(q.view, VIEWS[view]); assert.ok(q.drop > drop, `${where}: fell ${q.drop}`);
    assert.ok(Math.min(...q.below) > 0 && Math.max(...q.below) < q.view[1] - 26, `${where}: the whole gardener stays in the picture, ${Math.min(...q.below)} to ${Math.max(...q.below)}`);
    assert.ok(q.below.at(-20) > 40, `${where}: a third of a second before landing ${q.below.at(-20)} px show below the feet`);
    assert.ok(q.past <= 1, `${where}: the picture comes to rest without running ${q.past} px past the floor`);
  }
});

test('an ordinary jump leaves the picture at rest', () => {
  for (const classId of ['mech', 'runner', 'bulwark', 'herbalist', 'polge']) {
    const { h, g, P } = stand(classId);
    const rest = g.camY; let top = P.y, low = rest;
    h.key('keydown', 'ArrowUp'); for (let i = 0; i < 70; i++) { h.tick(1000 / 60); top = Math.min(top, P.y); low = Math.max(low, g.camY); }
    assert.ok(top < P.y - 20 && P.grounded, `${classId} jumped ${P.y - top}`);
    assert.ok(low - rest <= 1, `${classId}: the picture dips by ${low - rest}`);
  }
});

test("Rattus' stomp leaves the picture at rest as well, unless it goes deep", () => {
  for (const first of [null, 'ArrowUp']) {
    const { h, g, P } = stand('runner'), rest = g.camY, floor = P.y; let low = rest, dives = 0; g.wrestlerState().momentum = 100;
    if (first) { h.key('keydown', first); while (P.vy < -15 || P.grounded) h.tick(1000 / 60); }
    h.key('keydown', 'e'); for (let i = 0; i < 70; i++) { h.tick(1000 / 60); low = Math.max(low, g.camY); dives += P.pounce === 2; }
    assert.ok(dives > 3 && P.grounded && P.y === floor, `${dives} pictures of diving`);
    assert.ok(low - rest <= 2, `${first ? 'from a jump' : 'from the ground'}: the picture dips by ${low - rest}`);
  }
  for (const view of Object.keys(VIEWS)) {
    const q = fall(view, 9, 'l23', 1, 'runner', 60);
    assert.ok(q.drop > 300 && Math.min(...q.below) > 0 && q.below.at(-15) > 40, `${view}: ${q.below.at(-15)} px show below a dive of ${q.drop}`);
  }
});
