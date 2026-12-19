const { test } = require('node:test');
const assert = require('node:assert/strict');
const classes = require('../max-classes.js');
const { loadGame, plot } = require('./game-harness.cjs');
const ids = [1, 2, 3, 4].map(i => `${i}`.repeat(8) + '-' + `${i}`.repeat(4) + '-4' + `${i}`.repeat(3) + '-8' + `${i}`.repeat(3) + '-' + `${i}`.repeat(12));

function fresh(classId = 'mech', skinId = 'original', difficulty) {
  const h = loadGame(); h.game.resetRogueRun('test', { classId, skinId, difficulty });
  h.game.gardenRaidT = h.game.krekSpawnT = 9999;
  return h;
}

function party(classIds = classes.all.map(c => c.id)) {
  const members = ids.map((id, i) => ({ id, slot: i + 1, ready: true }));
  const loadouts = Object.fromEntries(ids.map((id, i) => [id, { classId: classIds[i], skinId: ['moon', 'tide', 'ember', 'moss'][i] }]));
  const room = { id: 'room', host: ids[0], members };
  const players = ids.map(id => {
    const h = loadGame(), pending = [];
    const network = { room, loadouts, user: { id }, host: id === ids[0], action(type, data) { pending.push({ id: pending.length + 1, type, ...data }); return true; }, tick() {}, fail(reason) { throw Error(reason); } };
    h.game.beginCoop(network); h.game.gardenRaidT = h.game.krekSpawnT = 9999; return { ...h, pending };
  });
  function sync() { const state = JSON.parse(JSON.stringify(players[0].game.coopCapture())); players.slice(1).forEach(p => p.game.coopState(state)); return state; }
  function send(index, override = {}) { const p = players[index]; players[0].game.coopInput(ids[index], { avatar: { ...JSON.parse(JSON.stringify(p.game.coopAvatar())), ...override }, actions: p.pending }); }
  return { players, sync, send };
}

function tap(h, wx, wy, ms = 60) {
  const g = h.game, x = (wx - g.camX) * 960 / g.IW, y = (wy - g.camY) * 540 / g.IH;
  h.pointer('pointerdown', x, y); h.advance(ms); h.pointer('pointerup', x, y);
}

function holdHero(h, pointerId = 7) {
  const g = h.game, x = (g.P.x - g.camX) * 960 / g.IW, y = (g.P.y - 5 - g.camY) * 540 / g.IH;
  const point = (type, dx = 0, dy = 0) => h.pointer(type, x + dx, y + dy, pointerId);
  point('pointerdown'); h.advance(260);
  return point;
}

function slide(h, dx, dy = 0) {
  const point = holdHero(h);
  point('pointermove', dx, dy); point('pointerup', dx, dy);
}

test('a held touch selects the actual secondary without steering, throwing or firing the special', () => {
  for (const classId of ['mech', 'runner', 'bulwark', 'herbalist', 'polge']) {
    const secondary = classes.skillLoadouts.options(classId).secondary[1][0];
    const h = loadGame(), g = h.game;
    g.resetRogueRun('touch', { classId, skills: { secondary } });
    const s = g.loadoutSkillState('secondary'), spec = g.loadoutSkillSpec('secondary');
    s.q[s.resource] = spec.cost;
    const k = Object.assign(g.makeKrek(1, false, 1), { x: g.P.x + 12, y: g.P.y - 12, hp: 100, maxHp: 100 });
    g.floatKrek = [k];
    const point = holdHero(h);
    point('pointermove', -55);
    assert.equal(g.readInput().axis, 0); assert.equal(k.hp, 100);
    point('pointerup', -55);
    assert.ok(k.hp < 100, classId); assert.equal(s.q[s.resource], 0);
    assert.equal(s.q[s.key], spec.cd); assert.equal(g.P.skillCool, 0);
    assert.equal(g.dodgeBuf, 0); assert.equal(g.bombs.length, 0);
  }
});

