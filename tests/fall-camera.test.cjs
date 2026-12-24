'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { enter } = require('./light-trail-walker.cjs');

const VIEWS = { portrait: [130, 173], landscape: [173, 130] };

// Runs the whole game frame by frame and returns how much of the picture lies below the feet in each frame of the fall.
function fall(view, stage, ledge, side) {
  const { h, g, L, S } = enter(stage, { classId: 'mech' }), P = g.P, p = L.platforms.find(q => q.id === ledge), x = side < 0 ? p.x + 4 : p.x + p.w - 4;
  [g.IW, g.IH] = VIEWS[view]; g.ANCHOR = Math.round(g.IH * (g.IH > g.IW ? .673 : .7));
  g.krekSpawnT = 999; g.worldBanner = 0;
  Object.assign(P, { x, y: S.support(L, p.id, x).y, vx: 0, vy: 0, grounded: true, st: 'free', platform: p.id });
  h.tick(1000 / 60); h.tick(1000 / 60);
  const top = P.y, key = side < 0 ? 'ArrowLeft' : 'ArrowRight', below = []; h.key('keydown', key);
  for (let i = 0; i < 300 && !(P.grounded && P.y > top + 30); i++) { h.tick(1000 / 60); if (!P.grounded) below.push(g.IH - (P.y - g.camY)); if (i === 24) h.key('keyup', key); }
  return { below, drop: P.y - top, view: [g.IW, g.IH] };
}

test('a long fall never leaves the picture, and the floor shows before the feet reach it', () => {
  for (const view of Object.keys(VIEWS)) for (const [stage, ledge, side, drop] of [[9, 'l23', 1, 300], [7, 'l29', -1, 300], [11, 'exp:11:room2', 1, 300]]) {
    const q = fall(view, stage, ledge, side), where = `${view}, garden ${stage}, ${ledge}`;
    assert.deepEqual(q.view, VIEWS[view]); assert.ok(q.drop > drop, `${where}: fell ${q.drop}`);
    assert.ok(Math.min(...q.below) > 0, `${where}: the feet stay in the picture, ${Math.min(...q.below)}`);
    assert.ok(q.below.at(-20) > 40, `${where}: a third of a second before landing ${q.below.at(-20)} px show below the feet`);
  }
});

test('an ordinary jump leaves the picture at rest', () => {
  for (const classId of ['mech', 'runner', 'bulwark', 'herbalist', 'polge']) {
    const { h, g, L } = enter(5, { classId }), P = g.P, x = L.guardianSites[0].courtX;
    [g.IW, g.IH] = VIEWS.portrait; g.ANCHOR = Math.round(173 * .673); g.krekSpawnT = 999;
    Object.assign(P, { x, y: g.surfaceY(x), vx: 0, vy: 0, grounded: true, st: 'free', platform: null });
    for (let i = 0; i < 30; i++) h.tick(1000 / 60);
    const rest = g.camY; let top = P.y, low = rest;
    h.key('keydown', 'ArrowUp'); for (let i = 0; i < 70; i++) { h.tick(1000 / 60); top = Math.min(top, P.y); low = Math.max(low, g.camY); }
    assert.ok(top < g.surfaceY(x) - 20 && P.grounded, `${classId} jumped ${g.surfaceY(x) - top}`);
    assert.ok(low - rest <= 1, `${classId}: the picture dips by ${low - rest}`);
  }
});
