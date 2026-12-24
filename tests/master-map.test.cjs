const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, fell } = require('./game-harness.cjs');

const data = {
  width: 836, height: 561, spawn: { x: 31, y: 380 },
  ground: { x: 0, y: 381, w: 836, h: 180 },
  art: 'assets/master-source-v1/map.png', masterNodeId: '1433:22060'
};
const idle = { axis: 0, top: 48 };

function setup() {
  const h = loadGame({ __masterMap: data, __pictures: true, __scenes: true, __randomSeed: 42 });
  h.game.resetRogueRun('test', { classId: 'mech', skinId: 'original' });
  return h;
}

function move(g, seconds, axis = 0) {
  for (let i = 0; i < Math.round(seconds * 120); i++) g.updatePlayer(1 / 120, { axis, top: 48 });
}

test('required MASTER data and runtime failures cannot select a legacy campaign map', () => {
  assert.throws(() => loadGame({ __masterMap: null }), /required MASTER map source is unavailable/);
  const h = setup();
  h.window.MaxMasterMap = null;
  assert.throws(() => h.game.stageLayout(), /required MASTER map source is unavailable/);
  const notice = h.elements.get('stage').children[0];
  assert.equal(notice.attributes.role, 'alert');
  assert.match(notice.textContent, /required MASTER map source/);
});

test('a missing or wrongly sized MASTER image fails visibly instead of drawing a substitute map', () => {
  for (const width of [0, 835]) {
    const h = setup();
    h.tick();
    const map = h.images.find(img => img.src === data.art);
    map.complete = true;
    map.naturalWidth = width;
    map.naturalHeight = 561;
    assert.throws(() => h.tick(), /required MASTER map image is unavailable or invalid/);
    const notice = h.elements.get('stage').children[0];
    assert.equal(notice.attributes.role, 'alert');
    assert.match(notice.textContent, /required MASTER map image/);
  }
});

test('all campaign stages use only MASTER geometry without legacy generation or authored-site furnishing', () => {
  const h = setup(), g = h.game;
  const forbidden = () => { throw new Error('legacy map generation'); };
  for (const [key, methods] of Object.entries({
    MaxLevels: ['pick', 'build'], MaxStageLayout: ['create'], MaxPlaces: ['furnish'],
    MaxExpeditions: ['furnish'], MaxGuardianSites: ['furnish']
  })) h.window[key] = { ...h.window[key], ...Object.fromEntries(methods.map(name => [name, forbidden])) };
  for (let stage = 1; stage <= 20; stage++) {
    g.rogueRun.world = stage;
    g.activeStageLayout = null;
    g.initRunStage();
    const layout = g.stageLayout();
    assert.equal(layout.master, true);
    assert.equal(layout.source, data);
    assert.equal(layout.platforms.length, 1);
    assert.equal(layout.platforms[0].y, 380);
    assert.equal(g.surfaceY(0), 380);
    assert.equal(g.surfaceY(835), 380);
    assert.equal(g.waterAt(400), null);
    assert.equal(g.bossEvent, null);
    assert.equal(g.runExpedition, null);
    assert.equal(g.stageWeather, null);
    assert.equal(g.runEncounters.length, 0);
    assert.equal(g.runLoot.length, 0);
  }
  g.enterLevel(2);
  assert.equal(g.P.x, data.spawn.x);
  assert.equal(g.stageLayout().master, true);
});

test('actual Max controls walk, jump, land at the authored pixel and stop at the map boundary', () => {
  const h = setup(), g = h.game;
  assert.equal(g.P.x, 31);
  assert.equal(g.P.y, 380);
  h.key('keydown', 'ArrowRight');
  for (let i = 0; i < 60; i++) g.updatePlayer(1 / 120, g.readInput());
  h.key('keyup', 'ArrowRight');
  assert.ok(g.P.x > 45);
  assert.equal(g.P.y, 380);
  g.doJump(false);
  g.updatePlayer(1 / 120, idle);
  assert.ok(g.P.y < 380);
  assert.ok(g.P.vy < 0);
  assert.equal(g.P.grounded, false);
  move(g, 2);
  assert.equal(g.P.y, 380);
  assert.equal(g.P.grounded, true);
  g.P.x = 5;
  move(g, 1, -1);
  assert.equal(g.P.x, 4);
  assert.equal(g.P.vx, 0);
  g.P.x = 831;
  move(g, 1, 1);
  assert.equal(g.P.x, 832);
  assert.equal(g.P.vx, 0);
  assert.equal(g.P.y - 31, 349);
});

