'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const { pair } = require('./light-pair.cjs');
const { follow, DT } = require('./guide-walker.cjs');

function game(mode) {
  const g = loadGame({ __randomSeed: 42, __pictures: true }).game;
  g.resetRogueRun('SIGNALS', { classId: 'mech', difficulty: 'medium', mode });
  g.runActive = true;
  return g;
}

function stand(g, x, y) {
  Object.assign(g.P, { x, y, vx: 0, vy: 0, grounded: true, wet: false, st: 'free' });
}

function fight(stage, g = game()) {
  g.rogueRun.world = stage;
  g.activeStageLayout = null;
  g.floatKrek = []; g.runEncounters = []; g.gardenWave = 3;
  g.initBossEvent();
  const e = g.bossEvent;
  g.gardenPlots = [plot({ id: 1, x: e.courtX, growth: 1.25, moisture: .8 })];
  stand(g, e.x, e.y);
  assert.ok(g.interactBossEvent());
  g.camX = e.courtX - 96 + .4; g.camY = e.courtY - 96 + .2;
  return { g, k: g.liveBoss(), cue: () => g.levelGuideObjective() };
}

// Watch the native canvases actually painted, including the position of a mirrored picture.
function watch(g) {
  let state = { x: 0, face: 1 }, stack = [];
  const draws = [], fills = [];
  g.ctx = {
    globalAlpha: 1,
    save() { stack.push([state, this.globalAlpha]); state = { ...state }; },
    restore() { [state, this.globalAlpha] = stack.pop(); },
    translate(x, y) { assert.equal(y, 0); state.x += state.face * x; },
    scale(x, y) { assert.equal(y, 1); state.face *= x; },
    drawImage(image, ...args) {
      const key = Object.keys(g.SMALL_ART).find(key => g.SMALL_ART[key][2] === image);
      if (!key) return;
      assert.equal(args.length, 2); assert.ok(args.every(Number.isInteger));
      const x = state.x + state.face * (args[0] + (image.width >> 1)) - (state.face < 0 ? 1 : 0);
      draws.push({ key, image, x, y: args[1] + (image.height >> 1), alpha: this.globalAlpha, face: state.face });
    },
    fillRect(...args) { fills.push(args); }
  };
  return {
    draws, fills, keys: () => draws.map(d => d.key),
    clear() { assert.equal(stack.length, 0); assert.equal(g.ctx.globalAlpha, 1); draws.length = fills.length = 0; }
  };
}

test('holding the first Tend asks for a release, then a fresh press waters exactly once on touch and keyboard', () => {
  for (const touch of [false, true]) {
    const h = loadGame({ __randomSeed: 42, __pictures: true }), g = h.game;
    g.resetRogueRun('ONE SEED', { classId: 'mech' });
    g.runActive = g.sheet2Ready = true; g.gardenSeeds = 1; g.runEncounters = [];
    if (touch) h.window.navigator = { maxTouchPoints: 5 };
    const down = () => {
      if (touch) { h.pointer('pointerdown', 150, 100); h.pointer('pointermove', 150, 170); }
      else h.key('keydown', ' ');
    };
    const up = () => touch ? h.pointer('pointerup', 150, 170) : h.key('keyup', ' ');
    const step = frames => {
      for (let i = 0; i < frames; i++) {
        if (g.rogueRun.choice) h.key('keydown', '1');
        h.tick(1000 / 60);
      }
      return g.levelGuideObjective().text;
    };
    down();
    assert.equal(step(120), touch ? 'LIFT YOUR FINGER' : 'RELEASE SPACE');
    assert.equal(g.gardenPlots.length, 1); assert.ok(g.gardenPlots[0].moisture < .3);
    up(); assert.equal(step(20), touch ? 'DRAG DOWN TO WATER' : 'SPACE TO WATER');
    down(); assert.equal(step(15), 'WATERING');
    up(); assert.equal(step(55), 'SPROUTING');
    assert.ok(g.gardenPlots[0].moisture > .7); assert.equal(g.gardenSeeds, 0);
  }
});

