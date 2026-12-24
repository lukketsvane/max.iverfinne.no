const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const {clearShrineGuards}=require('./shrine-helpers.cjs');
const ids = [1,2,3,4].map(i => `${i}`.repeat(8)+'-'+`${i}`.repeat(4)+'-4'+`${i}`.repeat(3)+'-8'+`${i}`.repeat(3)+'-'+`${i}`.repeat(12));

function team(classes=[],count=4) {
  const peers=ids.slice(0,count),members = peers.map((id,i) => ({id, slot:i+1, ready:true,classId:classes[i]||'mech'}));
  const room = {id:'room',host:ids[0],members};
  const games = peers.map(id => {
    const h=loadGame(); const pending=[];
    const network={host:id===ids[0],user:{id},room,action(type,data={}){pending.push({id:pending.length+1,type,...data});return true;},tick(){},fail(reason){throw Error(reason);}};
    h.game.beginCoop(network); return {...h,network,pending};
  });
  function sync(){const state=JSON.parse(JSON.stringify(games[0].game.coopCapture()));games.slice(1).forEach(h=>h.game.coopState(state));}
  function send(i, actions){const h=games[i];games[0].game.coopInput(ids[i],{avatar:JSON.parse(JSON.stringify(h.game.coopAvatar())),actions});}
  return {games,sync,send};
}

test('four players share seeds and plants; duplicate actions cannot plant twice',()=>{
  const {games,sync,send}=team(),host=games[0].game,guest=games[2].game;
  host.gardenSeeds=4;sync();
  assert.equal(guest.gardenSeeds,4);
  const pos=guest.P.x;guest.crouchGardenAction();send(2,games[2].pending);sync();
  assert.equal(host.gardenPlots.length,1);assert.equal(host.gardenSeeds,3);
  assert.equal(guest.gardenPlots[0].x,host.gardenPlots[0].x);assert.equal(guest.P.x,pos);
  send(2,games[2].pending);assert.equal(host.gardenPlots.length,1);assert.equal(host.gardenSeeds,3);
  const age=guest.gardenPlots[0].age;games[2].tick(50);
  assert.equal(guest.gardenPlots[0].age,age,'guests must not simulate a second garden');
});

test('guest movement is immediate; forged positions and distant throws are rejected',()=>{
  const {games,send}=team(),host=games[0].game,guest=games[1];
  const x=guest.game.P.x;guest.key('keydown','ArrowRight');guest.tick(16);
  assert.ok(guest.game.P.x>x);send(1,[]);assert.ok(host.coop.members[ids[1]].avatar.x>x);
  const accepted=host.coop.members[ids[1]].avatar.x;
  host.coopInput(ids[1],{avatar:{...guest.game.coopAvatar(),x:99999},actions:[{id:1,type:'throw',x:99999,y:0}]});
  assert.equal(host.coop.members[ids[1]].avatar.x,accepted);assert.equal(host.bombs.length,0);
});

test('a friend who runs on through a gap in the connection is there for the host with the next packet', () => {
  for (const classId of ['herbalist', 'bulwark', 'runner', 'polge', 'sligo']) for (const gap of [1, 3, 8]) {
    const { games: [h, f], sync, send } = team(['mech', classId], 2), host = h.game, guest = f.game, seen = () => host.coop.members[ids[1]].avatar;
    host.enterLevel(6); sync();
    const run = (seconds, lost) => { for (let t = 0, wait = 0; t < seconds; t += .016) { f.tick(16); h.advance(16); if (!lost && (wait += 16) >= 66) { wait = 0; send(1, []); } } };
    run(4); assert.equal(guest.P.st, 'free'); assert.ok(Math.abs(seen().x - guest.P.x) < 1);
    const from = guest.P.x; f.key('keydown', 'Shift'); f.key('keydown', 'ArrowRight'); run(gap, true); send(1, []); sync(); f.tick(16);
    assert.ok(guest.P.x - from > 50 * gap, `${classId} ran on for ${gap} s: ${guest.P.x - from}`);
    assert.ok(Math.abs(seen().x - guest.P.x) < 3 && Math.abs(seen().y - guest.P.y) < 3, `${classId} after ${gap} s: the host sees ${seen().x - from}, ${guest.P.x - from} px were run`);
  }
});