test('planting, bomb defence and ordinary raids remain active on MASTER', () => {
  const h = setup(), g = h.game;
  g.gardenSeeds = 2;
  assert.equal(g.plantGardenSeed(g.P.x), true);
  assert.equal(g.gardenPlots.length, 1);
  assert.equal(g.gardenSeeds, 1);
  const plant = g.gardenPlots[0];
  assert.equal(plant.x, 31);
  assert.equal(g.throwBomb({ x: g.P.x + 24, y: g.P.y - 12 }), true);
  assert.equal(g.bombs.length, 1);
  assert.equal(g.bombs[0].st, 'planted');
  assert.equal(g.bombs[0].supportY, 380);
  const pest = Object.assign(g.makeKrek(-1, false, 0), { x: g.P.x + 4, y: g.P.y - 8, hp: 5, maxHp: 5 });
  g.floatKrek.push(pest);
  for (let i = 0; i < 300; i++) g.updateBombs(1 / 120);
  assert.equal(g.bombs.length, 0);
  assert.ok(pest.hp < 5);
  plant.growth = .2;
  g.gardenRaidT = 0;
  g.updateGardenFun(.1);
  assert.equal(g.gardenRaidActive, true);
  assert.equal(g.gardenWave, 1);
  g.updateGardenFun(1);
  assert.ok(g.floatKrek.some(k => k.raid));
  assert.ok(g.floatKrek.every(k => k.x >= 0 && k.x <= 836));
});

function holdCall(g, frames = 21) {
  g.heldSpace = true;
  for (let i = 0; i < frames; i++) g.updateGardenFun(.05);
  g.heldSpace = false;
}

function clearFirstWave(g) {
  assert.equal(g.levelGuideObjective().id, 'seed');
  g.gardenSeeds = 1;
  assert.equal(g.levelGuideObjective().id, 'plant');
  g.plantGardenSeed(g.P.x);
  assert.equal(g.levelGuideObjective().id, 'water');
  const plant = g.gardenPlots[0];
  plant.growth = .4;
  holdCall(g);
  assert.equal(g.bossEvent, null);
  g.gardenRaidT = 0;
  g.updateGardenFun(.05);
  assert.equal(g.levelGuideObjective().id, 'raid');
  holdCall(g);
  assert.equal(g.bossEvent, null);
  for (let i = 0; i < 240 && g.gardenRaidActive; i++) {
    g.updateGardenFun(.1);
    for (const k of [...g.floatKrek]) g.damagePest(k, 500, k.x);
  }
  assert.equal(g.levelGuideObjective().id, 'choice');
  return plant;
}

test('a real wave earns one personal trait choice and a cancellable guardian call, not a free exit', () => {
  const g = setup().game, plant = clearFirstWave(g);
  assert.equal(g.runLoot.length, 3);
  assert.deepEqual(Array.from(g.runLoot, item => item.type).sort(), ['dew', 'embers', 'feathers']);
  holdCall(g, 12);
  assert.equal(g.levelGuideObjective().id, 'calling');
  g.updateGardenFun(.05);
  assert.equal(g.bossEvent, null);
  holdCall(g, 12);
  assert.equal(g.liveBoss(), null);
  holdCall(g);
  assert.equal(g.liveBoss().bossId, 'sprout-sentinel');
  assert.equal(g.gardenWave, 1);
  assert.equal(g.levelGuideObjective().id, 'fight');
  assert.equal(g.requestClimb(plant, true), false);
  assert.equal(g.runLoot.length, 3);
});

function collectReward(g, reward) {
  for (let frame = 0; frame < 1200 && g.runLoot.some(item => item.id === reward.id); frame++) {
    const dx = reward.x - g.P.x;
    if (g.P.grounded && Math.abs(dx) < 6) g.doJump(false);
    g.updatePlayer(1 / 120, { axis: Math.abs(dx) < 1 ? 0 : Math.sign(dx), top: 48 });
    g.updateRunDirector(1 / 120);
  }
}

function startTrail(g) {
  const plant = clearFirstWave(g);
  const reward = g.runLoot.find(item => item.type === 'feathers' && (!item.owner || item.owner === g.coop.me));
  collectReward(g, reward);
  move(g, 1);
  assert.equal(g.rogueRun.traits.feathers, 1);
  assert.equal(g.rogueRun.firefly.step, 0);
  return plant;
}

