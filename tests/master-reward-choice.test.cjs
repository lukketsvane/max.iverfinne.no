const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./game-harness.cjs');

const data = {
  width: 836, height: 561, spawn: { x: 418, y: 380 },
  ground: { x: 0, y: 381, w: 836, h: 180 },
  art: 'assets/master-source-v1/map.png', masterNodeId: '1433:22060',
};
const types = ['feathers', 'dew', 'embers'];
const dt = 1 / 120;
const plain = value => JSON.parse(JSON.stringify(value));
const traits = value => Object.fromEntries(types.map(type => [type, value[type]]));

function setup(x = data.spawn.x, classId = 'mech') {
  const h = loadGame({ __masterMap: { ...data, spawn: { x, y: 380 } }, __pictures: true, __scenes: true, __randomSeed: 42 });
  h.game.resetRogueRun('test', { classId, skinId: 'original' });
  return h;
}

function plant(g) {
  g.gardenSeeds = 1;
  assert.equal(g.plantGardenSeed(g.P.x), true);
  g.gardenPlots[0].growth = .4;
}

function clearWave(g) {
  assert.equal(g.gardenRaidActive, false);
  const wave = g.gardenWave + 1;
  g.gardenRaidT = 0;
  g.updateGardenFun(.05);
  assert.equal(g.gardenWave, wave);
  assert.equal(g.gardenRaidActive, true);
  for (let i = 0; i < 240 && g.gardenRaidActive; i++) {
    g.updateGardenFun(.1);
    for (const enemy of [...g.floatKrek]) g.damagePest(enemy, 500, enemy.x);
  }
  assert.equal(g.gardenRaidActive, false, 'the reward follows a completed real raid');
  g.updateRunDirector(dt);
}

function moveToward(g, item) {
  const dx = item.x - g.P.x;
  if (g.P.grounded && item.y < g.P.y - 22 && Math.abs(dx) < 6) g.doJump(false);
  g.updatePlayer(dt, { axis: Math.abs(dx) < 1 ? 0 : Math.sign(dx), top: 48 });
}

function collect(h, item) {
  const g = h.game;
  for (let frame = 0; frame < 1200 && g.runLoot.some(q => q.id === item.id); frame++) {
    h.advance(dt * 1000);
    moveToward(g, item);
    g.updateRunDirector(dt);
  }
  assert.equal(g.runLoot.some(q => q.id === item.id), false, `ordinary movement can collect ${item.type}`);
}

function reach(h, item) {
  const g = h.game;
  for (let frame = 0; frame < 1200 && Math.hypot(g.P.x - item.x, g.P.y - 12 - item.y) >= 12; frame++) {
    h.advance(dt * 1000);
    moveToward(g, item);
  }
  assert.ok(Math.hypot(g.P.x - item.x, g.P.y - 12 - item.y) < 12);
  assert.equal(g.P.rewardJump, true, 'a central positive claim follows an actual physics jump');
}

function pair(downed = false) {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const room = { id: 'master-rewards', host: ids[0], members: ids.map((id, i) => ({ id, slot: i + 1, ready: true, classId: 'mech', difficulty: downed ? 'hard' : 'medium' })) };
  const games = ids.map(id => {
    const h = setup(), pending = [];
    let actionId = 0;
    const network = { room, user: { id }, host: id === ids[0], pending, tick() {}, action(type, fields = {}) { pending.push({ id: ++actionId, type, ...fields }); return true; } };
    h.game.beginCoop(network);
    return { ...h, pending, network };
  });
  const host = games[0].game, guest = games[1].game;
  const sync = () => guest.coopState(plain(host.coopCapture()));
  const avatar = () => plain(guest.coopAvatar());
  const send = actions => host.coopInput(ids[1], { avatar: avatar(), actions });
  if (downed) host.seedVital(host.coop.members[ids[1]]).hp = 0;
  plant(host);
  clearWave(host);
  send([]);
  sync();
  return { ids, room, games, host, guest, sync, avatar, send };
}

function walkGuest(m, target) {
  for (let frame = 0; frame < 1200 && Math.hypot(m.guest.P.x - target.x, m.guest.P.y - 12 - target.y) >= 12; frame++) {
    m.games[0].advance(dt * 1000);
    m.games[1].advance(dt * 1000);
    moveToward(m.guest, target);
    m.send([]);
  }
  assert.ok(Math.hypot(m.guest.P.x - target.x, m.guest.P.y - 12 - target.y) < 14);
}

