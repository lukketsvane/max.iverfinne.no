'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');

const load = () => loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 });
const dt = 1 / 30;

function stand(g, x) {
  Object.assign(g.P, { x, y: g.surfaceY(x), vx: 0, vy: 0, st: 'free', grounded: true, wet: false, platform: null });
  Object.assign(g, { camX: x - 73, camY: g.P.y - 131, IW: 146, IH: 195 });
  g.growGuideMap();
}
function garden(kind, h = load(), classId = 'mech', difficulty = 'medium') {
  const g = h.game, world = kind === 'divers' ? 2 : 1;
  g.resetRogueRun('defence', { classId, difficulty });
  Object.assign(g.rogueRun, { world, seed: kind === 'swarm' ? 3 : 1, worldElapsed: 34, plantedThisWorld: true, clearedWorld: 0 });
  const x = g.levelOriginX(world) + 38, p = plot({ id: 1, x: x + 6, growth: .61, health: 1, moisture: 1 });
  Object.assign(g, { activeStageLayout: null, runActive: true, menuPaused: false, gardenPlots: [p], gardenRaidT: 5.5,
    gardenWave: kind === 'roost' ? 2 : kind === '' ? 1 : 0, gardenRaidActive: false, floatKrek: [], runElapsed: 34,
    tSec: 34, worldBanner: 0, runEncounters: [], runHazards: [], seedPickups: [], runLoot: [], krekSpawnT: 999 });
  stand(g, x);
  assert.equal(g.waveStyle(g.gardenWave + 1), kind);
  return { g, h, p, x };
}
function join(g, birds, remaining = 0) {
  g.gardenWave++; g.gardenRaidActive = true;
  g.rogueRun.raidTotal = birds.length + remaining; g.rogueRun.raidRemaining = remaining;
  g.floatKrek = birds;
}
function touch(h) {
  h.pointer('pointerdown', 120, 80, 7); h.pointer('pointercancel', 120, 80, 7);
}
// Read the label actually sent to the pixel font. The objective also keeps
// the wave name and head count while an action is on screen.
function label(g) {
  g.beginGuideLabels(); g.drawLevelGuide(0);
  const words = g.guideLabelQueue.map(q => q.text);
  g.flushGuideLabels();
  return words[0];
}
const bird = (g, dx, extra = {}) => ({ raid: true, hp: 1, x: g.P.x + dx, y: g.P.y - 16, ...extra });

test('the warm-up follows the last input and gives the final three beats back to the clock', () => {
  const { g, h, p } = garden('swarm');
  assert.equal(label(g), 'RUN INTO BIRDS');
  touch(h); assert.equal(label(g), 'DRAG INTO BIRDS');
  h.key('keydown', 'ArrowRight'); h.key('keyup', 'ArrowRight'); assert.equal(label(g), 'RUN INTO BIRDS');
  g.gardenRaidT = 6.1; assert.equal(label(g), 'SWARM 1/3 IN 7');
  g.gardenRaidT = 3.1; assert.equal(label(g), 'RUN INTO BIRDS');
  g.gardenRaidT = 3; assert.equal(label(g), 'SWARM 1/3 IN 3');
  g.gardenRaidT = 5; p.moisture = .2; assert.match(label(g), /WATER/);
  assert.equal(label(garden('thieves').g), 'JUMP AT THIEVES');
  assert.equal(label(garden('divers').g), 'STEP ASIDE');
  const later = garden('roost').g;
  assert.equal(label(later), 'HIT THE SLEEPERS');
  later.gardenRaidT = 2.8; assert.equal(label(later), 'SLEEPERS 3/3 IN 3');
});

test('landscape boon cards leave room for a short verb, or only the arrow when even the verb would overlap', () => {
  const { g, h } = garden('swarm'); touch(h); join(g, [bird(g, -36, { swarm: .25 })], 8);
  h.elements.get('c').getBoundingClientRect = () => ({ left: 0, top: 0, width: 584, height: 780 });
  const menu = h.elements.get('perkMenu');
  function cards(left) { menu.getBoundingClientRect = () => ({ left: left * 4, right: 584, top: 8, bottom: 250 }); }
  cards(130); g.grantRogueLevel(); g.updateRise(); assert.ok(g.openChoice());
  assert.equal(label(g), 'DRAG LEFT / 9 BIRDS');
  cards(68); assert.equal(label(g), 'DRAG LEFT');
  cards(50); assert.equal(label(g), undefined);
  assert.equal(g.guideArrow(g.levelGuideObjective(), 15).dir, 'left');
});