test('independent steering works before and during the skill hold; cancel and centre spend nothing', () => {
  for (const first of [true, false]) {
    const h = fresh('mech'), g = h.game, q = g.engineerState();
    q.charge = 2;
    const steer = () => { h.pointer('pointerdown', 800, 40); h.pointer('pointermove', 860, 40); };
    if (first) steer();
    const point = holdHero(h);
    if (!first) steer();
    point('pointermove', -50);
    assert.equal(g.readInput().axis, 1);
    h.pointer('pointerup', 860, 40);
    assert.equal(g.readInput().axis, 0);
    point('pointermove'); point('pointerup');
    assert.equal(q.charge, 2); assert.equal(g.P.secondaryCool, 0);
    const cancel = holdHero(h);
    cancel('pointermove', -50); cancel('pointercancel'); cancel('pointerup', -50);
    assert.equal(q.charge, 2); assert.equal(g.bombs.length, 0);
    slide(h, -50); assert.equal(q.charge, 1); assert.equal(q.fanCool, 6);
  }
});

test('Rattus can hold and release latch or Driving, and interruption never commits a charged kick', () => {
  const h = fresh('runner'), g = h.game, q = g.wrestlerState();
  const k = Object.assign(g.makeKrek(1, false, 0), { x: g.P.x + 45, y: g.P.y - 12, hp: 100 });
  g.floatKrek = [k];
  const latch = holdHero(h);
  latch('pointermove', -45); assert.equal(q.latchPhase, 1);
  latch('pointerup', -45); assert.equal(q.latchPhase, 0);
  for (const end of ['pointercancel', 'lostpointercapture', 'centre', 'blur', 'visibilitychange', 'pointerup']) {
    const actor = fresh('runner'), game = actor.game, state = game.wrestlerState();
    state.momentum = 60;
    const point = holdHero(actor);
    point('pointermove', 50); assert.equal(state.drivePhase, 1);
    actor.advance(350);
    if (end === 'centre') point('pointermove');
    else if (end.startsWith('pointer') || end === 'lostpointercapture') point(end, 50);
    else actor.emit(end);
    point('pointerup', 50);
    assert.equal(state.drivePhase, end === 'pointerup' ? 2 : 0, end);
    assert.equal(state.momentum, end === 'pointerup' ? 15 : 60, end);
  }
});

test('utility reaches the host once, toggles Brace locally, and lets Mycel drift', () => {
  const { players, sync, send } = party(['runner', 'mech', 'bulwark', 'herbalist']), host = players[0].game;
  const owner = host.coop.members[ids[1]], bot = host.ensureCompanion(owner);
  const plant = plot({ id: 1, x: owner.avatar.x + 55, health: .45 });
  host.gardenPlots = [plant]; sync();
  slide(players[1], 55);
  assert.deepEqual(players[1].pending.map(a => a.type), ['utility']);
  send(1); send(1); assert.equal(bot.state.target, plant); assert.equal(bot.state.water, .35);
  const tank = fresh('bulwark');
  slide(tank, 50); assert.ok(tank.game.cairnBraceActive());
  slide(tank, 50); assert.equal(tank.game.cairnState().braceT, 0);
  const medic = fresh('herbalist');
  slide(medic, 50); assert.equal(medic.game.mycelState().drift.phase, 1);
});

test('the touch lantern drives actual pest defence on the live MASTER at different frame rates', () => {
  const { map, masterNodeId } = require('../master-source.json');
  for (const hz of [30, 120]) {
    const h = loadGame({ __masterMap: { ...map, masterNodeId, art: map.exportPath } }), g = h.game;
    g.resetRogueRun('touch', { classId: 'mech' });
    slide(h, 0, -45);
    for (let i = 0; i < hz; i++) h.tick(1000 / hz);
    assert.ok(g.P.lampLit > .45);
    const k = Object.assign(g.makeKrek(1, false, 1), { x: g.P.x + 22, y: g.P.y - 12 });
    g.floatKrek = [k]; h.tick(1000 / hz);
    assert.equal(k.lampCooldown, 7); assert.ok(k.flee > 0);
  }
});

test('vertical skill slides respect ownership and leave jump and Tend alone; ordinary swipes still jump', () => {
  const tank = fresh('bulwark'), g = tank.game;
  slide(tank, 0, 42); assert.equal(g.P.st, 'free'); assert.equal(g.gardenPress, false);
  g.rogueRun.shovel = true;
  slide(tank, 0, 42); assert.equal(g.P.st, 'burrow'); assert.equal(g.gardenPress, false);
  const h = fresh('sligo', 'sligo'), s = h.game;
  slide(h, 0, -44); assert.equal(s.lampToggle, true); assert.equal(s.jumpBuf, 0);
  const c = s.sligoColony(); s.sligoFeed(c, c.bodies[0], 20); c.bodies[1].x += 48;
  slide(h, 44); assert.equal(c.active, 2);
  const b = fresh('mech'), f = b.game;
  const x = (f.P.x - f.camX) * 960 / f.IW, y = (f.P.y - 5 - f.camY) * 540 / f.IH;
  b.pointer('pointerdown', x, y); b.advance(80); b.pointer('pointermove', x, y - 42);
  b.advance(260); b.pointer('pointerup', x, y - 42);
  assert.ok(f.jumpBuf > 0); assert.equal(f.lampToggle, false);
});