test('all six characters can choose every specialization on MASTER, including plants near both edges', () => {
  for (const classId of ['mech', 'runner', 'bulwark', 'herbalist', 'polge', 'sligo']) for (const x of [8, 418, 828]) for (const selected of types) {
    const h = setup(x, classId), g = h.game;
    plant(g);
    clearWave(g);
    assert.equal(g.runLoot.length, 3);
    assert.deepEqual(Array.from(g.runLoot, q => q.type).sort(), [...types].sort());
    assert.equal(new Set(g.runLoot.map(q => q.id)).size, 3);
    assert.ok(g.runLoot.every(q => q.x >= 4 && q.x <= data.width - 4 && q.choiceGroup === '1:1' && q.choiceWorld === 1 && q.choiceWave === 1));
    assert.ok(g.runLoot.every(q => q.y === g.surfaceY(q.x) - 38), 'all three gifts share the same deliberate jump height');
    g.updateRunDirector(.05);
    assert.equal(g.runLoot.length, 3, 'standing still never commits a newly offered choice');
    assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 0, embers: 0 });
    const alternatives = [...g.runLoot];
    collect(h, alternatives.find(q => q.type === selected));
    const earned = Object.fromEntries(types.map(type => [type, type === selected ? 1 : 0]));
    assert.deepEqual(traits(g.rogueRun.traits), earned, `${classId} chooses exactly one ${selected} at plant ${x}`);
    assert.equal(g.runLoot.length, 0, 'the other two alternatives disappear atomically');
    for (const stale of alternatives) assert.equal(g.claimRunItem(stale), false);
    g.dropRaidReward();
    assert.equal(g.runLoot.length, 0, 'repeating the reward emission cannot recreate a claimed group');
    assert.deepEqual(traits(g.rogueRun.traits), earned);
  }
});

test('guest reward claims validate owner, world, range, accepted movement and replay', () => {
  const m = pair(), { host, guest, ids } = m;
  const own = host.runLoot.filter(q => q.owner === ids[1]);
  const other = host.runLoot.filter(q => q.owner === ids[0]);
  assert.equal(own.length, 3);
  assert.equal(other.length, 3);
  const chosen = own.reduce((a, b) => Math.abs(a.x - guest.P.x) > Math.abs(b.x - guest.P.x) ? a : b);
  let actionId = 0;
  const claim = (pickup, extra = {}) => ({ id: ++actionId, type: 'pickup-item', pickup, jump: true, ...extra });
  m.send([claim(chosen.id)]);
  assert.equal(host.runLoot.length, 6, 'distant claims cannot award a trait');
  m.send([claim(chosen.id, { world: 2 })]);
  assert.equal(host.runLoot.length, 6, 'a different world cannot claim the choice');
  walkGuest(m, chosen);
  host.updateRunDirector(.05);
  assert.equal(host.runLoot.length, 6, 'a valid nearby remote avatar still requires a pickup action');
  assert.deepEqual(traits(host.coop.members[ids[1]].traits), { feathers: 0, dew: 0, embers: 0 });
  const noIntent = claim(chosen.id);
  delete noIntent.jump;
  m.send([noIntent]);
  assert.equal(host.runLoot.length, 6, 'a nearby remote claim without jump intent is rejected');
  m.send([claim(chosen.id, { jump: false })]);
  assert.equal(host.runLoot.length, 6, 'false jump intent is also rejected');
  m.send([claim(other.find(q => q.type === chosen.type).id)]);
  assert.equal(host.runLoot.length, 6, 'nearby alternatives still belong to their owner');
  host.coopInput(ids[1], { avatar: { ...m.avatar(), x: 10000 }, actions: [claim(chosen.id)] });
  assert.equal(host.runLoot.length, 6, 'rejected movement cannot claim through an old accepted position');
  const accepted = claim(chosen.id);
  m.send([accepted]);
  assert.equal(host.runLoot.length, 3);
  assert.ok(host.runLoot.every(q => q.owner === ids[0]));
  const earned = Object.fromEntries(types.map(type => [type, type === chosen.type ? 1 : 0]));
  assert.deepEqual(traits(host.coop.members[ids[1]].traits), earned);
  m.send([accepted]);
  for (const stale of own) m.send([claim(stale.id)]);
  assert.deepEqual(traits(host.coop.members[ids[1]].traits), earned);
  assert.deepEqual(traits(host.coop.members[ids[0]].traits), { feathers: 0, dew: 0, embers: 0 });
  m.sync();
  assert.deepEqual(traits(guest.rogueRun.traits), earned);
  assert.equal(guest.runLoot.length, 3);
});