test('one outlined arrow follows a live bird and never sends a finger through wet ground, a gap, or a locked move', () => {
  const { h, g } = garden('swarm'); touch(h);
  const k = bird(g, -36, { swarm: .25 });
  join(g, [k, ...['flee', 'leaving', 'startle', 'divePhase'].map(key => bird(g, 5, { swarm: .25, [key]: 1 }))]);
  const before = JSON.stringify([g.rogueRun, g.P, g.gardenPlots, g.floatKrek, g.runHazards, g.bombs]);
  const q = g.levelGuideObjective();
  assert.equal(q.target, k); assert.equal(q.text, 'SCARE 5 BIRDS');
  assert.equal(g.guideArrow(q, 15).dir, 'left');
  const pixels = new Map();
  g.ctx.fillRect = (x, y, w, h) => { if (w === 1 && h === 1) pixels.set(x + ',' + y, g.ctx.fillStyle); };
  assert.equal(label(g), 'DRAG LEFT / 5 BIRDS');
  const colours = new Set(pixels.values());
  assert.ok(colours.has('#091015') && colours.has('#f5d25a'));
  assert.equal(JSON.stringify([g.rogueRun, g.P, g.gardenPlots, g.floatKrek, g.runHazards, g.bombs]), before);
  g.IW = 105; assert.equal(label(g), 'DRAG LEFT');
  const path = g.guideMap.floors[g.guideMap.here].path, between = path.find(p => Math.abs(p.x - g.P.x + 12) < 2);
  between.wet = true; assert.equal(g.levelGuideObjective().action, undefined); between.wet = false;
  const cut = path.splice(0, path.indexOf(between)); assert.equal(g.levelGuideObjective().action, undefined); path.unshift(...cut);
  for (const [key, value] of [['wet', true], ['st', 'ladder'], ['grounded', false], ['mechWindup', .3], ['dodgeT', .1]]) {
    const old = g.P[key]; g.P[key] = value; assert.equal(g.levelGuideObjective().action, undefined, key); g.P[key] = old;
  }
  k.y = g.P.y - 60; assert.equal(g.levelGuideObjective().action, undefined);
  k.y = g.P.y - 15; k.x = g.P.x + 32; assert.equal(g.levelGuideObjective().action, 'right');
});

test('catch the next incoming seed, with time to jump, only if up is a jump and the ceiling permits it', () => {
  const { g, h } = garden('thieves'), { x, y } = g.P;
  const thief = dx => bird(g, dx, { kind: 3, y: y - 36, stolen: 1, hop: 36, escape: 1, vx: 36, stoleAt: x - 110 });
  const passed = thief(1), next = thief(-36);
  join(g, [passed, next]);
  assert.equal(g.levelGuideObjective().target, next);
  assert.equal(label(g), 'CATCH 2 THIEVES');
  g.P.vx = -30; assert.equal(label(g), 'JUMP NOW / 2 LEFT');
  g.P.vx = 0; next.x = x - 26; touch(h);
  assert.equal(label(g), 'SWIPE UP / 2 LEFT');
  assert.equal(g.guideArrow(g.levelGuideObjective(), 15).dir, 'up');
  const L = g.stageLayout();
  L.ladders.push({ x, top: y - 48, bottom: y }); assert.equal(label(g), 'CATCH 2 THIEVES'); L.ladders.pop();
  L.platforms.push({ id: 901, x: x - 18, y: y - 24, w: 36, h: 22, solid: true });
  assert.equal(g.levelGuideObjective().action, undefined); L.platforms.pop();
  g.P.grounded = false; assert.equal(label(g), 'CATCH 2 THIEVES');
  g.P.grounded = true; next.x = x + 6;
  assert.equal(g.levelGuideObjective().target, null, 'no arrow chasing a seed past the gardener');
});