test('a place the host refuses once is believed as soon as there was time to run there', () => {
  const { games: [h, f], send } = team(['mech', 'polge'], 2), host = h.game, seen = () => host.coop.members[ids[1]].avatar.x, from = f.game.P.x; send(1, []);
  f.game.P.x = from + 400; let waited = 0; while (seen() < from + 399 && waited < 9000) { h.advance(66); waited += 66; send(1, []); }
  assert.ok(waited > 2000 && waited < 2400, `after ${waited} ms`);
});

test('the player who physically reaches the exit top enters normally while teammates catch up',()=>{
  const {games,sync}=team(),host=games[0].game;
  const p=plot({id:77,x:host.P.x,stalk:true,growth:4,health:1,moisture:1});
  host.gardenPlots=[p];host.rogueRun.clearedWorld=1;
  Object.assign(host.P,{x:p.x,y:host.surfaceY(p.x),st:'free',grounded:true,wet:false});
  assert.equal(host.requestClimb(p,true),true);
  for(let i=0;i<1500&&host.rogueRun.world===1;i++)host.updatePlayer(1/120,{axis:0,top:48});
  assert.equal(host.rogueRun.world,2);assert.equal(host.P.st,'free');assert.equal(host.P.grounded,true);
  assert.equal(host.rogueRun.ascenderId,ids[0]);
  sync();
  for(let i=1;i<games.length;i++){
    assert.equal(games[i].game.rogueRun.world,2);
    assert.equal(games[i].game.P.st,'float','only non-climbers receive catch-up entry');
  }
});

test('world changes carry every player and the actual shared bouquet',()=>{
  const {games,sync}=team(),host=games[0].game;
  host.gardenPlots=[plot({growth:2.3,seed:719})];host.saveGarden();host.enterLevel(2);sync();
  games.forEach(h=>{assert.equal(h.game.rogueRun.world,2);assert.equal(h.game.rogueRun.garden[0].seed,719);assert.equal(h.game.P.st,'float');});
  host.endRogueRun();sync();games.forEach(h=>assert.equal(h.game.rogueRun.ended,true));
});

test('a surviving plant takes over a lost exit without repeating victory rewards or skipping the climb',()=>{
  const {games,sync}=team(['mech','herbalist'],2),host=games[0].game;
  games[0].tick(16);
  const x=host.bossEvent.courtX-12,first=plot({id:71,x,growth:.5}),backup=plot({id:72,x:x+24,growth:.2});
  // Both candidates belong to the guardian court; growth selects the first exit.
  Object.assign(host.P,{x:first.x,y:host.surfaceY(first.x),st:'free',grounded:true,wet:false});
  host.gardenPlots=[first,backup];host.floatKrek=[];host.rogueRun.bossDefeated=true;
  host.levelCleared();assert.equal(first.stalk,true);assert.ok(!backup.stalk);
  const seeds=new Set(host.seedPickups.filter(q=>q.uid).map(q=>q.uid)),level=host.rogueRun.level;
  host.plantFalls(first);host.gardenRaidT=host.krekSpawnT=9999;games[0].tick(16);sync();
  assert.equal(backup.stalk,true);assert.equal(host.rogueRun.world,1);
  // Normal collection or distance culling can remove a pickup during the tick.
  // A repeated victory grant would create a new loose-seed identity.
  assert.equal(host.seedPickups.filter(q=>q.uid&&!seeds.has(q.uid)).length,0);
  assert.equal(host.rogueRun.level,level);
  games.forEach(h=>assert.equal(h.game.gardenPlots.find(p=>p.id===72).stalk,true));
  const score=host.gardenScore;games[0].tick(16);assert.equal(host.gardenScore,score);
  Object.assign(host.P,{x:backup.x,y:host.surfaceY(backup.x),st:'free',grounded:true,wet:false});
  assert.equal(host.requestClimb(backup,true),true);
  for(let i=0;i<1500&&host.rogueRun.world===1;i++)host.updatePlayer(1/120,{axis:0,top:48});
  assert.equal(host.rogueRun.world,2);sync();games.forEach(h=>assert.equal(h.game.rogueRun.world,2));
});