test('a fork earned during an existing jump waits for landing and a deliberate new selection', () => {
  const h = setup(), g = h.game;
  plant(g);
  g.doJump(false);
  for (let frame = 0; frame < 30; frame++) g.updatePlayer(dt, { axis: 0, top: 48 });
  assert.equal(g.P.grounded, false);
  clearWave(g);
  for (let frame = 0; frame < 120; frame++) {
    g.updatePlayer(dt, { axis: 0, top: 48 });
    g.updateRunDirector(dt);
  }
  assert.equal(g.P.grounded, true);
  assert.equal(g.runLoot.length, 3, 'finishing a wave in the air must not pick the gift spawned into that jump');
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 0, embers: 0 });
  collect(h, g.runLoot.find(q => q.type === 'dew'));
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 1, embers: 0 });
});

test('a real planted bomb can knock its owner through a gift without selecting it', () => {
  const h = setup(), g = h.game;
  plant(g);
  clearWave(g);
  const gift = g.runLoot.find(q => q.type === 'feathers');
  assert.equal(g.throwBomb({ x: g.P.x + 20, y: g.P.y - 12 }), true);
  assert.equal(g.bombs[0].planted, true);
  let closest = Infinity, airborne = false;
  for (let frame = 0; frame < 360; frame++) {
    h.advance(dt * 1000);
    g.updatePlayer(dt, { axis: 0, top: 48 });
    g.updateBombs(dt);
    closest = Math.min(closest, Math.hypot(g.P.x - gift.x, g.P.y - 12 - gift.y));
    airborne ||= !g.P.grounded;
    assert.notEqual(g.P.rewardJump, true, 'knockback is never a deliberate jump');
    g.updateRunDirector(dt);
  }
  assert.equal(g.bombs.length, 0, 'the actual two-second fuse completed');
  assert.equal(airborne, true, 'the owner experienced real explosion knockback');
  assert.ok(closest < 14, `knockback reached the actual collection radius: ${closest}`);
  assert.equal(g.runLoot.length, 3);
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 0, embers: 0 });
  collect(h, g.runLoot.find(q => q.type === 'dew'));
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 1, embers: 0 });
});

test('guest prediction survives an unacknowledged snapshot without granting or requesting twice', () => {
  const m = pair(), { host, guest, ids, games } = m;
  const chosen = guest.runLoot.find(q => q.owner === ids[1] && q.type === 'dew');
  walkGuest(m, chosen);
  guest.updateRunDirector(.05);
  guest.updateRunDirector(.05);
  assert.equal(games[1].pending.length, 1);
  assert.equal(games[1].pending[0].type, 'pickup-item');
  assert.equal(games[1].pending[0].pickup, chosen.id);
  assert.equal(games[1].pending[0].jump, true);
  assert.ok(guest.runLoot.filter(q => q.owner === ids[1]).every(q => q.claiming));
  assert.deepEqual(traits(guest.rogueRun.traits), { feathers: 0, dew: 0, embers: 0 });
  m.sync();
  guest.updateRunDirector(.05);
  assert.equal(games[1].pending.length, 1, 'an unacknowledged snapshot cannot rearm the fork');
  assert.ok(guest.runLoot.filter(q => q.owner === ids[1]).every(q => q.claiming));
  const rejectedId = games[1].pending[0].id;
  host.coopInput(ids[1], { avatar: { ...m.avatar(), x: 10000 }, actions: [...games[1].pending] });
  games[1].pending.length = 0; // CoopSession removes actions acknowledged by the host before applying its snapshot.
  m.sync();
  assert.ok(guest.runLoot.filter(q => q.owner === ids[1]).every(q => !q.claiming), 'a rejected and acknowledged choice becomes selectable again');
  guest.updateRunDirector(.05);
  assert.equal(games[1].pending.length, 1);
  assert.ok(games[1].pending[0].id > rejectedId);
  m.send(games[1].pending);
  games[1].pending.length = 0;
  m.sync();
  assert.equal(host.runLoot.length, 3);
  assert.equal(guest.runLoot.length, 3);
  assert.equal(guest.rogueRun.traits.dew, 1);
});