test('a touch screen with a keyboard or controller follows the last play input even between presses', () => {
  const h = loadGame({ __randomSeed: 42 }), g = h.game;
  g.resetRogueRun('SWITCH', { classId: 'runner' });
  g.runActive = true; g.gardenSeeds = 1; g.runEncounters = [];
  stand(g, 0, g.surfaceY(0));
  const pad = { id: 'Joy-Con (L)', mapping: 'standard', connected: true, index: 0, axes: [0, 0, 0, 0], buttons: [] };
  h.window.navigator = { maxTouchPoints: 5, getGamepads: () => [pad] };
  h.document.querySelectorAll = () => [];
  const text = () => g.levelGuideObjective().text;
  assert.equal(text(), 'DRAG DOWN TO PLANT');
  for (const [key, control] of [['ArrowRight', 'SPACE'], ['s', 'S'], ['ArrowDown', 'DOWN'], [' ', 'SPACE']]) {
    h.key('keydown', key); h.key('keyup', key);
    assert.equal(text(), control + ' TO PLANT');
  }
  h.window.navigator.maxTouchPoints = 0;
  h.pointer('pointerdown', 30, 75); h.pointer('pointerup', 30, 75);
  assert.equal(text(), 'DRAG DOWN TO PLANT');
  pad.axes[0] = .6; g.pollPads(); pad.axes[0] = 0; g.pollPads();
  assert.equal(text(), 'TEND TO PLANT');
  h.key('keydown', ' '); h.key('keyup', ' '); g.pollPads();
  assert.equal(text(), 'SPACE TO PLANT');
});

test('the wave arrow turns back to an endangered plant even if another pest is nearer the player', () => {
  const g = game(), player = 280;
  stand(g, player, g.surfaceY(player)); g.camX = player - g.IW / 2; g.camY = g.P.y - 90;
  g.gardenPlots = [plot({ x: 44, growth: 1 })];
  g.gardenWave = 2; g.gardenRaidActive = true; g.rogueRun.raidRemaining = 0;
  const pest = x => ({ x, y: g.surfaceY(x) - 12, hp: 1, raid: true });
  const near = pest(player + 20), thief = { ...pest(60), stolen: 1 }, biting = pest(50);
  g.floatKrek = [near, thief, biting];
  const hint = () => g.levelGuideObjective();
  assert.equal(hint().target, biting); assert.equal(g.guideArrow(hint(), 16).dir, 'left');
  const count = hint().text;
  biting.flee = 1; assert.equal(hint().target, near);
  biting.flee = 0; biting.y -= 60; assert.equal(hint().target, near, 'a different gallery is safe');
  biting.y += 60; g.gardenPlots[0].dead = true;
  assert.equal(hint().target, near); assert.equal(hint().text, count);
});

test('the first real warning and opening in gardens 1 to 19 use the combat clock and never round up a bomb window', () => {
  for (let stage = 1; stage < 20; stage++) {
    const { g, k, cue } = fight(stage);
    assert.equal(cue().text, k.bossName);
    let warning;
    for (let i = 0; i < 600 && !k.exposed; i++) {
      g.updateKrek(1 / 60); g.updateRunHazards(1 / 60);
      if (k.windup > 0) warning = cue().text;
    }
    assert.ok(warning && warning !== k.bossName, k.bossId);
    if (stage === 1) assert.equal(warning, 'DODGE THE ROOTS');
    assert.equal(k.exposed, 2.75, k.bossId);
    assert.equal(cue().text, 'OPEN 2.7S'); assert.equal(cue().target, k);
    k.exposed = 1.999; assert.equal(cue().text, 'OPEN 1.9S');
    k.exposed = .04; assert.equal(cue().text, 'OPEN <0.1S');
    g.rogueRun.classId = 'runner'; assert.equal(cue().text, 'GUARD OPEN');
    g.damagePest(k, 1e6, k.x); assert.equal(k.exposed, 0);
    assert.notEqual(cue().text, 'GUARD OPEN');
  }
});