test('a real bite in the quiet between groups counts no extra birds and a bomb is taught only in reach', () => {
  const { g, h, p } = garden('swarm'); touch(h); join(g, [], 4);
  const patrol = bird(g, 6, { raid: false, patrol: true, target: p, windup: .3, attackTarget: p });
  g.floatKrek.push(patrol);
  assert.equal(g.levelGuideObjective().text, 'SCARE 4 BIRDS');
  assert.equal(g.levelGuideObjective().target, patrol);
  assert.equal(label(g), 'TAP TO BOMB');
  assert.ok(g.levelGuideObjective().mark >= 29);
  stand(g, p.x - 40); assert.equal(label(g), 'DRAG RIGHT / PLANT');
  stand(g, p.x - 6);
  h.pointer('pointerdown', 650, 230); h.pointer('pointerup', 650, 230);
  assert.equal(g.bombs.length, 1); assert.equal(g.bombs[0].x, g.P.x);
  g.bombCool = 0; assert.equal(label(g), 'SCARE 4 BIRDS', 'do not request another bomb at the same feet');
  const swarm = bird(g, -36, { swarm: .25 });
  g.floatKrek.push(swarm); assert.equal(label(g), 'DRAG LEFT / 5 BIRDS');
  g.floatKrek = [patrol]; g.rogueRun.raidRemaining = 0;
  assert.equal(label(g), undefined, 'the last bird has gone and a gift is about to appear');
});

test('a patrol can reach the plant before the next wave, with time to respond on either side', () => {
  const h = load();
  for (const side of [-1, 1]) {
    const { g, p } = garden('', h); touch(h);
    g.gardenRaidT = 14.5;
    const k = g.makeKrek(side, false, 1);
    Object.assign(k, { patrol: true, x: p.x + side * 29, y: g.P.y - 17, vx: 0, vy: 0 });
    g.floatKrek = [k];
    const first = g.levelGuideObjective();
    assert.equal(first.id, 'patrol');
    assert.equal(first.target, k);
    let taps = 0, held = 0, wait = 0, next, last = 0;
    const seen = new Set();
    for (let i = 0; i < 450 && !g.gardenRaidActive && !p.dead; i++) {
      const q = g.levelGuideObjective();
      if (g.gardenRaidT <= 3) {
        assert.equal(q.id, 'warning');
        seen.add(q.text);
      }
      if (held && i >= held) { h.pointer('pointerup', 300, 300, 33); held = 0; }
      if (next && i >= wait) {
        if (held) { h.pointer('pointerup', 300, 300, 33); held = 0; }
        if (next === 'TAP TO BOMB') {
          h.pointer('pointerdown', 662, 231, 50); h.pointer('pointerup', 662, 231, 50); taps++;
        } else {
          h.pointer('pointerdown', 300, 300, 33);
          h.pointer('pointermove', 300 + (next.includes('LEFT') ? -40 : 40), 300, 33);
          held = i + 10;
        }
        next = null;
      }
      if (!next && i >= last && /^(TAP TO BOMB|DRAG (LEFT|RIGHT))/.test(q.help)) {
        next = label(g); wait = i + 8; last = i + 15;
      }
      h.advance(dt * 1000); g.tSec += dt; g.runElapsed += dt; g.rogueRun.worldElapsed += dt;
      g.updatePlayer(dt, g.readInput()); g.updateGarden(dt); g.updateGardenFun(dt);
      g.updateRunHazards(dt); g.updateKrek(dt); g.updateBombs(dt);
      if (i % 7 === 0) g.growGuideMap();
    }
    assert.ok(taps && !p.dead && p.health > .7);
    assert.equal(g.floatKrek.includes(k), false);
    assert.deepEqual([...seen], ['WAVE 2/3 IN 3', 'WAVE 2/3 IN 2', 'WAVE 2/3 IN 1']);
    assert.equal(g.gardenWave, 2);
  }
});

test('patrol cues leave watering alone, keep the last three beats and ignore passing scouts', () => {
  const { g, h, p } = garden('swarm'); touch(h);
  const k = bird(g, 6, { kind: 1, patrol: true, raid: false, target: p });
  const caster = bird(g, 64, { kind: 9, patrol: true, raid: false, target: p, y: g.P.y - 26 });
  g.floatKrek = [caster, k];
  assert.equal(label(g), 'TAP TO BOMB');
  assert.equal(g.levelGuideObjective().target, k);
  k.flee = 1; assert.equal(label(g), 'DRAG RIGHT / CASTER');
  caster.leaving = true; assert.equal(label(g), 'DRAG INTO BIRDS');
  k.flee = 0; k.scout = true; assert.equal(label(g), 'DRAG INTO BIRDS');
  k.scout = false; p.moisture = .3;
  g.P.st = 'task'; g.task = { kind: 'water' }; assert.equal(label(g), 'WATERING');
  g.task = null; g.P.st = 'free'; g.gardenRaidT = 2.8;
  assert.equal(g.levelGuideObjective().text, 'SWARM 1/3 IN 3');
  assert.equal(label(g), 'TAP TO BOMB / 3S');
  g.gardenWave = 1; g.gardenRaidT = 1.5; assert.equal(label(g), 'TAP TO BOMB / WAVE 2S');
  g.gardenWave = 0;
  g.gardenRaidT = 10; p.moisture = 1; g.bombCool = .4;
  assert.equal(label(g), 'SWARM 1/3 IN 10');
  g.bombCool = 0; assert.equal(label(g), 'TAP TO BOMB');
  assert.equal(g.gardenRaidActive, false);
  assert.equal(g.gardenWave, 0);
});