test('promotion discards an unacknowledged local prediction and leaves the earned choice selectable', () => {
  const m = pair(), { guest, ids, games, room } = m;
  const chosen = guest.runLoot.find(q => q.owner === ids[1] && q.type === 'dew');
  walkGuest(m, chosen);
  guest.updateRunDirector(dt);
  assert.equal(games[1].pending.length, 1);
  assert.ok(guest.runLoot.filter(q => q.owner === ids[1]).every(q => q.claiming));
  for (let frame = 0; frame < 360; frame++) {
    games[1].advance(dt * 1000);
    guest.updatePlayer(dt, { axis: 1, top: 48 });
    guest.updateRunDirector(dt);
  }
  assert.ok(guest.P.x > chosen.x + 100);
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  assert.deepEqual(traits(guest.rogueRun.traits), { feathers: 0, dew: 0, embers: 0 }, 'an unanswered request is not an earned trait');
  assert.equal(guest.runLoot.filter(q => q.owner === ids[1]).length, 3);
  assert.ok(guest.runLoot.every(q => !q.claiming), 'the new host clears client prediction flags');
  assert.ok(guest.coopCapture().loot.every(q => !Object.hasOwn(q, 'claiming')), 'prediction flags never enter authoritative loot snapshots');
  collect(games[1], guest.runLoot.find(q => q.owner === ids[1] && q.type === 'dew'));
  assert.deepEqual(traits(guest.rogueRun.traits), { feathers: 0, dew: 1, embers: 0 });
  assert.ok(guest.runLoot.every(q => q.owner !== ids[1]));
});

test('earlier-wave choices remain collectible without consuming a later wave\'s fork', () => {
  const h = setup(), g = h.game;
  plant(g);
  clearWave(g);
  const first = g.runLoot.find(q => q.type === 'dew');
  clearWave(g);
  assert.equal(g.runLoot.length, 6);
  reach(h, first);
  assert.equal(g.claimRunItem(first), true);
  assert.equal(g.runLoot.length, 3);
  assert.ok(g.runLoot.every(q => q.choiceWave === 2));
  assert.equal(g.rogueRun.traits.dew, 1);
  assert.equal(g.claimRunItem(first), false);
  const next = g.runLoot.find(q => q.type === 'embers');
  reach(h, next);
  assert.equal(g.claimRunItem(next), true);
  assert.equal(g.runLoot.length, 0);
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 1, embers: 1 });
  g.dropRaidReward();
  assert.equal(g.runLoot.length, 0);
});

test('one jump through three overlapping waves takes only the top gift and saves the other decisions', () => {
  const h = setup(), g = h.game;
  plant(g);
  for (let wave = 1; wave <= 3; wave++) clearWave(g);
  const feathers = g.runLoot.filter(q => q.type === 'feathers');
  assert.equal(new Set(feathers.map(q => q.x + ',' + q.y)).size, 1);
  assert.equal(g.rewardGuideObjective().target, feathers[2], 'the guide and the visible gift agree on ties');
  collect(h, feathers[2]);
  assert.equal(g.rogueRun.firefly?.wave, 3, 'a stack does not cost the latest chase');
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 1, dew: 0, embers: 0 });
  assert.equal(g.runLoot.length, 6);
  assert.ok(g.runLoot.every(q => !q.choiceArmed));
  for (let frame = 0; frame < 240 && !g.P.grounded; frame++) {
    h.advance(dt * 1000);
    g.updatePlayer(dt, { axis: 0, top: 48 });
    g.updateRunDirector(dt);
  }
  assert.ok(g.P.grounded && g.runLoot.every(q => q.choiceArmed));
  assert.equal(g.runLoot.length, 6, 'descending through the gifts leaves both choices alone');
  collect(h, g.runLoot.find(q => q.type === 'dew' && q.choiceWave === 2));
  assert.equal(g.runLoot.length, 3);
  collect(h, g.runLoot.find(q => q.type === 'embers'));
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 1, dew: 1, embers: 1 });
});