test('defeating the final boss delivers a single shared victory to all four players',()=>{
  const {games,sync}=team(),host=games[0].game;
  host.enterLevel(20);const e=host.bossEvent;
  Object.assign(host.P,{x:e.x,y:e.y,st:'free',grounded:true,wet:false});host.gardenPlots=[plot({id:201,x:e.courtX})];host.floatKrek=[];
  host.gardenWave=3;assert.equal(host.interactBossEvent(),true);const boss=host.liveBoss();sync();
  assert.equal(games[1].game.floatKrek[0].boss,true);
  assert.equal(games[1].game.floatKrek[0].maxHp,boss.maxHp);
  host.damagePest(boss,10000,boss.x);assert.equal(boss.phase,2);assert.equal(host.runWon,false);
  for(let i=0;i<200;i++)host.updateHollowCrown(boss,1/120);
  boss.nodes.slice().forEach(n=>host.guardianBlast(n.x,n.y,12));assert.equal(boss.phase,3);
  for(let i=0;i<200;i++)host.updateHollowCrown(boss,1/120);
  host.damagePest(boss,10000,boss.x);assert.equal(boss.phase,4);assert.equal(host.runWon,false);
  for(let i=0;i<200;i++)host.updateHollowCrown(boss,1/120);
  host.damagePest(boss,10000,boss.x);sync();sync();
  games.forEach(h=>{assert.equal(h.game.runWon,true);assert.equal(h.game.rogueMeta.wins,1);assert.equal(h.game.rogueRun.choice,null);});
});

test('simultaneous guest shrine choices commit one shared trial and reward each teammate once',()=>{
  const {games,sync,send}=team(),host=games[0].game;
  host.rogueRun.next=1e9;host.gardenSeeds=9;host.runLoot=[];
  const [first,second]=host.runEncounters;
  [first,second].forEach((e,i)=>{
    const guest=games[i+1].game;Object.assign(guest.P,{x:e.x,y:e.y,grounded:true,wet:false,st:'free'});
    host.coop.members[ids[i+1]].avatar=guest.coopAvatar();
  });
  sync();games[1].game.interactEncounter();games[2].game.interactEncounter();
  send(1,games[1].pending);const guards=host.floatKrek.length;send(2,games[2].pending);send(1,games[1].pending);sync();
  assert.equal(first.active,true);assert.equal(second.active,false);assert.equal(second.locked,true);
  assert.equal(host.gardenSeeds,9-first.cost);assert.equal(host.floatKrek.length,guards);
  games.forEach(h=>assert.equal(h.game.runEncounters[1].locked,true));
  clearShrineGuards(host,first);
  host.updateEncounters(first.duration+.01);host.updateEncounters(30);sync();
  assert.equal(host.runLoot.length,4);assert.deepEqual(host.runLoot.map(q=>q.owner).sort(),ids);
  assert.ok(host.runLoot.every(q=>q.type==='feathers'));
});

test('delayed actions are acknowledged and discarded after travel while new-stage input still works',()=>{
  const {games,sync,send}=team(),host=games[0].game,guest=games[1].game;
  host.gardenSeeds=4;sync();guest.crouchGardenAction();guest.throwBomb({x:guest.P.x+30,y:guest.P.y-14});
  assert.ok(games[1].pending.every(a=>a.world===1));
  host.enterLevel(2);sync();const seeds=host.gardenSeeds;
  Object.assign(guest.P,{y:host.surfaceY(guest.P.x),grounded:true,wet:false,st:'free'});games[0].advance(1000);
  send(1,games[1].pending);
  assert.equal(host.coop.members[ids[1]].ack,2);assert.equal(host.gardenPlots.length,0);assert.equal(host.bombs.length,0);assert.equal(host.gardenSeeds,seeds);
  guest.crouchGardenAction();assert.equal(games[1].pending[2].world,2);send(1,games[1].pending);send(1,games[1].pending);
  assert.equal(host.gardenPlots.length,1);assert.equal(host.gardenSeeds,seeds-1);assert.equal(host.coop.members[ids[1]].ack,3);
});

test('guests adopt the host run seed before reading the garden, so every client climbs the same ledges',()=>{
  const {games,sync}=team(),host=games[0].game;
  games.slice(1).forEach((h,i)=>{h.game.rogueRun.seed=(host.rogueRun.seed+i+1)>>>0;h.game.stageLayout();});
  sync();games.forEach(h=>{assert.equal(h.game.rogueRun.seed,host.rogueRun.seed);assert.equal(JSON.stringify(h.game.stageLayout()),JSON.stringify(host.stageLayout()));});
  host.enterLevel(7);sync();games.forEach(h=>assert.equal(JSON.stringify(h.game.stageLayout()),JSON.stringify(host.stageLayout())));
  const state=JSON.parse(JSON.stringify(host.coopCapture()));state.seed='x';games[1].game.coopState(state);assert.equal(games[1].game.rogueRun.seed,host.rogueRun.seed);
});