test('a walking and jumping gardener can bring all three lights home for healing and exactly one protected bite', () => {
  const g = setup().game, plant = startTrail(g);
  plant.health = .4;
  for (let step = 0; step < 3; step++) {
    assert.equal(g.rogueRun.firefly.step, step);
    const light = g.rogueRun.firefly, target = g.levelGuideObjective().target;
    assert.ok(target.x === light.x && target.y === light.y + (step === 2 ? 14 : 0), 'the arrow leads to the light, and at last to the soil of the plant');
    for (let frame = 0; frame < 480 && g.rogueRun.firefly?.step === step; frame++) {
      const dx = g.rogueRun.firefly.x - g.P.x;
      if (step === 1 && g.P.grounded && Math.abs(dx) < 15) g.doJump(false);
      g.updatePlayer(1 / 120, { axis: Math.abs(dx) < 2 ? 0 : Math.sign(dx), top: 48 });
      g.updateRunDirector(1 / 120);
    }
  }
  assert.ok(!g.rogueRun.firefly);
  assert.equal(g.rogueRun.fireflyWard, 1);
  const restored = plant.health;
  assert.ok(restored > .4);
  const pest = g.makeKrek(1, false, 0);
  g.biteGarden(pest, plant, 0);
  assert.equal(plant.health, restored);
  g.biteGarden(pest, plant, 0);
  assert.ok(plant.health < restored);
});

test('a shield protects against one whole Crown ring or one ground strike, never the next attack', () => {
  for (const ring of [false, true]) {
    const g = setup().game;
    g.gardenSeeds = 1;
    g.plantGardenSeed(g.P.x);
    const plant = g.gardenPlots[0], health = plant.health;
    g.rogueRun.fireflyWard = 1;
    g.P.x += 60;
    const strike = () => g.addRunHazard('shock', plant.x, 18, 0, 1);
    if (ring) {
      for (const phase of [0, Math.PI]) Object.assign(strike(), {
        crownOrbit: true, crownGroup: 'ring', crownOrbitTime: 0, crownOrbitLife: 1, crownOrbitPhase: phase,
        crownOrbitRadius: 1, crownCentreX: plant.x, crownLeft: 0, crownRight: data.width,
      });
    } else strike();
    g.updateRunHazards(.05);
    assert.equal(g.rogueRun.fireflyWard, 0);
    assert.equal(plant.health, health);
    strike();
    g.updateRunHazards(.05);
    assert.ok(plant.health < health);
  }
});

test('letting the lights expire or calling the guardian early keeps the feather and never blocks the fight', () => {
  for (const expire of [true, false]) {
    const g = setup().game, plant = startTrail(g);
    if (expire) {
      for (let i = 0; i < 90; i++) g.updateRunDirector(.1);
      assert.ok(!g.rogueRun.firefly);
    }
    g.P.x = plant.x;
    holdCall(g);
    g.updateRunDirector(.05);
    assert.equal(g.liveBoss().bossId, 'sprout-sentinel');
    assert.ok(!g.rogueRun.firefly);
    assert.ok(!g.rogueRun.fireflyWard);
    assert.equal(g.rogueRun.traits.feathers, 1);
  }
});

test('all twenty guardian fights connect through physical climbs on the same bounded MASTER', () => {
  const h = setup(), g = h.game;
  g.resetRogueRun('test', { classId: 'runner' });
  for (let stage = 1; stage <= 20; stage++) {
    assert.equal(g.rogueRun.world, stage);
    assert.equal(g.bossEvent, null);
    g.ANCHOR = stage % 2 ? 420 : 68;
    g.P.x = stage % 2 ? 8 : 828;
    g.gardenSeeds = 1;
    g.plantGardenSeed(g.P.x);
    const plant = g.gardenPlots[0];
    g.gardenWave = 3;
    holdCall(g);
    const k = g.liveBoss();
    assert.equal(k.bossId, g.GARDEN_BOSSES[stage - 1][0]);
    assert.ok(k.x > 0 && k.x < data.width && Math.abs(k.x - plant.x) >= 70);
    assert.equal(g.runWon, false);
    h.tick(16);
    if (stage < 20) fell(g, k);
    else {
      g.damagePest(k, 100000, k.x);
      assert.equal(k.phase, 2);
      for (let phase = 2; phase <= 4; phase++) {
        for (let i = 0; i < 32; i++) g.updateHollowCrown(k, .05);
        if (phase === 2) for (const n of k.nodes.slice()) g.guardianBlast(n.x, n.y, 12);
        else g.damagePest(k, 100000, k.x);
      }
      assert.equal(g.runWon, true);
      assert.equal(g.rogueMeta.wins, 1);
      break;
    }
    assert.equal(g.levelGuideObjective().id, 'exit');
    assert.equal(plant.stalk, true);
    g.P.x = plant.x + (stage % 2 ? 15 : -15);
    assert.equal(g.requestClimb(plant, true), false);
    g.P.x = plant.x;
    g.doJump(true);
    assert.ok(g.climb?.exit);
    move(g, 4);
  }
  assert.equal(g.rogueRun.timeline.filter(q => q.w === 2).length, 1);
});