test('tapping a character fires its funded class skill and never bombs its own feet', () => {
  for (const kit of classes.all) {
    const h = fresh(kit.id), g = h.game, p = plot({ id: 1, x: g.P.x + 10, health: .5, moisture: .3 }); g.gardenPlots = [p];
    if (kit.id === 'mech') { Object.assign(g.ensureCompanion().state, { x: g.P.x - 20, water: 1 }); g.engineerState().charge = 3; }
    if(kit.id==='bulwark')g.cairnState().strata=3;
    if(kit.id==='herbalist')g.mycelState().culture=4;
    tap(h, g.P.x, g.P.y - 3);
    assert.equal(g.bombs.length, 0, kit.id);
    if (kit.id === 'mech') { assert.equal(g.companion.state.dispatchT, 0); assert.equal(g.engineerState().charge, 0); assert.equal(g.engineerState().overloadWindup, .4); assert.equal(g.P.skillCool, 18); }
    if (kit.id === 'runner') assert.equal(g.P.pounce, 1);
    if (kit.id === 'bulwark') { assert.equal(g.P.brace, 0); assert.equal(g.P.skillCool, 0);assert.equal(g.cairnState().ridgeReserved,3);assert.equal(g.cairnState().strata,3); }
    if (kit.id === 'herbalist') {
      const q = g.mycelState();
      assert.equal(q.culture, 0); assert.equal(q.bloom.pulseMask, 0);
      assert.equal(p.health, .5, 'acceptance schedules Bloom without healing');
      g.updateMycelCombat(0);
      assert.ok(Math.abs(p.health - .54) < 1e-9);
      assert.ok(Math.abs(p.moisture - .35) < 1e-9);
      assert.equal(q.bloom.pulseMask, 1); assert.equal(g.P.skillCool, 12);
    }
    if (kit.id === 'sligo') { assert.equal(g.P.tun, 3); assert.equal(g.P.skillCool, 0, 'a tun cools from its end'); }
    const cool = g.P.skillCool;
    tap(h, g.P.x, g.P.y - 3); assert.ok(g.P.skillDenied > 0);
    g.P.skillDenied = 0; h.key('keydown', 'e');
    assert.equal(g.bombs.length, 0); assert.equal(g.P.skillCool, cool); assert.ok(g.P.skillDenied > 0);
    g.P.skillDenied = 0; tap(h, g.P.x, g.P.y - 3, 700);
    assert.equal(g.bombs.length, 0); assert.equal(g.P.skillCool, cool); assert.equal(g.P.skillDenied, 0);
  }
  const h = fresh('bulwark'), g = h.game;
  g.cairnState().strata=3;
  h.key('keydown', 'e', true); assert.equal(g.P.brace, 0); assert.equal(g.P.skillCool, 0);
  h.key('keydown', 'e'); assert.equal(g.P.brace, 0); assert.equal(g.P.skillCool, 0);assert.equal(g.cairnState().ridgeReserved,3); assert.equal(g.bombs.length, 0);
  h.advance(500);g.updateCairnCombat(.1);assert.equal(g.cairnState().strata,0);assert.equal(g.cairnState().ridgePhase,2);assert.equal(g.P.skillCool,20);
});