test('a friend who joins or comes back in a later garden stands beside the host for everybody', () => {
  const kits = ['polge', 'mech', 'runner', 'bulwark', 'herbalist'];
  for (const [stage, classId, returning] of [[2, kits[0]], [3, kits[1]], [3, kits[2]], [6, kits[3]], [12, kits[4]], [3, kits[0], true], [6, kits[2], true]]) {
    const label = `${classId} ${returning ? 'reloads' : 'joins'} in garden ${stage}`, member = i => ({ id: ids[i], slot: i + 1, ready: true, classId: i ? classId : 'sligo' });
    const start = (i, members) => {
      const h = loadGame({ __pictures: true, __scenes: true }), network = { host: !i, user: { id: ids[i] }, room: { id: 'room', host: ids[0], members }, loadouts: { [ids[i]]: { classId: member(i).classId } }, action() { return true; }, tick() {}, fail(reason) { throw Error(reason); } };
      h.game.beginCoop(network); return h;
    };
    const both = [member(0), member(1)], h = start(0, returning ? both : [member(0)]), host = h.game, copy = o => JSON.parse(JSON.stringify(o));
    host.rogueRun.clearedWorld = stage - 1; host.enterLevel(stage, ids[0], true);
    const x = host.levelOriginX(stage) + 40; Object.assign(host.P, { x, y: host.surfaceY(x), st: 'free', grounded: true });
    if (returning) host.coop.members[ids[1]].left = true;
    // This picture of the garden was on its way before the host heard of the friend.
    const early = copy(host.coopCapture()), j = start(1, both), guest = j.game, me = () => host.coop.members[ids[1]];
    const send = () => { h.advance(66); j.advance(66); host.coopInput(ids[1], { avatar: copy(guest.coopAvatar()), actions: [] }); };
    host.coopRoster({ id: 'room', host: ids[0], members: both }); host.coopJoin(ids[1], { classId });
    guest.coopState(early); send();
    assert.equal(guest.rogueRun.world, stage, label); assert.ok(Math.abs(guest.P.x - host.levelOriginX(stage)) < 40, `${label}: waits at the entry of the team's garden`);
    guest.coopState(copy(host.coopCapture())); send();
    const apart = () => Math.hypot(me().avatar.x - guest.P.x, me().avatar.y - guest.P.y);
    assert.equal(guest.rogueRun.world, stage, label); assert.ok(apart() < 4, `${label}: the host has the friend ${Math.round(apart())} px from where the friend stands`);
    assert.ok(Math.abs(guest.P.x - host.P.x) < 60, `${label}: ${Math.round(guest.P.x - host.P.x)} px from the host`);
    j.key('keydown', 'ArrowRight'); const from = guest.P.x;
    for (let i = 0; i < 24; i++) { j.tick(33); h.tick(33); host.floatKrek = []; if (i % 2) { host.coopInput(ids[1], { avatar: copy(guest.coopAvatar()), actions: [] }); guest.coopState(copy(host.coopCapture())); } }
    assert.ok(guest.P.x > from + 8, `${label}: the friend can walk`); assert.ok(apart() < 12, `${label}: and the host sees it, ${Math.round(apart())} px apart`);
  }
});

test('teammates float straight down to their places in every garden, also under the low roof of garden 5', () => {
  const members = ids.map((id, i) => ({ id, slot: i + 1, ready: true, classId: ['mech', 'polge', 'bulwark', 'runner'][i] })), copy = o => JSON.parse(JSON.stringify(o));
  const games = ids.map((id, i) => { const h = loadGame({ __pictures: true, __scenes: true }); h.game.beginCoop({ host: !i, user: { id }, room: { id: 'room', host: ids[0], members }, loadouts: {}, action() { return true; }, tick() {}, fail(reason) { throw Error(reason); } }); return h; });
  const [first, ...rest] = games, host = first.game;
  for (let stage = 2; stage <= 20; stage++) {
    host.rogueRun.clearedWorld = stage - 1; host.enterLevel(stage, ids[0], true); rest.forEach(h => h.game.coopState(copy(host.coopCapture())));
    for (let i = 0; i < 110; i++) {
      games.forEach(h => h.advance(33)); rest.forEach(h => h.game.updatePlayer(1 / 30, { axis: 0, top: 0 }));
      if (i % 3 === 0) rest.forEach((h, n) => host.coopInput(ids[n + 1], { avatar: copy(h.game.coopAvatar()), actions: [] }));
    }
    rest.forEach((h, n) => {
      const P = h.game.P, seen = host.coop.members[ids[n + 1]].avatar, label = `garden ${stage}, place ${n + 2}`;
      // A block's edge may nudge a teammate aside; none may be thrown out of the way.
      assert.ok(Math.abs(P.x - host.levelOriginX(stage) - (n + 1) * 12) < 8, `${label}: ended ${Math.round(P.x - host.levelOriginX(stage))} px from the entry`);
      assert.equal(P.grounded, true, label); assert.ok(Math.hypot(P.x - seen.x, P.y - seen.y) < 2, `${label}: the host lost sight of the teammate`);
    });
  }
});