test('a high shrine leads back to the court before Max sees the opening timer', () => {
  // From a menu-started Max run. The guardian is initially below and right.
  // The way down from this particular ledge begins to the left.
  const seed = 1281637085;
  const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: seed }), g = h.game;
  g.resetRogueRun('HIGH', { classId: 'mech', difficulty: 'easy' });
  g.rogueRun.seed = seed; g.runActive = true; g.activeStageLayout = null; g.initRunStage();
  const e = g.bossEvent;
  assert.equal(e.courtY - e.y, 200);
  g.runEncounters = []; g.floatKrek = []; g.gardenWave = 3;
  g.gardenPlots = [plot({ id: 1, x: e.courtX - 100, growth: 3.2, moisture: .7 })];
  stand(g, e.x + 8, e.y);
  g.P.platform = h.window.MaxStageLayout.at(g.stageLayout(), g.P.x, g.P.y, 1).id;
  g.IW = 146; g.IH = 195; g.camX = g.P.x - 73; g.camY = g.P.y - 80;
  g.growGuideMap();
  while (g.guideMap.done < g.guideMap.floors.length) g.growGuideMap();
  assert.ok(g.interactBossEvent());
  const k = g.liveBoss(), cue = () => g.levelGuideObjective();
  assert.equal(cue().text, k.bossName);
  for (let i = 0; i < 280; i++) { g.updateKrek(DT); g.updateRunHazards(DT); }
  assert.ok(k.exposed > 2 && k.x > g.P.x);
  const q = cue();
  assert.equal(q.text, 'GO DOWN TO FIGHT');
  assert.equal(g.guideArrow(q, 15).dir, 'left');
  assert.deepEqual([q.target.x, q.target.y], [e.courtX, e.courtY]);
  const descent = follow(g, () => {
    g.camX = g.P.x - 73; g.camY = g.P.y - 112;
    g.updateKrek(DT); g.updateRunHazards(DT);
    const next = cue();
    return next.step ? next.target : null;
  }, 88);
  assert.equal(typeof descent, 'number', String(descent));
  assert.equal(g.P.y, e.courtY);
  for (let i = 0; i < 600 && k.exposed < 2; i++) { g.updateKrek(DT); g.updateRunHazards(DT); }
  assert.equal(cue().target, k);
  assert.match(cue().text, /^OPEN [23]\.\dS$/);
});

test('the six guardian objectives follow live contacts, rest during openings and never change the fight', () => {
  for (const [stage, key, text] of [[9, 'wick', 'SNUFF 3 WICKS'], [12, 'spindle', 'HIT BOTH SPOOLS'],
    [13, 'ripe', 'HIT THE STAR FRUIT'], [17, 'dew', 'PICK UP DEW'], [18, 'voice', 'HUSH 3 MUSHROOMS'],
    [19, 'gearSeed', 'BREAK 3 SEEDS']]) {
    const { g, k, cue } = fight(stage), renderer = watch(g);
    k.life = 1.8;
    const state = () => JSON.stringify([g.P, k, g.gardenPlots, g.rogueRun, g.runHazards]);
    const before = state(), q = cue();
    assert.equal(q.text, text);
    const target = q.target;
    assert.ok(k.nodes.includes(target));
    if (stage === 13) {
      assert.equal(target.ripe, true);
      assert.equal(target.x, g.gardenPlots[0].x, 'the correct fruit can sit in the middle of a full plant');
    }
    g.drawSpindleSilk(); g.drawGuardianNodes(.4);
    assert.equal(renderer.draws.length, k.nodes.length);
    if (stage === 12) assert.ok(renderer.fills.length > 10);
    const i = k.nodes.indexOf(target), picture = renderer.draws[i];
    assert.equal(picture.key, key);
    assert.deepEqual([picture.x, picture.y], [Math.round(target.x - g.camX), Math.round(target.y - g.camY)]);
    renderer.clear(); g.drawGuardianNodes(1.1);
    assert.equal(renderer.draws[i].image, picture.image, 'flicker reuses the same picture');
    assert.equal(state(), before);
    if (stage === 13) {
      stand(g, target.x, target.y + 8);
      const arrow = g.guideArrow(cue(), 15);
      assert.equal(arrow.x + 2, picture.x); assert.ok(arrow.y < g.P.y - g.camY - 30);
    }
    k.exposed = 2; renderer.clear(); g.drawGuardianNodes(2);
    assert.equal(renderer.draws[i].alpha, stage === 17 ? 1 : .4);
    assert.equal(cue().target, k);
    k.exposed = 0; renderer.clear();
    if (stage === 17) continue;
    g.guardianBlast(target.x, target.y, 5);
    g.drawGuardianNodes(2.3);
    assert.equal(target.hp, 0);
    assert.notEqual(cue().target, target);
    if (stage === 13) {
      assert.deepEqual(renderer.keys(), []);
      assert.equal(cue().text, 'OPEN 3.4S');
      assert.equal(g.runHazards.length, 0);
    } else if (stage === 18) {
      assert.equal(renderer.draws[i].key, 'hushed');
      assert.ok(renderer.fills.some(f => f[2] === 9 && f[3] === 1), 'seven seconds of silence');
    } else assert.equal(renderer.draws.length, k.nodes.length - 1);
    if (stage !== 13) {
      const remaining = { 9: 'SNUFF 2 WICKS', 12: 'HIT LAST SPOOL', 18: 'HUSH 2 MUSHROOMS', 19: 'BREAK 2 SEEDS' };
      assert.equal(cue().text, remaining[stage]);
      if (k.nodes.length === 3) {
        const next = cue().target;
        g.guardianBlast(next.x, next.y, 5);
        assert.equal(cue().text, { 9: 'SNUFF LAST WICK', 18: 'HUSH LAST MUSHROOM', 19: 'BREAK LAST SEED' }[stage]);
      }
      if (stage === 18) {
        target.quiet = .01;
        g.updateKrek(1 / 60);
        assert.equal(cue().text, 'HUSH 2 MUSHROOMS');
      }
    }
    renderer.clear();
  }
});