test('guest brace and bloom run on the host with the guest’s class, cooldown and position', () => {
  const { players, sync, send } = party(), host = players[0].game, guard = players[2], m = host.coop.members[ids[2]];
  const p = plot({ id: 1, x: m.avatar.x, moisture: .9 }); host.gardenPlots = [p]; sync();
  assert.equal(guard.game.useClassUtility(), true); assert.equal(guard.pending.at(-1).type, 'utility');
  assert.equal(guard.game.gardenPlots[0].health, 1); assert.equal(guard.game.booms.length, 0);
  send(2); assert.equal(m.braceUntil, 13000); assert.equal(m.cairn.utilityCool, 10);assert.equal(m.cairn.specialCool,0);
  host.biteGarden({ kind: 0 }, p, 0); assert.ok(Math.abs(p.health - .965) < 1e-9); assert.equal(host.rogueRun.classId, 'mech');
  players[0].advance(1000);
  host.coopInput(ids[2], { actions: [{ id: m.ack + 1, type: 'utility',phase:'start',utilityTag:2, world: 1, x: m.avatar.x, y: m.avatar.y }] });
  assert.equal(m.ack, 2); assert.equal(m.braceUntil, 13000);assert.ok(m.cairn.utilityCool>8);assert.equal(m.cairn.specialCool,0);
  guard.game.P.x += 10; guard.game.P.y = guard.game.surfaceY(guard.game.P.x); send(2);
  assert.equal(m.braceUntil, 0); p.health = 1; host.biteGarden({ kind: 0 }, p, 0); assert.ok(Math.abs(p.health - .93) < 1e-9);
  const medic = players[3], member = host.coop.members[ids[3]], q = plot({ id: 2, x: member.avatar.x, health: .3 });
  host.gardenPlots = [q]; host.mycelState(member).culture = 4; sync();
  assert.equal(medic.game.useClassSkill(), true); assert.equal(medic.game.gardenPlots[0].health, .3);
  send(3);
  assert.equal(member.mycel.culture, 0); assert.equal(member.mycel.specialCool, 12);
  assert.equal(member.mycel.bloom.x, member.avatar.x);
  assert.equal(member.mycel.bloom.y, member.avatar.y - 12);
  assert.equal(q.health, .3, 'host acceptance schedules the guest Bloom');
  host.updateMycelCombat(0);
  assert.ok(Math.abs(q.health - .34) < 1e-9);
  host.updateMycelCombat(0);
  assert.ok(Math.abs(q.health - .34) < 1e-9, 'the same pulse cannot restore twice');
  assert.equal(host.rogueRun.classId, 'mech');
});

test('a Mech guest dispatches its own rover through the host; other classes’ forged skills never create a rover', () => {
  const { players, sync, send } = party(['runner', 'mech', 'bulwark', 'herbalist']), host = players[0].game;
  const owner = host.coop.members[ids[1]], bot = host.ensureCompanion(owner), A = plot({ id: 1, x: owner.avatar.x + 60, health: .5 });
  host.gardenPlots = [A]; sync();
  assert.ok(players[1].game.companion);
  assert.equal(players[1].game.useClassUtility(), true); assert.equal(players[1].game.P.utilityCool, 8); assert.equal(players[1].game.P.skillCool, 0);
  send(1);
  assert.equal(bot.state.target, A); assert.equal(bot.state.water, .35); assert.equal(host.companion, null); assert.equal(host.rogueRun.classId, 'runner');
  const tank = host.coop.members[ids[2]];
  host.coopInput(ids[2], { actions: [{ id: tank.ack + 1, type: 'skill', world: 1, x: tank.avatar.x, y: tank.avatar.y }] });
  assert.equal(tank.ack, 1);
  assert.deepEqual(Array.from(host.coopCapture().robots, r => r.owner), [ids[1]]);
});

test('a brace refuses while steering and a pounce refuses in water, before spending or cancelling anything', () => {
  const h = fresh('bulwark'), g = h.game;
  h.key('keydown', 'ArrowRight');
  assert.equal(g.useClassUtility(), false); assert.equal(g.P.brace, 0); assert.equal(g.P.skillCool, 0); assert.ok(g.P.skillDenied > 0);
  h.key('keyup', 'ArrowRight');
  assert.equal(g.useClassUtility(), true); assert.equal(g.P.brace, 3);assert.equal(g.P.utilityCool,10);assert.equal(g.P.skillCool,0);
  const { game: m } = fresh('runner'), job = { kind: 'water' }, can = { x: m.P.x };
  Object.assign(m.P, { st: 'task', wet: true, grounded: true }); m.task = job; m.holdWater = can;
  assert.equal(m.useClassSkill(), false);
  assert.equal(m.P.st, 'task'); assert.equal(m.task, job); assert.equal(m.holdWater, can); assert.equal(m.P.pounce, 0); assert.equal(m.P.skillCool, 0);
});