test('a joining friend is never put behind a wall or inside rock, wherever the host stands', () => {
  const both = [0, 1].map(i => ({ id: ids[i], slot: i + 1, ready: true, classId: 'mech' })), h = loadGame({ __pictures: true, __scenes: true }), g = h.game, S = h.window.MaxStageLayout, bad = []; let tried = 0;
  g.beginCoop({ host: true, user: { id: ids[0] }, room: { id: 'room', host: ids[0], members: both }, loadouts: {}, action() { return true; }, tick() {}, fail(reason) { throw Error(reason); } });
  const seat = g.coop.members[ids[1]];
  for (let stage = 1; stage <= 20; stage++) {
    g.rogueRun.seed = 1; g.rogueRun.world = stage; g.activeStageLayout = null; const L = g.stageLayout(), o = g.levelOriginX(stage), spots = [], b = L.bounds;
    for (let x = b ? b.x0 + 5 : o - 400; x < (b ? b.x1 - 4 : o + 400); x += 17) spots.push([x, g.surfaceY(x)]);
    if (b) spots.push([b.x1 - 5, g.surfaceY(b.x1 - 5)]);
    for (const p of L.platforms) if (p.id !== 'base' && !/^room/.test(p.id)) spots.push([p.x + 2, p.y], [p.x + p.w / 2, p.y], [p.x + p.w - 2, p.y]);
    for (const [x, y] of spots) {
      if (S.solid(L, x, y, x, y) || b && (x < b.x0 + 4 || x > b.x1 - 4)) continue; // Nobody can stand here.
      for (const slot of [2, 3, 4]) {
        Object.assign(g.P, { x, y }); seat.slot = slot; g.coopJoin(ids[1], { classId: 'mech' }); const a = seat.avatar; tried++;
        if (b && (a.x < b.x0 + 4 || a.x > b.x1 - 4) || S.solid(L, a.x, a.y, a.x, a.y) || Math.abs(a.x - x) > 36) bad.push(`garden ${stage}, host at ${Math.round(x - o)},${Math.round(y)}, place ${slot}: ${Math.round(a.x - o)},${Math.round(a.y)}`);
      }
    }
  }
  assert.ok(tried > 5000, `${tried} places`); assert.deepEqual(bad.slice(0, 6), [], `${bad.length} of ${tried} joins`);
});

test('a guest of every class plants, waters and harvests with Tend', () => {
  for (const classId of ['mech', 'polge', 'runner', 'bulwark', 'herbalist', 'sligo']) {
    const { games, sync } = team(['mech', classId], 2), host = games[0].game, h = games[1], guest = h.game, step = () => { h.tick(33); games[0].advance(33); send(); sync(); };
    const send = () => host.coopInput(ids[1], { avatar: JSON.parse(JSON.stringify(guest.coopAvatar())), actions: h.pending });
    const tend = () => { h.key('keydown', ' '); for (let i = 0; i < 12; i++) step(); h.key('keyup', ' '); for (let i = 0; i < 24; i++) step(); };
    host.gardenSeeds = 2; host.gardenPlots = []; host.floatKrek = []; sync(); for (let i = 0; i < 12; i++) step();
    tend(); assert.equal(host.gardenPlots.length, 1, `${classId} plants`); assert.equal(host.gardenSeeds, 1, classId);
    const p = host.gardenPlots[0]; p.moisture = .1; p.growth = .4; sync(); tend(); assert.ok(p.moisture > .2, `${classId} waters: ${p.moisture}`);
    p.growth = 1.4; p.lastHarvestGrowth = .65; p.moisture = 1; const before = host.gardenStats.harvested || 0; sync(); tend();
    assert.ok((host.gardenStats.harvested || 0) > before, `${classId} harvests`);
  }
});