test('a jump buffered in the air beside the cleared exit plant takes the stem on landing', () => {
  // Presses "up" while falling, as an eager thumb does, and follows the real landing.
  const land = (cleared, axis) => {
    const h = setup(), g = h.game;
    g.gardenSeeds = 1;
    g.plantGardenSeed(g.P.x);
    Object.assign(g.gardenPlots[0], { growth: 3, stalk: true });
    if (cleared) g.rogueRun.clearedWorld = g.rogueRun.world;
    Object.assign(g.P, { y: 372, vy: 60, grounded: false, coyote: 0 });
    if (axis) h.key('keydown', 'ArrowRight');
    h.key('keydown', 'ArrowUp');
    for (let i = 0; i < 30; i++) g.updatePlayer(1 / 120, g.readInput());
    return g;
  };
  assert.ok(land(true).climb?.exit, 'the first landing takes the stem instead of hopping again');
  for (const g of [land(true, 1), land(false)]) {
    assert.equal(g.climb, null);
    assert.ok(g.P.vy < 0 && !g.P.grounded, 'a held direction or an uncleared garden keeps the buffered jump');
  }
});

test('MASTER rendering uses one native image, integer camera coordinates and no legacy scenery renderers', () => {
  const h = setup(), g = h.game;
  const forbidden = () => { throw new Error('legacy map rendering'); };
  for (const [key, methods] of Object.entries({
    MaxStageLayout: ['draw'], MaxPlaces: ['draw', 'drawBlooms', 'drawFront'],
    MaxCampaignArchitecture: ['draw'], MaxTurtleArt: ['draw', 'presentation', 'drawSupports', 'drawLadders'],
    MaxLevelScenes: ['draw', 'presentation']
  })) h.window[key] = { ...h.window[key], ...Object.fromEntries(methods.map(name => [name, forbidden])) };
  h.tick();
  const map = h.images.find(img => img.src === data.art);
  assert.ok(map);
  map.complete = true;
  map.naturalWidth = 836;
  map.naturalHeight = 561;
  const draws = [], clips = [];
  g.ctx.drawImage = (...args) => draws.push(args);
  g.ctx.rect = (...args) => clips.push(args);
  h.tick();
  const nativeDraws = draws.filter(args => args[0] === map);
  assert.equal(nativeDraws.length, 1);
  assert.equal(nativeDraws[0].length, 3);
  assert.ok(nativeDraws[0].slice(1).every(Number.isInteger));
  assert.ok(clips.some(args => args[2] === 836 && args[3] === 561));
  assert.equal(g.ctx.imageSmoothingEnabled, false);
  assert.equal(g.secrets.world, 0);
  assert.equal(g.wonders.world, 0);
  assert.equal(g.stageWeather, null);
});

test('MASTER camera centers a larger viewport and bounds a smaller viewport without scaling art', () => {
  const h = setup(), api = h.window.MaxMasterMap;
  assert.deepEqual(JSON.parse(JSON.stringify(api.camera(data, 320, 180))), { minX: 0, maxX: 516, minY: 0, maxY: 381 });
  assert.deepEqual(JSON.parse(JSON.stringify(api.camera(data, 1000, 800))), { minX: -82, maxX: -82, minY: -119, maxY: -119 });
  assert.equal(h.game.seedBucketSpawn(-1), null);
  assert.equal(h.game.seedBucketSpawn(8), null);
});