test('a guest predicts only one stacked gift and the host waits for that gardener to land', () => {
  const m = pair(), { host, guest, ids, games } = m;
  clearWave(host);
  m.send([]);
  m.sync();
  const mine = q => q.owner === ids[1];
  const feathers = guest.runLoot.filter(q => mine(q) && q.type === 'feathers');
  assert.equal(feathers.length, 2);
  walkGuest(m, feathers[1]);
  guest.updateRunDirector(dt);
  m.sync();
  guest.updateRunDirector(dt);
  const pending = games[1].pending;
  assert.deepEqual(pending.map(p => p.pickup), [feathers[1].id], 'one proposal across delayed snapshots');
  assert.equal(guest.runLoot.filter(q => q.claiming).length, 3);
  const extra = { ...pending[0], id: pending[0].id + 1, pickup: feathers[0].id };
  m.send([...pending, extra]);
  pending.length = 0;
  m.send([{ ...extra, id: extra.id + 1 }]);
  m.sync();
  guest.updateRunDirector(dt);
  assert.equal(pending.length, 0);
  assert.equal(guest.rogueRun.traits.feathers, 1);
  assert.equal(host.runLoot.filter(mine).length, 3);
  assert.ok(host.runLoot.filter(mine).every(q => !q.choiceArmed));
  assert.ok(host.runLoot.filter(q => !mine(q)).every(q => q.choiceArmed), 'the other player is independent');
  walkGuest(m, guest.runLoot.find(q => mine(q) && q.type === 'dew'));
  m.sync();
  const dew = guest.runLoot.find(q => mine(q) && q.type === 'dew');
  assert.equal(dew.choiceArmed, true);
  m.send([{ ...extra, id: extra.id + 2, pickup: dew.id }]);
  m.sync();
  assert.deepEqual(traits(guest.rogueRun.traits), { feathers: 1, dew: 1, embers: 0 });
});

test('the third feather gives a usable air jump without taking another wave on the way down', () => {
  const h = setup(), g = h.game;
  plant(g);
  clearWave(g);
  clearWave(g);
  g.rogueRun.traits.feathers = 2;
  const chosen = g.runLoot.find(q => q.choiceWave === 2 && q.type === 'feathers');
  g.runLoot.push({ id: 1000, type: 'dew', x: chosen.x, y: chosen.y, ph: 0 });
  collect(h, chosen);
  assert.equal(g.rogueRun.traits.dew, 1, 'loose loot in the same jump is independent');
  assert.equal(g.rogueRun.traits.feathers, 3);
  assert.equal(g.P.grounded, false);
  g.doJump(false);
  g.updatePlayer(dt, { axis: 0, top: 48 });
  assert.equal(g.P.airJumpUsed, true, 'the just-unlocked ability works immediately');
  for (let i = 0; i < 240 && !g.P.grounded; i++) {
    g.updateRunDirector(dt);
    g.updatePlayer(dt, { axis: 0, top: 48 });
  }
  assert.equal(g.P.grounded, true);
  assert.equal(g.runLoot.length, 3);
  assert.equal(g.rogueRun.traits.feathers, 3);
});

test('an earlier wave closer to the jump wins over a different gift within reach', () => {
  const h = setup(), g = h.game;
  plant(g); clearWave(g);
  const first = g.runLoot.find(q => q.type === 'feathers');
  g.P.x += 54; clearWave(g);
  const second = g.runLoot.find(q => q.choiceWave === 2 && q.type === 'dew');
  g.P.x = first.x;
  reach(h, first);
  assert.ok(Math.hypot(second.x - g.P.x, second.y - g.P.y + 12) < 14, 'both are in reach');
  assert.equal(g.rewardGuideObjective().target, first);
  g.updateRunDirector(dt);
  assert.equal(g.rogueRun.traits.feathers, 1);
  assert.equal(g.rogueRun.traits.dew, 0);
  assert.ok(g.runLoot.includes(second));
});

test('a downed teammate keeps an owned choice through revival and authority handoff', () => {
  const m = pair(true), { host, guest, ids, room, games } = m;
  const member = host.coop.members[ids[1]];
  assert.equal(host.seedVital(member).hp, 0);
  const own = host.runLoot.filter(q => q.owner === ids[1]);
  assert.equal(own.length, 3, 'being down at the wave clear does not discard an earned choice');
  const chosen = own.find(q => q.type === 'dew');
  const rewardState = { rewardWorld: member.rewardWorld, rewardWaves: member.rewardWaves };
  assert.equal(host.claimRunItem(chosen, member, true), false, 'a downed owner cannot claim yet');
  assert.equal(host.claimRunItem(chosen, host.coop.members[ids[0]], true), false, 'teammates cannot steal the reserved choice');
  assert.equal(host.runLoot.length, 6);
  host.seedVital(member).hp = 50;
  m.sync();
  m.send([]);
  m.sync();
  assert.equal(chosen.choiceArmed, true, 'a revived grounded owner arms the waiting fork');
  host.seedVital(member).hp = 0;
  assert.equal(host.claimRunItem(chosen, member, true), false, 'being down also blocks an already armed choice');
  host.seedVital(member).hp = 50;
  m.sync();
  walkGuest(m, chosen);
  guest.updateRunDirector(.05);
  m.send(games[1].pending);
  games[1].pending.length = 0;
  m.sync();
  assert.equal(guest.rogueRun.traits.dew, 1);
  assert.ok(guest.runLoot.every(q => q.owner !== ids[1]));
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  const promoted = guest.coop.members[ids[1]];
  assert.deepEqual({ rewardWorld: promoted.rewardWorld, rewardWaves: promoted.rewardWaves }, rewardState);
  guest.dropRaidReward();
  assert.ok(guest.runLoot.every(q => q.owner !== ids[1]), 'promotion preserves the consumed reward bitmap');
  assert.equal(guest.rogueRun.traits.dew, 1);
});