test('a guest wades as steadily as anyone alone, also as Rattus and with a slow connection', () => {
  const times = {};
  for (const classId of ['polge', 'runner']) {
    const { games } = team(['mech', classId], 2), host = games[0].game, h = games[1], guest = h.game, copy = o => JSON.parse(JSON.stringify(o)), late = [];
    let from = null; for (let x = guest.P.x - 600; x < guest.P.x + 600 && from === null; x += 4) if ([0, 20, 40, 60].every(d => guest.waterAt(x + d))) from = x;
    assert.notEqual(from, null, 'a pond at least 60 px wide');
    for (const [g, body] of [[guest, guest.P], [host, host.coop.members[ids[1]].avatar]]) Object.assign(body, { x: from + 6, y: g.surfaceY(from + 6), vx: 0, vy: 0, st: 'free', grounded: true, platform: null });
    host.P.x = from + 30; h.key('keydown', 'ArrowRight'); let ticks = 0, back = 0;
    for (; ticks < 240 && guest.P.x < from + 48; ticks++) {
      const x = guest.P.x; h.tick(33); games[0].advance(33); host.floatKrek = [];
      host.coopInput(ids[1], { avatar: copy(guest.coopAvatar()), actions: [] }); late.push(copy(host.coopCapture())); if (late.length > 4) guest.coopState(late.shift());
      back = Math.max(back, x - guest.P.x);
    }
    times[classId] = ticks; assert.ok(back < 1, `${classId} is thrown back ${back.toFixed(1)} px`);
  }
  assert.ok(times.runner <= times.polge + 4, JSON.stringify(times));
});

test('a climber reaches the next garden also when the host leaves on the way or misses the request', () => {
  for (const how of ['the host leaves before the top', 'the host leaves with the request', 'one packet is refused']) {
    const { games, sync, send } = team(['mech', 'polge'], 2), host = games[0].game, guest = games[1].game;
    const p = plot({ id: 77, x: host.P.x, stalk: true, growth: 4, health: 1, moisture: 1 });
    host.gardenPlots = [p]; host.rogueRun.clearedWorld = 1; sync();
    Object.assign(guest.P, { x: p.x, y: guest.surfaceY(p.x), st: 'free', grounded: true, wet: false, platform: null });
    assert.equal(guest.requestClimb(guest.gardenPlots[0], true), true);
    let refused = 0, led = false;
    const lead = () => { led = true; games[1].network.host = true; guest.coopRoster({ ...games[1].network.room, host: ids[1], members: [games[1].network.room.members[1]] }); };
    for (let i = 0; i < 700 && guest.rogueRun.world === 1; i++) {
      games.forEach(h => h.advance(50)); guest.updatePlayer(.05, { axis: 0, top: 48 });
      const asked = games[1].pending.some(a => a.type === 'travel');
      if (led) continue;
      if (how === 'the host leaves before the top' && i === 20 || how === 'the host leaves with the request' && asked) { games[1].pending.length = 0; lead(); continue; }
      if (how === 'one packet is refused' && asked && !refused) { refused++; host.coopInput(ids[1], { avatar: { ...guest.coopAvatar(), x: 99999 }, actions: games[1].pending.splice(0) }); }
      else send(1, games[1].pending);
      sync();
    }
    assert.equal(guest.rogueRun.world, 2, how); assert.equal(guest.P.st, 'free', how);
  }
});

test('whoever takes over a garden in which nobody has planted yet can still plant there', () => {
  const { games, sync } = team(['mech', 'polge'], 2), host = games[0].game, guest = games[1].game;
  guest.rogueRun.plantedThisWorld = true; // Led an earlier garden, or landed beside a plant there.
  host.rogueRun.clearedWorld = 1; host.enterLevel(2, ids[0], true); sync();
  guest.P.st = 'free'; games[1].network.host = true; guest.coopRoster({ ...games[1].network.room, host: ids[1], members: [games[1].network.room.members[1]] });
  for (let i = 0; i < 20; i++) guest.updateGardenFun(.05);
  assert.equal(guest.rogueRun.world, 2); assert.equal(guest.rogueRun.ended, false);
});