test('follow a ranged attacker beyond the bite radius and plant one bomb under the hovering caster', () => {
  const { g, h, p, x } = garden('');
  const k = Object.assign(g.makeKrek(1, false, 9), {
    raid: true, x: p.x + 58, y: g.surfaceY(p.x) - 26, vx: 0, vy: 0, hp: 2, maxHp: 2
  });
  touch(h); join(g, [k]);
  assert.equal(label(g), 'DRAG RIGHT / CASTER');
  const path = g.guideMap.floors[g.guideMap.here].path;
  const gap = path.find(a => Math.abs(a.x - x - 16) < 2);
  gap.wet = true;
  assert.equal(g.levelGuideObjective().action, undefined);
  gap.wet = false;
  const biter = bird(g, 8);
  g.floatKrek.push(biter);
  assert.equal(g.levelGuideObjective().target, biter);
  g.floatKrek.pop();
  k.kind = 4; k.x = p.x + 34;
  assert.equal(label(g), 'DRAG RIGHT / CASTER');
  k.kind = 10; k.draining = true;
  assert.equal(label(g), 'DRAG RIGHT / LEECH');
  k.kind = 9; k.x = p.x + 58; k.draining = false;
  stand(g, k.x);
  assert.equal(label(g), 'TAP TO BOMB');
  h.pointer('pointerdown', 650, 230); h.pointer('pointerup', 650, 230);
  assert.equal(g.bombs.length, 1);
  g.bombCool = 0;
  assert.equal(g.levelGuideObjective().help, undefined, 'one planted bomb already reaches the caster');
  for (let i = 0; i < 62; i++) g.updateBombs(dt);
  assert.ok(k.hp < 2, 'the real blast hit the hovering target');
});

test('a shield beetle takes the hit from the open side, including the first Sligo throw', () => {
  const h = load();
  h.elements.get('c').getBoundingClientRect = () => ({ left: 0, top: 0, width: 584, height: 780 });
  for (const [i, id] of ['mech', 'runner', 'herbalist', 'polge', 'bulwark', 'sligo'].entries()) {
    const { g, x, p } = garden('', h, id), side = i % 2 ? -1 : 1;
    p.x = x;
    const k = Object.assign(g.makeKrek(side, false, 5), {
      raid: true, x: x + side * 6, y: g.P.y - 16, vx: 0, vy: 0, target: p
    });
    touch(h); join(g, [k]);
    assert.equal(g.levelGuideObjective().action, side === 1 ? 'right' : 'left', id);
    if (id === 'sligo') {
      stand(g, k.x + side * 4);
      assert.equal(label(g), 'DRAG LEFT A BIT');
    }
    stand(g, k.x + side * 13);
    assert.equal(label(g), id === 'mech' ? 'TAP TO BOMB' : 'TAP THE PEST', id);
    const tap = [(k.x - g.camX) * 4, (k.y - g.camY) * 4];
    h.pointer('pointerdown', ...tap); h.pointer('pointerup', ...tap);
    for (let j = 0; j < 65 && k.hp === 2; j++) {
      h.advance(1000 * dt); g.tSec += dt; g.updateCairnCombat(dt); g.updateBombs(dt);
    }
    assert.ok(k.hp < 2 && !k.guard, id);
  }
});