function pair() {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const room = { id: 'master-room', host: ids[0], members: ids.map((id, i) => ({ id, slot: i + 1, ready: true, classId: 'mech' })) };
  const games = ids.map(id => {
    const h = setup(), pending = [];
    h.game.beginCoop({ room, user: { id }, host: id === ids[0], tick() {}, action(type, fields = {}) { pending.push({ id: pending.length + 1, type, ...fields }); return true; } });
    return { ...h, pending };
  });
  const host = games[0].game, guest = games[1].game;
  const sync = () => guest.coopState(JSON.parse(JSON.stringify(host.coopCapture())));
  return { ids, room, games, host, guest, sync };
}

test('a promoted teammate finishes the same firefly trail after collecting their own reward', () => {
  const { host, guest, sync, ids, room } = pair();
  startTrail(host);
  host.P.x = host.rogueRun.firefly.x;
  host.updateRunDirector(.05);
  assert.equal(host.rogueRun.firefly.step, 1);
  sync();
  assert.equal(guest.rogueRun.firefly.step, 1);
  guest.coopRoster({ ...room, host: ids[1], members: [room.members[1]] });
  const reward = guest.runLoot.find(item => item.owner === ids[1] && item.type === 'feathers');
  collectReward(guest, reward);
  assert.equal(guest.rogueRun.traits.feathers, 1);
  for (const step of [1, 2]) {
    const light = guest.rogueRun.firefly;
    assert.equal(light.step, step);
    guest.P.x = light.x;
    guest.P.y = light.y + 12;
    guest.updateRunDirector(.05);
  }
  assert.equal(guest.rogueRun.fireflyWard, 1);
  assert.ok(!guest.rogueRun.firefly);
});

test('MASTER host and guest share movement, planting and the same bounded stage after travel', () => {
  const { ids, games, host, guest, sync } = pair();
  host.gardenSeeds = 3;
  sync();
  assert.equal(host.P.x, 31);
  assert.equal(guest.P.x, 43);
  const before = guest.P.x;
  games[1].key('keydown', 'ArrowRight');
  games[1].tick(16);
  games[1].key('keyup', 'ArrowRight');
  assert.ok(guest.P.x > before);
  guest.crouchGardenAction();
  host.coopInput(ids[1], { avatar: JSON.parse(JSON.stringify(guest.coopAvatar())), actions: games[1].pending });
  sync();
  assert.equal(host.gardenPlots.length, 1);
  assert.equal(guest.gardenPlots.length, 1);
  assert.equal(host.gardenPlots[0].x, guest.gardenPlots[0].x);
  assert.equal(host.gardenSeeds, 2);
  host.gardenPlots[0].growth = .5;
  host.gardenWave = 1;
  guest.updatePlayer(.25, idle);
  guest.heldDown = true;
  const send = () => host.coopInput(ids[1], { avatar: JSON.parse(JSON.stringify(guest.coopAvatar())), actions: [] });
  send();
  games[0].advance(600);
  host.updateGardenFun(.05);
  assert.equal(host.bossEvent, null);
  for (let i = 0; i < 21; i++) {
    games[0].advance(50);
    send();
    host.updateGardenFun(.05);
  }
  sync();
  assert.equal(guest.liveBoss().bossId, 'sprout-sentinel');
  assert.equal(guest.bossEvent.plantId, guest.gardenPlots[0].id);
  fell(host, host.liveBoss());
  sync();
  guest.heldDown = false;
  const skip = { ...guest.coopAvatar(), st: 'climb', exitClimb: true, y: 120 };
  host.coopInput(ids[1], { avatar: skip, actions: [{ id: 2, type: 'travel', top: true, plantId: guest.gardenPlots[0].id }] });
  assert.equal(host.rogueRun.world, 1);
  guest.ANCHOR = 450;
  host.ANCHOR = 70;
  assert.equal(guest.requestClimb(guest.gardenPlots[0], true), true);
  games[1].pending.length = 0;
  for (let i = 0; i < 80 && !games[1].pending.length; i++) {
    games[0].advance(50);
    guest.updatePlayer(.05, idle);
    send();
  }
  assert.equal(games[1].pending[0].type, 'travel');
  host.coopInput(ids[1], { avatar: JSON.parse(JSON.stringify(guest.coopAvatar())), actions: [{ ...games[1].pending[0], id: 3 }] });
  sync();
  for (const g of [host, guest]) {
    assert.equal(g.rogueRun.world, 2);
    assert.equal(g.stageLayout().master, true);
    assert.equal(g.surfaceY(g.P.x), 380);
    assert.equal(g.bossEvent, null);
  }
});