test('a late guest sees their own dew, the host sees the other drop, both see the same opening', () => {
  const { ids, host, guest, sync, place } = pair(17);
  const { k, cue } = fight(17, host);
  k.life = 8;
  place(k.nodes[0]); host.updateKrek(1 / 60); sync();
  assert.equal(k.nodes[0].carrier, ids[1]);
  assert.equal(guest.levelGuideObjective().text, 'TAKE DEW TO BOSS');
  assert.equal(guest.levelGuideObjective().target, guest.liveBoss());
  assert.equal(cue().target, k.nodes[1]);
  const renderer = watch(host);
  host.drawGuardianNodes(2);
  const carrier = host.coop.members[ids[1]].avatar;
  assert.equal(renderer.draws[0].y, Math.round(carrier.y - 27 - host.camY));
  place(k); host.updateKrek(1 / 60); sync();
  assert.equal(k.nodes[0].hp, 0); assert.equal(cue().text, 'OPEN 3.4S');
  assert.equal(guest.levelGuideObjective().text, 'GUARD OPEN');
});

test('the shell, echo and healer change the prompt when the player interrupts them', () => {
  for (const stage of [8, 14, 15]) {
    const { g, k, cue } = fight(stage);
    Object.assign(k, { life: 6, windup: 1, healing: stage === 15 });
    const hit = () => g.damagePest(k, .01, k.x + k.face * 5);
    assert.equal(cue().text, { 8: 'HIT FRONT TWICE', 14: 'HIT TO INTERRUPT', 15: 'STOP THE HEAL' }[stage]);
    if (stage === 8) { hit(); assert.equal(cue().text, 'HIT FRONT AGAIN'); }
    hit(); assert.equal(cue().text, 'OPEN 3.4S');
  }
});

function trial(type) {
  const g = game(), y = g.surfaceY(0);
  const e = { type, x: 0, y, id: 4, cost: 1, active: true, note: 0, progress: 0, chargeA: 0, chargeB: 0,
    goalX: 50, goalY: y, carrier: '' };
  g.runEncounters = [e]; g.gardenRaidT = 10;
  g.gardenPlots = [plot({ x: 0, growth: .5 })];
  g.camX = -100.2; g.camY = y - 90.2;
  stand(g, 0, y);
  return { g, e, cue: () => g.levelGuideObjective() };
}

test('Echo Nest lights the actual next egg and gets out of the way of waves and the last chance', () => {
  const { g, e, cue } = trial('echo'), renderer = watch(g);
  g.gardenPlots[0].dead = true; g.rogueRun.fell = 1; g.rogueRun.worldElapsed = 0;
  assert.equal(cue().urgent, true); assert.notEqual(cue().id, 'trial');
  g.gardenPlots[0].dead = false; g.rogueRun.fell = 0;
  for (const note of [0, 1, 2]) {
    assert.equal(cue().text, 'HIT THE LIT EGG');
    const target = cue().target;
    assert.equal(target.x, (note - 1) * 23);
    assert.equal(target.y, e.y - 8);
    const arrow = g.guideArrow(cue(), 15);
    assert.equal(arrow.x + 2, Math.round(target.x - g.camX));
    if (note === 1) assert.ok(arrow.y < g.P.y - g.camY - 30, 'the central egg is behind the gardener');
    renderer.clear(); g.drawTrialTargets(.5);
    assert.equal(renderer.draws.length, 3);
    assert.equal(renderer.keys().indexOf('liveEgg'), note);
    assert.equal(renderer.draws[note].x, Math.round(target.x - g.camX));
    g.gardenRaidT = 2; assert.equal(cue().id, 'warning'); g.gardenRaidT = 10;
    g.gardenRaidActive = true; assert.equal(cue().id, 'raid'); g.gardenRaidActive = false;
    g.encounterBlast(target.x, target.y, 5); g.updateEncounters(.5);
    assert.equal(e.progress, note + 1);
  }
  renderer.clear(); g.drawTrialTargets(.5);
  assert.deepEqual(renderer.keys(), []); assert.notEqual(cue().id, 'trial');
});