test('a short step puts Pølge back in jab range without crossing the beetle again', () => {
  for (const side of [-1, 1]) {
    const { g, h, x, p } = garden('', load(), 'polge');
    h.elements.get('c').getBoundingClientRect = () => ({ left: 0, top: 0, width: 584, height: 780 });
    const k = Object.assign(g.makeKrek(side, false, 5), {
      raid: true, x, y: g.P.y - 11, vx: 0, vy: 0, face: side, target: p, hp: 2, maxHp: 2
    });
    p.x = x;
    touch(h); join(g, [k]); stand(g, x - side * 19);
    assert.equal(label(g), side > 0 ? 'DRAG RIGHT A BIT' : 'DRAG LEFT A BIT');
    h.pointer('pointerdown', 300, 320, 33);
    h.pointer('pointermove', 300 + side * 36, 320, 33);
    // A brief drag, then let momentum settle before the tap.
    for (let i = 0; i < 22; i++) {
      if (i === 5) h.pointer('pointerup', 300 + side * 36, 320, 33);
      h.advance(1000 * dt); g.tSec += dt;
      g.updatePlayer(dt, g.readInput());
    }
    assert.ok((k.x - g.P.x) * k.face > 0);
    assert.equal(label(g), 'TAP THE PEST');
    const tap = [(k.x - g.camX) * 4, (k.y - g.camY) * 4];
    h.pointer('pointerdown', ...tap); h.pointer('pointerup', ...tap);
    assert.ok(k.hp < 1.6 && !k.guard);
  }
});

test('no step through a shield into a warned strike, water, contact damage or a covered target', () => {
  const { g, h, x } = garden(''); touch(h);
  const k = bird(g, 6, { kind: 5, face: -1 });
  join(g, [k]);
  assert.equal(label(g), 'DRAG RIGHT A BIT');
  g.runHazards = [{ type: 'root', x: x + 14, y: g.P.y, r: 5, tell: .4 }];
  assert.equal(g.levelGuideObjective().action, undefined);
  g.runHazards = [];
  const step = g.guideMap.floors[g.guideMap.here].path.find(a => Math.abs(a.x - x - 12) < 2);
  step.wet = true; assert.equal(g.levelGuideObjective().action, undefined);
  step.wet = false; g.rogueRun.difficulty = 'hard';
  assert.ok(g.campaignDamageMode()); assert.equal(g.levelGuideObjective().action, undefined);
  g.rogueRun.difficulty = 'medium'; assert.equal(label(g), 'DRAG RIGHT A BIT');
  g.bombs = [{ st: 'planted', x: x + 12, y: g.P.y - 2 }];
  assert.equal(g.levelGuideObjective().help, undefined);
});

test('each primary attack reaches the caster when prompted, and a boxer just outside jab range takes a short step', () => {
  const h = load();
  h.elements.get('c').getBoundingClientRect = () => ({ left: 0, top: 0, width: 584, height: 780 });
  for (const [id, dx] of [['herbalist', 50], ['sligo', 40], ['runner', 24], ['bulwark', 24], ['polge', 9]]) {
    const { g, x, p } = garden('', h, id);
    p.x = x - 16;
    const k = Object.assign(g.makeKrek(1, false, 9), {
      raid: true, x: x + 43, y: g.P.y - 26, vx: 0, vy: 0, hp: 2, maxHp: 2
    });
    touch(h); join(g, [k]); stand(g, k.x - dx);
    if (id === 'polge') {
      stand(g, k.x - 20);
      assert.equal(label(g), 'DRAG RIGHT A BIT');
      h.key('keydown', 'ArrowRight'); h.key('keyup', 'ArrowRight');
      assert.equal(label(g), 'STEP RIGHT');
      touch(h); stand(g, k.x - dx);
    }
    assert.equal(label(g), 'TAP THE PEST', id);
    const sx = (k.x - g.camX) * 4, sy = (k.y - g.camY) * 4;
    h.pointer('pointerdown', sx, sy); h.pointer('pointerup', sx, sy);
    for (let i = 0; i < 45 && k.hp === 2; i++) {
      h.advance(1000 * dt); g.tSec += dt;
      g.updateCairnCombat(dt); g.updateBombs(dt);
    }
    assert.ok(k.hp < 2, id);
  }
});