test('specializing across three actual waves reaches three stacks of the chosen trait', () => {
  for (const selected of types) {
    const h = setup(), g = h.game;
    plant(g);
    for (let wave = 1; wave <= 3; wave++) {
      clearWave(g);
      collect(h, g.runLoot.find(q => q.type === selected));
      assert.deepEqual(traits(g.rogueRun.traits), Object.fromEntries(types.map(type => [type, type === selected ? wave : 0])));
      assert.equal(g.runLoot.length, 0);
    }
  }
});

test('teammates choose independently without restarting an active shared firefly chase', () => {
  const m = pair(), { host, guest, ids, games } = m;
  const hostChoice = host.runLoot.find(q => q.owner === ids[0] && q.type === 'dew');
  collect(games[0], hostChoice);
  assert.ok(host.rogueRun.firefly);
  const ownChoice = host.runLoot.find(q => q.owner === ids[1] && q.type === 'embers');
  walkGuest(m, ownChoice);
  const before = host.rogueRun.firefly.left;
  m.send([{ id: 1, type: 'pickup-item', pickup: ownChoice.id, jump: true }]);
  assert.equal(host.runLoot.length, 0);
  assert.equal(host.rogueRun.firefly.left, before, 'the second choice does not reset the current chase');
  assert.equal(host.coop.members[ids[0]].traits[hostChoice.type], 1);
  assert.equal(host.coop.members[ids[1]].traits[ownChoice.type], 1);
});

test('unresolved choices and a consumed firefly opportunity survive host promotion', () => {
  const m = pair(), { host, guest, ids, room, games } = m;
  collect(games[0], host.runLoot.find(q => q.owner === ids[0] && q.type === 'dew'));
  host.updateRunDirector(9);
  assert.equal(host.rogueRun.firefly, null);
  const pending = plain(host.runLoot);
  assert.equal(pending.length, 3);
  m.sync();
  assert.deepEqual(plain(guest.runLoot), pending, 'choice identity and ownership survive the snapshot');
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  guest.dropRaidReward();
  assert.deepEqual(plain(guest.runLoot), pending, 'promotion cannot emit a duplicate unresolved group');
  collect(games[1], guest.runLoot.find(q => q.type === 'dew'));
  assert.equal(guest.rogueRun.traits.dew, 1);
  assert.equal(guest.runLoot.length, 0);
  assert.equal(guest.rogueRun.firefly, null, 'promotion does not rearm the expired chase');
  guest.dropRaidReward();
  assert.equal(guest.runLoot.length, 0, 'promotion cannot reissue a resolved group either');
  clearWave(guest);
  assert.equal(guest.runLoot.length, 3);
  collect(games[1], guest.runLoot.find(q => q.type === 'embers'));
  assert.equal(Object.values(guest.rogueRun.traits).reduce((sum, n) => sum + n, 0), 2);
  assert.ok(guest.rogueRun.firefly, 'a later wave has its own optional chase');
});

test('ordinary loose traits remain independent pickups and never start a wave chase', () => {
  const h = setup(), g = h.game;
  g.runLoot = [
    { id: 9001, type: 'embers', x: g.P.x, y: g.P.y - 12, owner: '', ph: 0 },
    { id: 9002, type: 'dew', x: g.P.x, y: g.P.y - 12, owner: '', ph: 0 },
  ];
  g.updateRunDirector(.05);
  assert.deepEqual(traits(g.rogueRun.traits), { feathers: 0, dew: 1, embers: 1 });
  assert.equal(g.runLoot.length, 0);
  assert.ok(!g.rogueRun.firefly);
});