test('Rain Loom asks the player to hold on a bed until full and the relay turns its arrow around at pickup', () => {
  const { g, e, cue } = trial('loom'), renderer = watch(g);
  assert.equal(cue().text, 'STAND ON A BED');
  g.heldSpace = true; stand(g, 8, e.y); g.updateEncounters(1.8);
  assert.equal(cue().text, 'HOLD SPACE');
  assert.equal(cue().target.x, 8); g.drawTrialTargets(.3);
  assert.deepEqual(renderer.keys(), ['bed', 'bed']);
  assert.ok(renderer.fills.some(f => f[2] === 6 && f[3] === 1 && f[1] < g.P.y - g.camY - 30));
  g.updateEncounters(.2); assert.equal(cue().target.x, -8); assert.equal(cue().text, 'SWITCH BEDS');
  stand(g, -8, e.y); g.updateEncounters(1.7); assert.ok(e.done);
  const relay = trial('relay');
  assert.equal(relay.cue().target.x, relay.e.goalX); assert.equal(relay.cue().text, 'FETCH THE DEW');
  stand(relay.g, relay.e.goalX, relay.e.goalY); relay.g.updateEncounters(1 / 60);
  assert.equal(relay.cue().target.x, relay.e.x); assert.equal(relay.cue().text, 'BRING DEW BACK');
  stand(relay.g, relay.e.x, relay.e.y); relay.g.updateEncounters(1 / 60);
  assert.equal(relay.e.done, true); assert.notEqual(relay.cue().id, 'trial');
});

test('two gardeners at Rain Loom see opposite beds and fill them together', () => {
  const { ids, host, guest, sync, place } = pair(5);
  host.initBossEvent();
  const x = host.P.x, y = host.surfaceY(x);
  const e = { type: 'loom', x, y, id: 10, cost: 1, duration: 4, active: true, progress: 0, chargeA: 0, chargeB: 0 };
  host.runEncounters = [e]; host.gardenRaidT = 10;
  stand(host, x, y); place({ x: x - 8, y: y - 12 });
  const partner = host.coop.members[ids[1]].avatar;
  Object.assign(partner, { gardenTend: true, grounded: true, wet: true });
  host.updateEncounters(.1); assert.equal(e.chargeA, 0);
  partner.wet = false;
  assert.equal(host.levelGuideObjective().target.x, x + 8);
  stand(host, x + 8, y); host.heldSpace = true;
  host.updateEncounters(1); sync();
  assert.equal(guest.levelGuideObjective().target.x, x - 8);
  assert.equal(host.levelGuideObjective().target.x, x + 8);
  assert.equal(e.chargeA, 1); assert.equal(e.chargeB, 1);
  host.updateEncounters(.65); assert.equal(e.done, true);
});

test('High Tide masks, Night Relay heat and the Mycel dart select their own native pictures', () => {
  const tide = game('high-tide'), tr = watch(tide);
  for (const [q, key, mask] of [[tide.highTideBoons()[0], 'bud', 'boonMask'], [tide.highTidePods()[0], 'dew', 'dewMask']]) {
    tide.camX = q.x - 42.2; tide.camY = q.y - 40.2;
    const shown = () => {
      tr.clear(); tide.drawHighTideWorld(1);
      return tr.draws.some(d => d.key === key && d.x === 42 && d.y === 32);
    };
    assert.equal(shown(), true);
    tide.rogueRun.survival[mask] |= q.bit; assert.equal(shown(), false);
  }
  const relay = game('night-relay'), rr = watch(relay), s = relay.rogueRun.survival;
  relay.drawNightRelay(1); assert.deepEqual(rr.keys(), ['lantern']);
  s.carrier = 'solo'; s.heat = relay.relayProfile().heat * .73; rr.clear(); relay.drawNightRelay(2);
  assert.deepEqual(rr.keys(), ['hotLantern']);
  assert.equal(rr.draws[0].y, Math.round(s.y - relay.camY) - 27);
  const g = game(), r = watch(g);
  g.camX = g.camY = .1;
  g.classShots = [{ kind: 'spore', x: 25, y: 23, vx: -150, vy: 0 }];
  g.drawClassShots();
  assert.deepEqual(r.keys(), ['dart']); assert.equal(r.draws[0].face, -1);
  assert.deepEqual(r.fills, [[30, 23, 1, 1], [35, 23, 1, 1]]);
  r.clear(); g.classShots[0].kind = 'needle'; g.drawClassShots();
  assert.deepEqual(r.keys(), []); assert.equal(r.fills.length, 7);
});