test('a tap hint waits for the local attack, including kit timers and the two throws already in flight', () => {
  const h = load();
  for (const id of ['mech', 'runner', 'bulwark', 'herbalist', 'polge', 'sligo']) {
    const { g, p } = garden('swarm', h, id);
    const k = bird(g, 6, { kind: 1, y: g.P.y - 12, patrol: true, raid: false, attackTarget: p });
    touch(h); join(g, [], 4); g.floatKrek.push(k);
    const ready = id === 'mech' ? 'TAP TO BOMB' : 'TAP THE PEST';
    assert.equal(label(g), ready, id);
    g.bombCool = .5;
    assert.equal(label(g), 'SCARE 4 BIRDS', id);
    g.bombCool = 0;
    if (id === 'sligo' || id === 'mech') {
      g.bombs = [{ st: 'fly' }, { st: 'fly' }];
      assert.equal(label(g), 'SCARE 4 BIRDS', id);
      g.bombs.pop();
    }
    if (id === 'bulwark' || id === 'herbalist') {
      const kit = id === 'bulwark' ? 'cairn' : 'mycel';
      g.rogueRun[kit] = { primaryCool: .4 };
      assert.equal(label(g), 'SCARE 4 BIRDS', id);
      g.rogueRun[kit].primaryCool = 0;
      g.P.st = 'task'; assert.equal(label(g), 'SCARE 4 BIRDS', id);
      g.P.st = 'free';
    }
    assert.equal(label(g), ready, id);
  }
});

test('the arrow clears the full native cell of a thorn caster, dew leech or rammer, even at the bottom of its bob', () => {
  const { g, p, x } = garden('swarm');
  join(g, [], 4);
  for (const dx of [6, 22]) for (const kind of [9, 10, 11]) {
    p.x = x + dx;
    const k = bird(g, dx, { raid: false, patrol: true, kind, target: p, windup: .3, attackTarget: p });
    g.floatKrek = [k];
    const q = g.levelGuideObjective();
    assert.equal(q.target, k);
    const cellTop = Math.round(k.y - g.camY) + 5 - 31;
    const pixels = [];
    g.ctx.fillRect = (x, y, w, h) => { if (w === 1 && h === 1) pixels.push(y); };
    g.tSec = Math.PI / 10;
    g.beginGuideLabels(); g.drawLevelGuide(0);
    assert.ok(pixels.length && Math.max(...pixels) < cellTop, 'kind ' + kind + ' at ' + dx);
  }
});

test('a sleeping nest keeps its wake countdown and a nearby gardener can see when to attack', () => {
  const { g, h } = garden('roost'), k = bird(g, 7, { roost: 8, perch: g.P.y - 5, y: g.P.y - 5 });
  touch(h); join(g, [k]); assert.equal(label(g), 'TAP TO BOMB');
  k.roost = 2.8; assert.equal(label(g), 'THEY WAKE IN 3');
  k.roost = 8; k.x += 80; assert.equal(label(g), 'HIT THEM ASLEEP');
});

function diver(g) {
  const k = Object.assign(g.makeKrek(-1, false, 2), { x: g.P.x - 20, y: g.P.y - 60, diver: .4, raid: true, diveCool: 0 });
  join(g, [k]);
  assert.ok(g.updatePestDive(k, dt));
  assert.equal(k.divePhase, 1);
  return g.runHazards.find(a => a.id === k.diveHazard);
}

test('show the safe side of a real dive, keep it across snapshots and never send someone back through the fall', () => {
  const { h, g } = garden('divers'), { x, y } = g.P;
  touch(h); g.P.face = 1;
  const gust = diver(g);
  const other = g.addRunHazard('gust', x + 20, 11, .2, 0, x, y - 40, y);
  assert.equal(label(g), 'DRAG LEFT / 1 BIRD');
  assert.equal(g.guideArrow(g.levelGuideObjective(), 15).dir, 'left');
  other.tell = 0;
  g.runHazards = [{ ...gust }]; g.floatKrek = [{ ...g.floatKrek[0] }];
  assert.equal(label(g), 'DRAG LEFT / 1 BIRD', 'the older gust on the right expired');
  const obstacle = g.addRunHazard('gust', x - 18, 7, .6, 0, x, y - 40, y);
  assert.equal(label(g), 'DODGE THE LAST', 'the route is blocked, no abrupt reversal');
  obstacle.tell = 0;
  g.P.x = x - gust.r; assert.equal(label(g), 'DODGE THE LAST');
  g.P.x = x; g.P.y = y - 22; assert.equal(label(g), 'DODGE THE LAST', 'another gallery');
  g.P.y = y; g.floatKrek[0].divePhase = 3;
  assert.equal(label(g), 'DODGE THE LAST', 'already landed and waiting for the other phone');
  g.floatKrek[0].divePhase = 2; g.runHazards = [];
  assert.equal(label(g), 'DODGE THE LAST', 'interrupted warning');
});

test('a diving bird shared with a friend calls for a step only on the phone in danger', () => {
  const { host, guest, sync, place, phone } = pair(2), x = host.levelOriginX(2) + 38;
  Object.assign(host.rogueRun, { seed: 1, plantedThisWorld: true });
  host.gardenPlots = [plot({ id: 1, x: x + 6, moisture: 1 })];
  Object.assign(host, { gardenWave: 0, runActive: true, floatKrek: [], runHazards: [] });
  stand(host, x); sync(); stand(guest, x + 42); touch(phone);
  place({ x: guest.P.x, y: guest.P.y - 12 });
  const gust = diver(host);
  assert.equal(gust.x, x); sync(); stand(guest, x + 42);
  assert.match(label(host), /^RUN (LEFT|RIGHT)/);
  assert.equal(label(guest), 'DODGE THE LAST');
  stand(guest, x); assert.match(label(guest), /^DRAG (LEFT|RIGHT)/);
  stand(host, x + 42); assert.equal(label(host), 'DODGE THE LAST');
  gust.tell = 0; sync(); assert.equal(label(guest), 'DODGE THE LAST');
});

// A planted garden without ambient patrols. Read the painted words five
// times a second, then allow a third of a second before moving a thumb.
// There is no aim assistance or contact with the birds from this driver.
function defend(kind, classId, h) {
  const { g, p } = garden(kind, h, classId), incoming = [], actions = new Set();
  // Portrait cards hang below the action. The harness otherwise gives
  // every element the same full-screen rectangle, covering the guide.
  h.elements.get('c').getBoundingClientRect = () => ({ left: 0, top: 0, width: 584, height: 780 });
  h.elements.get('perkMenu').getBoundingClientRect = () => ({ left: 12, top: 624, right: 572, bottom: 764 });
  touch(h); g.gardenRaidT = .2;
  let last = '', lastMove = -30, stop = 0, active = false;
  function lift() { if (stop) { h.pointer('pointerup', 300, 280, 17); stop = 0; } }
  for (let tick = 0; tick < 30 * 30; tick++) {
    if (stop && tick >= stop) lift();
    if (tick % 6 === 0) {
      const words = label(g) || '', action = /^(DRAG LEFT|DRAG RIGHT|SWIPE UP)/.exec(words)?.[1];
      if (action && (last !== action || tick - lastMove >= 26)) {
        incoming.push({ at: tick + 10, action }); lastMove = tick;
      }
      last = action;
    }
    if (incoming[0]?.at === tick) {
      const { action } = incoming.shift(); actions.add(action);
      lift(); h.pointer('pointerdown', 300, 280, 17);
      if (action === 'SWIPE UP') {
        h.pointer('pointermove', 300, 220, 17); h.pointer('pointerup', 300, 220, 17);
      } else {
        h.pointer('pointermove', action === 'DRAG LEFT' ? 262 : 338, 280, 17);
        stop = tick + 13;
      }
    }
    h.advance(1000 * dt); g.tSec += dt; g.runElapsed += dt; g.rogueRun.worldElapsed += dt;
    g.updatePlayer(dt, g.readInput()); g.updateGardenFun(dt); g.updateRunHazards(dt); g.updateKrek(dt); g.updateBombs(dt);
    g.camX = Math.round(g.P.x - 73); g.camY = Math.round(g.P.y - 131);
    if (active && !g.gardenRaidActive) break;
    if (g.gardenRaidActive) active = true;
  }
  lift();
  const where = classId + ' ' + kind;
  assert.ok(active && !g.gardenRaidActive && p.health > 0, where);
  assert.equal(g.gardenStats.defended, { swarm: 9, thieves: 6, divers: 7 }[kind], where);
  assert.deepEqual([...actions].sort(), kind === 'thieves' ? ['SWIPE UP'] : ['DRAG LEFT', 'DRAG RIGHT'], where);
  assert.equal(g.bombs.length + g.classShots.length, 0, 'no stray tap after a drag or a jump');
}

test('all six gardeners can follow the phone cues through the two first waves and a later dive', () => {
  const h = load();
  for (const id of ['mech', 'runner', 'bulwark', 'herbalist', 'polge', 'sligo']) {
    for (const kind of ['swarm', 'thieves', 'divers']) defend(kind, id, h);
  }
});
