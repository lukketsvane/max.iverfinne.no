const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadGame}=require('./game-harness.cjs');
const ids=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
function close(a,b,label){assert.ok(Math.abs(a-b)<1e-6,`${label}: ${a} != ${b}`);}
// Garden 1 with nothing but its flat court. The game would replace a layout of one's own by the drawn garden at once.
function bare(g){return Object.assign(g.stageLayout(),{platforms:[],ladders:[],hazards:[]});}
function party(mode='garden',kit={classId:'runner',skinId:'rattus'}){
  const room={id:'room',host:ids[0],mode,members:ids.map((id,i)=>({id,slot:i+1,ready:true}))},loadouts={[ids[0]]:{classId:'herbalist',skinId:'moon'},[ids[1]]:kit};
  const peers=ids.map(id=>{const h=loadGame(),pending=[];let seq=0;h.game.beginCoop({room,loadouts,user:{id},host:id===ids[0],action(type,data){pending.push({id:++seq,type,...data});return true;},tick(){},fail(reason){throw Error(reason);}});return {...h,pending};});
  const host=peers[0].game,guest=peers[1].game,member=host.coop.members[ids[1]];
  host.floatKrek=[];bare(host);
  function sync(){guest.coopState(JSON.parse(JSON.stringify(host.coopCapture())));bare(guest);}
  function send(actions=peers[1].pending,avatar=guest.coopAvatar()){host.coopInput(ids[1],{avatar,actions});}
  function advance(ms){peers.forEach(p=>p.advance(ms));}
  sync();return {host,guest,member,peers,send,sync,advance};
}
function anchor(g,x,y){const k=Object.assign(g.makeKrek(1,false,0),{x,y,hp:50,maxHp:50,boss:true,scout:false,raid:true});g.floatKrek.push(k);return k;}
function event(id,type,tag,fields={}){return {id,type,world:1,[type==='secondary'?'secondaryTag':type==='utility'?'utilityTag':type==='skill'?'skillTag':'attackTag']:tag,...fields};}

test('runner lifecycle tags are positive, monotonic, acknowledged on rejection and separate from cast serials',()=>{
  const {host,guest,member,send}=party(),q=host.wrestlerState(member);q.momentum=80;
  send([event(1,'utility',0,{phase:'start',x:guest.P.x+100,y:guest.P.y-12}),event(2,'secondary',-1,{phase:'start',x:guest.P.x+60,y:guest.P.y-12}),event(3,'skill',1.5,{phase:'start',x:guest.P.x,y:guest.P.y})]);
  assert.equal(q.drivePhase,0);assert.equal(q.latchPhase,0);assert.equal(q.stompPhase,0);assert.equal(q.momentum,80);
  send([event(4,'utility',1,{phase:'start',world:2,x:guest.P.x+100,y:guest.P.y-12}),event(5,'skill',1,{phase:'start',x:guest.P.x,y:guest.P.y,drop:999})],{...guest.coopAvatar(),x:99999});
  assert.equal(member.utilityTag,1);assert.equal(member.skillTag,1);assert.equal(q.drivePhase,0);assert.equal(q.stompPhase,0);
  send([event(6,'utility',2,{phase:'start',x:guest.P.x+100,y:guest.P.y-12})]);assert.equal(q.drivePhase,1);assert.equal(q.driveStartTag,2);assert.ok(q.driveSerial>0);
  send([event(7,'utility',2,{phase:'cancel',startTag:2})]);assert.equal(q.drivePhase,1,'same tag cannot become a new lifecycle event');
  send([event(8,'utility',3,{phase:'cancel',startTag:1})]);assert.equal(q.drivePhase,1,'stale cast cannot cancel current charge');
  send([event(9,'utility',4,{phase:'cancel',startTag:2})]);assert.equal(q.drivePhase,0);assert.equal(q.momentum,80);assert.equal(q.utilityCool,0);
});

test('Driving uses one real host hold clock, ignores held claims and samples/debits only a matched release',()=>{
  const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member);q.momentum=100;
  const aim={x:guest.P.x+100,y:guest.P.y-12};
  send([event(1,'utility',1,{phase:'start',...aim}),event(2,'utility',2,{phase:'release',startTag:1,held:999,...aim})]);
  assert.equal(q.drivePhase,0);assert.equal(q.momentum,100);assert.equal(q.utilityCool,0,'bundled press/release gets no invented hold credit');
  send([event(3,'utility',3,{phase:'start',...aim})]);advance(200);
  host.updateRattusCombat(.2);send([event(4,'utility',4,{phase:'release',startTag:3,held:999,...aim})]);
  assert.equal(q.drivePhase,2);assert.equal(q.driveSample,100);assert.equal(q.driveSpent,45);assert.equal(q.momentum,55);assert.equal(q.utilityCool,5);close(q.driveLimit,48,'base minimum hold distance');
  send([event(5,'utility',5,{phase:'release',startTag:3,...aim})]);assert.equal(q.momentum,55);assert.equal(q.driveSample,100,'new event tag cannot recommit a released start');
});

test('stale start snapshots retain a locally released input while matching rejection clears prediction',()=>{
  const {host,guest,member,send,sync}=party(),aim={x:guest.P.x+80,y:guest.P.y-12};
  send([event(1,'utility',1,{phase:'start',...aim})]);const stale=JSON.parse(JSON.stringify(host.coopCapture()));guest.P.utilityTag=2;guest.P.rattusDriveInput={tag:2,startTag:1,phase:'cancel'};guest.P.utilityCool=5;
  sync();assert.equal(guest.P.rattusDriveInput.phase,'cancel');assert.equal(guest.wrestlerState().drivePhase,1,'authority still hydrates for handoff');assert.equal(guest.rattusPhasePolicy().hasCharge,false,'old start cannot re-arm local held charge');
  send([event(2,'utility',2,{phase:'cancel',startTag:1})]);sync();assert.equal(guest.P.rattusDriveInput,null);assert.equal(guest.P.utilityCool,0);assert.equal(guest.wrestlerState().drivePhase,0);
  assert.equal(member.utilityTag,2);assert.equal(guest.P.utilityTag,2);guest.coopState(stale);assert.equal(guest.wrestlerState().drivePhase,0,'older snapshot cannot re-arm after release ACK clears marker');stale.revision=guest.coop.snapshotRevision+1;guest.coopState(stale);assert.equal(guest.wrestlerState().drivePhase,0,'authority ACK ledger also rejects regressed tags');
});

test('accepted latch pull uses cumulative actual path and preserves validated velocity on release',()=>{
  const {host,guest,member,send,sync,advance}=party(),k=anchor(host,guest.P.x+70,guest.P.y-12),q=host.wrestlerState(member);
  send([event(1,'secondary',1,{phase:'start',x:k.x,y:k.y})]);assert.equal(q.latchPhase,1);assert.equal(q.latchCool,5);const origin=member.avatar.x;
  advance(100);send([],{...guest.coopAvatar(),x:origin+18,y:member.avatar.y,vx:180,vy:0});close(q.latchTravel,18,'validated first pull path');assert.ok(q.momentum>0);
  const momentum=q.momentum;send([],{...guest.coopAvatar(),x:origin+36,y:member.avatar.y,vx:180,vy:0});assert.equal(member.avatar.x,origin+18,'zero host time cannot gain another path allowance');assert.equal(q.momentum,momentum);
  send([event(2,'secondary',2,{phase:'release',startTag:1,vx:-999,vy:-999})],{...guest.coopAvatar(),x:member.avatar.x,y:member.avatar.y,vx:180,vy:0});
  assert.equal(q.latchPhase,0);assert.equal(q.latchCool,5);sync();assert.equal(guest.P.x,member.avatar.x);assert.equal(guest.P.vx,180,'runner correction preserves accepted release momentum');assert.equal(guest.P.vy,0);
  assert.ok(member.runnerCorrection.serial>0);
});

test('active C and V cannot bypass speed/path caps through trust, tiny packets or solid geometry',()=>{
  const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member),aim={x:guest.P.x+100,y:guest.P.y-12};q.momentum=80;
  send([event(1,'utility',1,{phase:'start',...aim})]);advance(600);send([event(2,'utility',2,{phase:'release',startTag:1,...aim})]);assert.equal(q.driveLimit,80);
  const origin=member.avatar.x;member.trust=true;send([],{...guest.coopAvatar(),x:origin+80,y:member.avatar.y,vx:180});assert.equal(member.avatar.x,origin,'trust cannot skip accepted cast speed budget');
  advance(100);send([],{...guest.coopAvatar(),x:origin+18,y:member.avatar.y,vx:180});close(q.driveTravel,18,'one allowed segment');
  for(let i=0;i<8;i++)send([],{...guest.coopAvatar(),x:member.avatar.x+1,y:member.avatar.y,vx:180});assert.ok(q.driveTravel<=19,'one quantization allowance is cumulative');
  host.stageLayout().platforms=[{id:'solid-wall',x:member.avatar.x+3,y:member.avatar.y-24,w:8,h:40,solid:true}];advance(100);const saved=member.avatar.x;
  send([],{...guest.coopAvatar(),x:saved+18,y:member.avatar.y,vx:180});assert.equal(member.avatar.x,saved,'accepted path cannot pass through a real wall');
  assert.equal(q.momentum,35,'forged movement cannot refund the committed spend');
});

test('legacy/raw landing and forged apex cannot create a Stomp, and first actual landing consumes once',()=>{
  const {host,guest,member,send,sync,advance}=party(),q=host.wrestlerState(member),target=anchor(host,guest.P.x+12,guest.P.y-12);target.boss=false;q.momentum=100;
  send([event(1,'skill',1,{x:guest.P.x,y:guest.P.y,drop:999})]);assert.equal(q.stompPhase,0);assert.equal(target.hp,50);assert.equal(q.momentum,100);
  send([event(2,'skill',2,{phase:'start',x:guest.P.x,y:guest.P.y,drop:999,apexY:-99999})]);assert.ok(q.stompPhase>0);assert.equal(q.stompSample,100);assert.equal(q.momentum,50);assert.equal(target.hp,50);
  const origin={...member.avatar},apex=q.apexY;advance(100);send([],{...guest.coopAvatar(),y:origin.y-90,grounded:false,vy:-500,pounce:2});assert.equal(member.avatar.y,origin.y);assert.equal(q.apexY,apex,'client cannot invent upward drop');sync();
  advance(100);const rise=Math.min(q.stompRiseLimit-1,Math.max(2,-q.stompLaunchVY*.2-.5*430*.2*.2));
  send([],{...guest.coopAvatar(),x:origin.x,y:origin.y-rise,grounded:false,vy:q.stompLaunchVY+430*.2,pounce:1});assert.ok(q.stompSeenAir);assert.equal(target.hp,50);
  advance(800);send([],{...guest.coopAvatar(),x:origin.x,y:origin.y,grounded:true,vy:0,pounce:2});assert.equal(q.stompConsumed,1);assert.ok(target.hp<50);const hp=target.hp;
  send([],{...guest.coopAvatar(),x:origin.x,y:origin.y,grounded:true,vy:0,pounce:2});send([event(3,'skill',3,{phase:'landing',x:origin.x,y:origin.y,drop:999})]);assert.equal(target.hp,hp,'repeated support and legacy landing requests cannot repeat a paid stomp');
});

test('pending hold, accepted ascent budget, event dedupe and paid cooldowns survive promotion',()=>{
  const {host,guest,member,send,sync,advance}=party(),q=host.wrestlerState(member);q.momentum=80;const aim={x:guest.P.x+100,y:guest.P.y-12};
  send([event(1,'utility',1,{phase:'start',...aim})]);advance(250);host.updateRattusCombat(.25);sync();close(guest.wrestlerState().driveHold,.25,'captured real hold age');
  guest.coopRoster({...guest.coop.network.room,host:ids[1]});assert.equal(guest.rattusDrivingReleaseWorld(aim,1),true);assert.equal(guest.wrestlerState().momentum,35,'promoted hold debits once');assert.equal(guest.wrestlerState().drivePhase,2);assert.equal(guest.wrestlerState().utilityCool,5);
  assert.equal(guest.rattusDrivingReleaseWorld(aim,1),false);guest.rattusCancelMotion(undefined,'test');
  const own=guest.coop.members[ids[1]],beforeSerial=guest.wrestlerState().driveSerial;guest.wrestlerState().specialCool=0;
  assert.equal(guest.rattusStompWorld(2),true);assert.ok(guest.wrestlerState().stompSerial>beforeSerial);assert.equal(own.classId,'runner');
  const state=JSON.parse(JSON.stringify(guest.coopCapture())),mine=state.members.find(m=>m.id===ids[1]);mine.wrestler.stompRiseUsed=mine.wrestler.stompRiseLimit;
  host.coopRoster({...host.coop.network.room,host:ids[1]});host.coopState(state);host.coopRoster({...host.coop.network.room,host:ids[0]});
  const restored=host.wrestlerState(member);assert.equal(restored.stompRiseUsed,restored.stompRiseLimit);assert.equal(restored.stompSample,35);assert.equal(restored.specialCool,8);
  advance(100);const prior=member.avatar.y;send([],{...member.avatar,y:prior-4,grounded:false,vy:-100});assert.equal(member.avatar.y,prior,'handoff cannot replenish spent ascent');
});

test('snapshot wrestler, correction and enemy event stamps are bounded and ordinary packets cannot inject resource',()=>{
  const {host,guest,member,send,sync}=party(),q=host.wrestlerState(member);q.momentum=12;const k=anchor(host,guest.P.x+50,guest.P.y-12);k.rattusDriveEvent=41;k.rattusStompEvent=42;k.rattusFollowupEvent=43;sync();
  send([],{...guest.coopAvatar(),momentum:100,wrestler:{momentum:100,latchPhase:1},pounce:2});assert.equal(q.momentum,12);assert.equal(q.stompPhase,0);
  const state=JSON.parse(JSON.stringify(host.coopCapture())),mine=state.members.find(m=>m.id===ids[1]);Object.assign(mine.wrestler,{momentum:999,barrier:999,tractionT:999,latchCool:999,utilityCool:999,specialCool:999,stompRiseUsed:999,stompRiseLimit:999,driveTravel:999,damage:999});
  mine.runnerCorrection={serial:1,world:1,x:mine.avatar.x,y:mine.avatar.y,vx:999,vy:0,st:'free',grounded:true};state.pests[0].rattusDriveEvent=1e12;state.pests[0].rattusStompEvent=-4;
  guest.coopState(state);const restored=guest.wrestlerState();assert.equal(restored.momentum,100);assert.equal(restored.barrier,0,'Last Seed ward cannot appear in ordinary Garden');assert.equal(restored.tractionT,3);assert.equal(restored.latchCool,5);assert.equal(restored.utilityCool,5);assert.equal(restored.specialCool,8);assert.equal(restored.stompRiseLimit,300);assert.equal(restored.stompRiseUsed,300);assert.equal(restored.driveTravel,80);assert.equal('damage' in restored,false);assert.equal(guest.coop.members[ids[1]].runnerCorrection,undefined);
  assert.equal(guest.floatKrek[0].rattusDriveEvent,0);assert.equal(guest.floatKrek[0].rattusStompEvent,0);assert.equal(guest.floatKrek[0].rattusFollowupEvent,43);
});

test('stomp requires witnessed physical airtime and cannot invent a late server-aged apex',()=>{
  for(const late of [false,true]){
    const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member),target=anchor(host,guest.P.x+12,guest.P.y-12);target.boss=false;q.momentum=100;
    send([event(1,'skill',1,{phase:'start',x:guest.P.x,y:guest.P.y})]);const origin=member.avatar.y;advance(late?2000:100);
    send([],{...guest.coopAvatar(),y:late?origin-5:origin,grounded:!late,vy:late?-40:0,pounce:2});
    assert.equal(target.hp,50);assert.equal(q.stompSeenAir,0);assert.equal(q.stompConsumed,late?1:0);if(late)assert.equal(q.stompPhase,0,'an unwitnessed expired launch cancels without an impact');assert.equal(q.apexY,origin);assert.equal(q.momentum,50);assert.equal(q.stompSpent,50);assert.equal(q.specialCool,8,'an unwitnessed expired launch stays paid');
  }
});

test('remote Momentum needs real elapsed displacement and zero-time avatar bursts give no credit',()=>{
  const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member);send([]);const origin=member.avatar.x;
  send([],{...guest.coopAvatar(),vx:180});assert.equal(q.momentum,0);
  for(let i=0;i<20;i++)send([],{...guest.coopAvatar(),x:origin+i*.2,vx:180});assert.equal(q.momentum,0);
  advance(100);const x=member.avatar.x+12;send([],{...guest.coopAvatar(),x,vx:120,y:host.surfaceY(x),grounded:true});close(q.momentum,2,'one real tenth-second sprint');
  const meter=q.momentum;advance(100);send([],{...guest.coopAvatar(),x,y:host.surfaceY(x),vx:180,grounded:true});assert.equal(q.momentum,meter,'reported velocity alone is no actual sprint');
});

test('promotion resolves locally pending exact C release and V release once using rebased host hold',()=>{
  {
    const {host,guest,send,sync}=party(),k=anchor(host,guest.P.x+60,guest.P.y-12);sync();
    assert.equal(guest.rattusLatch({x:k.x,y:k.y}),true);send();sync();assert.equal(guest.wrestlerState().latchPhase,1);
    assert.equal(guest.rattusReleaseLatch(false),true);assert.equal(guest.wrestlerState().latchPhase,1,'release awaits host acceptance');
    guest.coopRoster({...guest.coop.network.room,host:ids[1]});assert.equal(guest.wrestlerState().latchPhase,0);assert.equal(guest.wrestlerState().latchCool,5);assert.equal(guest.coop.members[ids[1]].secondaryTag,2);assert.equal(guest.P.rattusLatchInput,null);
  }
  for(const ms of [100,250]){
    const {host,guest,member,send,sync,advance}=party(),aim={x:guest.P.x+100,y:guest.P.y-12};host.wrestlerState(member).momentum=80;sync();
    assert.equal(guest.rattusDrivingStart(aim),true);send();advance(ms);host.updateRattusCombat(ms/1000);sync();assert.equal(guest.rattusDrivingRelease(aim),true);
    assert.equal(guest.wrestlerState().momentum,80,'local prediction cannot spend meter');
    guest.coopRoster({...guest.coop.network.room,host:ids[1]});assert.equal(guest.wrestlerState().drivePhase,ms<200?0:2);assert.equal(guest.wrestlerState().momentum,ms<200?80:35);assert.equal(guest.wrestlerState().utilityCool,ms<200?0:5);assert.equal(guest.coop.members[ids[1]].utilityTag,2);assert.equal(guest.P.rattusDriveInput,null);
  }
});

test('High Tide uses actual submerged head rather than an avatar wet flag and keeps interrupted cast costs',()=>{
  const {host,guest,member,send,sync,advance}=party('high-tide'),q=host.wrestlerState(member),s=host.rogueRun.survival;const aim={x:guest.P.x+100,y:guest.P.y-12};q.momentum=80;
  s.waterY=guest.P.y-40;send([event(1,'utility',1,{phase:'start',...aim}),event(2,'skill',1,{phase:'start',x:guest.P.x,y:guest.P.y})],{...guest.coopAvatar(),wet:false});
  assert.equal(q.drivePhase,0);assert.equal(q.stompPhase,0);assert.equal(q.momentum,80);assert.equal(member.avatar.wet,true);
  s.waterY=guest.P.y+40;send([event(3,'utility',2,{phase:'start',...aim})]);advance(250);send([event(4,'utility',3,{phase:'release',startTag:2,...aim})]);assert.equal(q.drivePhase,2);assert.equal(q.momentum,35);
  s.waterY=member.avatar.y-40;advance(100);const x=member.avatar.x+18;send([],{...guest.coopAvatar(),x,y:member.avatar.y,wet:false,vx:180});assert.equal(q.drivePhase,0);assert.equal(q.momentum,35);assert.equal(q.utilityCool,5);assert.equal(member.avatar.x,x,'honest bounded movement into water is accepted before the cast cancels');assert.equal(member.avatar.wet,true);
  sync();assert.equal(guest.wrestlerState().utilityCool,5);assert.equal(guest.wrestlerState().drivePhase,0);
});

test('new correction and promotion clear guest motion markers and resume from the last accepted body',()=>{
  const {host,guest,member,send,sync,advance}=party(),q=host.wrestlerState(member),aim={x:guest.P.x+100,y:guest.P.y-12};q.momentum=80;
  send([event(1,'utility',1,{phase:'start',...aim})]);advance(600);send([event(2,'utility',2,{phase:'release',startTag:1,...aim})]);advance(100);send([],{...guest.coopAvatar(),x:member.avatar.x+18,y:member.avatar.y,vx:180});sync();
  guest.P.x=member.avatar.x+40;guest.P.rattusMotionObserved={kind:'drive',serial:q.driveSerial,world:1,travel:58,completed:1};guest.P.rattusCancelledCasts={drive:q.driveSerial};
  send([],{...guest.coopAvatar(),x:99999});sync();assert.equal(guest.P.x,member.avatar.x);assert.equal(guest.P.vx,member.avatar.vx);assert.equal(guest.P.rattusMotionObserved,null);assert.equal(guest.P.rattusCancelledCasts,null);
  guest.P.rattusMotionObserved={kind:'drive',serial:q.driveSerial,world:1,travel:70,completed:1};guest.P.rattusCancelledCasts={drive:q.driveSerial};guest.P.x=member.avatar.x+52;sync();assert.equal(guest.P.rattusMotionObserved.travel,70,'same correction does not clear new local observation');
  const acceptedX=guest.coop.members[ids[1]].avatar.x,travel=guest.wrestlerState().driveTravel;guest.coopRoster({...guest.coop.network.room,host:ids[1]});
  assert.equal(guest.P.x,acceptedX,'promotion discards guest-only predicted displacement');assert.equal(guest.P.vx,member.avatar.vx);assert.equal(guest.P.rattusMotionObserved,null);assert.equal(guest.P.rattusCancelledCasts,null);assert.equal(guest.wrestlerState().driveTravel,travel);close(guest.rattusMotionIntent(undefined,.1).remainingPath,80-travel,'only accepted progress is resumed');
});

test('a rejected forged apex followed by delayed real guest descent reaches one accepted landing',()=>{
  const {host,guest,member,send,sync,advance}=party(),q=host.wrestlerState(member),target=anchor(host,guest.P.x+12,guest.P.y-12);target.boss=false;q.momentum=100;
  assert.equal(guest.rattusStomp(),true);send();sync();assert.equal(guest.P.pounce,1,'accepted E restores its actual native rise phase');
  for(let i=0;i<40&&q.stompPhase!==2;i++){advance(20);guest.updatePlayer(.02,{axis:0,top:88});send([]);host.updateRattusCombat(.02);sync();}
  assert.equal(q.stompPhase,2);assert.ok(q.stompSeenAir);assert.equal(q.stompConsumed,0);const apex=q.apexY,rise=q.stompRiseUsed,serial=q.stompSerial,acceptedY=member.avatar.y;
  send([],{...guest.coopAvatar(),y:acceptedY-90,vy:-500,pounce:1});assert.equal(member.avatar.y,acceptedY);assert.equal(q.apexY,apex);sync();assert.equal(guest.P.pounce,2,'correction restores accepted descent rather than a new jump');
  advance(1200);host.updateRattusCombat(1.2);
  for(let i=0;i<40&&!q.stompConsumed;i++){advance(20);guest.updatePlayer(.02,{axis:0,top:88});send([]);host.updateRattusCombat(.02);sync();}
  assert.equal(q.stompConsumed,1,'real resumed flight cannot be pinned to an expired global descent curve');assert.equal(q.stompSerial,serial);assert.equal(q.apexY,apex);assert.equal(q.stompRiseUsed,rise,'correction never replenishes the accepted ascent budget');assert.ok(target.hp<50);const hp=target.hp;
  advance(20);guest.updatePlayer(.02,{axis:0,top:88});send([]);assert.equal(target.hp,hp,'grounded repeat cannot emit another impact');
});

test('rejected ascent and delayed actual resumption expire ascent without renewing apex or rise budget',()=>{
  const {host,guest,member,send,sync,advance}=party(),q=host.wrestlerState(member),target=anchor(host,guest.P.x+12,guest.P.y-12);target.boss=false;q.momentum=100;
  assert.equal(guest.rattusStomp(),true);send();sync();
  for(let i=0;i<5;i++){advance(20);guest.updatePlayer(.02,{axis:0,top:88});send([]);host.updateRattusCombat(.02);sync();}
  assert.equal(q.stompPhase,1);assert.ok(q.stompSeenAir);assert.ok(member.avatar.vy<0);const apex=q.apexY,rise=q.stompRiseUsed,serial=q.stompSerial,acceptedY=member.avatar.y;
  send([],{...guest.coopAvatar(),y:acceptedY-90,vy:-500,pounce:1});sync();assert.equal(member.avatar.y,acceptedY);assert.equal(q.apexY,apex);
  advance(1200);host.updateRattusCombat(1.2);
  assert.equal(q.stompPhase,2);send([],{...guest.coopAvatar(),y:acceptedY-5,vy:-100,pounce:1});assert.equal(member.avatar.y,acceptedY,'elapsed ascent cannot grant a late invented apex');assert.equal(q.apexY,apex);assert.equal(q.stompRiseUsed,rise);sync();
  for(let i=0;i<60&&!q.stompConsumed;i++){advance(20);guest.updatePlayer(.02,{axis:0,top:88});send([]);host.updateRattusCombat(.02);sync();}
  assert.equal(q.stompConsumed,1,'expired accepted ascent transitions to real resumed descent instead of endless correction');assert.equal(q.stompSerial,serial);assert.equal(q.apexY,apex);assert.equal(q.stompRiseUsed,rise);assert.equal(q.stompSample,100);assert.equal(q.stompSpent,50);assert.ok(target.hp<50);const hp=target.hp;
  advance(20);guest.updatePlayer(.02,{axis:0,top:88});send([]);assert.equal(target.hp,hp);
});

test('the first validated segment after a rejected Stomp packet can land once without another airborne packet',()=>{
  const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member),target=anchor(host,guest.P.x+12,guest.P.y-12);target.boss=false;q.momentum=100;
  send([event(1,'skill',1,{phase:'start',x:guest.P.x,y:guest.P.y})]);const origin={...member.avatar};
  advance(100);const rise=-q.stompLaunchVY*.1-.5*430*.1*.1;send([],{...origin,y:origin.y-rise,grounded:false,vy:q.stompLaunchVY+43,pounce:1});assert.equal(q.stompSeenAir,1);assert.equal(target.hp,50);
  const apex=q.apexY,budget=q.stompRiseUsed,serial=q.stompSerial,acceptedY=member.avatar.y;
  send([],{...member.avatar,y:acceptedY-90,vy:-500,pounce:1});assert.equal(member.avatar.y,acceptedY);assert.equal(member.runnerObserved,null);assert.equal(target.hp,50,'the rejected packet has no contact authority');
  advance(600);send([],{...origin,grounded:true,vy:0,pounce:2});
  assert.equal(q.stompConsumed,1,'first accepted real floor crossing after rejection resolves the paid cast');assert.equal(q.consumedLandingSerial,serial);assert.equal(q.apexY,apex);assert.equal(q.stompRiseUsed,budget);assert.ok(target.hp<50);const hp=target.hp;
  advance(100);send([],{...member.avatar,grounded:true,vy:0,pounce:2});assert.equal(target.hp,hp);
});

test('the first validated Driving segment after rejection can contact once while the rejected path cannot',()=>{
  const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member),origin={...member.avatar},aim={x:origin.x+100,y:origin.y-12},target=anchor(host,origin.x+45,origin.y-12);target.boss=false;q.momentum=80;
  const at=dx=>({...origin,x:origin.x+dx,y:host.surfaceY(origin.x+dx),vx:180});
  send([event(1,'utility',1,{phase:'start',...aim})]);advance(600);send([event(2,'utility',2,{phase:'release',startTag:1,...aim})]);
  advance(110);send([],at(18));assert.equal(target.hp,50);const firstTravel=q.driveTravel;assert.ok(firstTravel>=18&&firstTravel<19);
  send([],{...member.avatar,x:origin.x+80,vx:180});assert.equal(member.avatar.x,origin.x+18);assert.equal(member.runnerObserved,null);assert.equal(target.hp,50);
  advance(110);send([],at(36));assert.ok(q.driveTravel>firstTravel&&q.driveTravel>=36);assert.ok(target.hp<50,'validated resumed sweep resolves its genuine target contact');assert.equal(q.driveRewarded,1);assert.equal(q.momentum,40);const hp=target.hp;
  advance(110);send([],at(54));assert.equal(target.hp,hp);assert.equal(q.momentum,40,'a repeated target cannot give another cast reward');
});

// One guest over a connection with a delay and unevenly arriving packets, 15 of them a second each way.
function lagged(delay,jitter,prepare,act,seconds=1.6){
  const step=1/60,p=party(),{host,guest,member,peers,send,sync,advance}=p,up=[],down=[];let sent=0,n=0;host.wrestlerState(member).momentum=100;prepare(p);sync();const lay=()=>Object.assign(bare(guest),{platforms:host.stageLayout().platforms,ground:host.stageLayout().ground});lay();
  const wobble=()=>jitter*((n*7919)%11/10-.5),from={x:guest.P.x,y:guest.P.y};let high=0,far=0,thrown=0;
  const run=(time,axis=0)=>{for(let t=0;t<time;t+=step){
    const was={x:guest.P.x,y:guest.P.y};n++;advance(step*1000);guest.updatePlayer(step,{axis,top:88});guest.updateRattusCombat(step);host.updateRattusCombat(step);high=Math.max(high,from.y-guest.P.y);far=Math.max(far,guest.P.x-from.x);sent+=step;
    if(sent>=.066){sent=0;up.push({at:n*step+delay+wobble(),avatar:JSON.parse(JSON.stringify(guest.coopAvatar())),actions:peers[1].pending.map(a=>({...a}))});down.push({at:n*step+delay+wobble(),state:JSON.parse(JSON.stringify(host.coopCapture()))});}
    while(up.length&&up[0].at<=n*step){const q=up.shift();send(q.actions,q.avatar);}
    while(down.length&&down[0].at<=n*step){guest.coopState(down.shift().state);lay();}
    thrown=Math.max(thrown,Math.abs(guest.P.x-was.x)-180*step,Math.abs(guest.P.y-was.y)-340*step);
  }};
  run(.5);const before=member.runnerCorrection?member.runnerCorrection.serial:0;act(guest,run,from);run(seconds);
  return {high,far,thrown,corrections:(member.runnerCorrection?member.runnerCorrection.serial:0)-before,q:host.wrestlerState(member)};
}
const connections=[[.02,0],[.06,.02],[.06,.04],[.12,.04],[.2,.05]],named=([delay,jitter])=>`${delay*1000} ms, jitter ${jitter*1000} ms`;

test('a guest stomps as high as anyone alone at every delay, and is free to act again soon after',()=>{
  for(const c of connections){
    const r=lagged(...c,()=>{},guest=>assert.equal(guest.rattusStomp(),true));
    assert.ok(r.high>40,`${named(c)}: ${r.high.toFixed(1)} of 43 px`);assert.ok(r.q.stompSerial>0&&r.q.consumedLandingSerial===r.q.stompSerial,`${named(c)}: the landing counts`);assert.equal(r.q.stompPhase,0,`${named(c)}: the stomp is over`);assert.ok(r.corrections<=2,`${named(c)}: ${r.corrections} corrections`);
  }
});

test('a guest drives as far as anyone alone at every delay',()=>{
  for(const c of connections){
    const r=lagged(...c,()=>{},(guest,run,from)=>{const aim={x:from.x+200,y:from.y-12};assert.equal(guest.rattusDrivingStart(aim),true);run(.7);assert.equal(guest.rattusDrivingRelease(aim),true);});
    assert.ok(r.far>75,`${named(c)}: ${r.far.toFixed(1)} of 80 px`);assert.equal(r.q.drivePhase,0,`${named(c)}: the drive is over`);assert.ok(r.corrections<=2,`${named(c)}: ${r.corrections} corrections`);
  }
});

test('a guest charges up a stair as far as anyone alone at every delay',()=>{
  for(const dir of [1,-1])for(const rise of [4,8,14])for(const c of connections){
    const stair=p=>{const {host,guest}=p,x=guest.P.x,y=guest.P.y-40,at=(id,near,far,top)=>({id,x:Math.min(x+dir*near,x+dir*far),y:top,w:far-near,h:3});
      host.stageLayout().ground={steps:true};host.stageLayout().platforms=[at('low',-40,16,y),at('step',16,38,y-rise),at('high',38,160,y-2*rise)];Object.assign(guest.P,{y,platform:'low',grounded:true});};
    let end;const r=lagged(...c,stair,(guest,run,from)=>{const aim={x:guest.P.x+dir*200,y:guest.P.y-12};assert.equal(guest.rattusDrivingStart(aim),true);run(.7);assert.equal(guest.rattusDrivingRelease(aim),true);end=()=>[dir*(guest.P.x-from.x),from.y-guest.P.y];});
    const [far,up]=end(),label=`${named(c)}, ${rise} px steps, ${dir>0?'right':'left'}`;
    assert.ok(far>76-2*rise,`${label}: ${far.toFixed(1)} of ${80-2*rise} px`);assert.ok(Math.abs(up-2*rise)<1,`${label}: ${up.toFixed(1)} px up`);assert.equal(r.q.drivePhase,0,`${label}: the drive is over`);assert.ok(r.corrections<=2,`${label}: ${r.corrections} corrections`);
  }
});

test('a guest charges off a low step as far as anyone alone at every delay',()=>{
  for(const dir of [1,-1])for(const drop of [1,3,6])for(const c of connections){
    const steps=({host,guest})=>{const x=guest.P.x,y=guest.P.y-40,at=(id,near,far,top)=>({id,solid:true,x:Math.min(x+dir*near,x+dir*far),y:top,w:far-near,h:30});
      host.stageLayout().platforms=[at('high',-40,21,y),at('low',21,240,y+drop)];Object.assign(guest.P,{y,platform:'high',grounded:true});};
    let end;const r=lagged(...c,steps,(guest,run,from)=>{const aim={x:guest.P.x+dir*200,y:guest.P.y-12};assert.equal(guest.rattusDrivingStart(aim),true);run(.7);assert.equal(guest.rattusDrivingRelease(aim),true);end=()=>[dir*(guest.P.x-from.x),guest.P.y-from.y];}),[far,down]=end(),label=`${named(c)}, ${drop} px down, ${dir>0?'right':'left'}`;
    assert.ok(far>76,`${label}: ${far.toFixed(1)} of 80 px`);assert.equal(down,drop,`${label}: ends on the lower floor`);assert.ok(r.thrown<1,`${label}: thrown ${r.thrown.toFixed(1)} px`);assert.equal(r.q.drivePhase,0,`${label}: the drive is over`);assert.ok(r.corrections<=2,`${label}: ${r.corrections} corrections`);
  }
});

test('a guest charges up a low block as far as anyone alone at every delay',()=>{
  for(const dir of [1,-1])for(const rise of [6,10])for(const c of connections){
    const block=({host,guest})=>{const x=guest.P.x,y=guest.P.y-40,at=(id,near,far,top)=>({id,solid:true,x:Math.min(x+dir*near,x+dir*far),y:top,w:far-near,h:30});
      host.stageLayout().platforms=[at('low',-40,40,y),at('high',21,240,y-rise)];Object.assign(guest.P,{y,platform:'low',grounded:true});};
    let end;const r=lagged(...c,block,(guest,run,from)=>{const aim={x:guest.P.x+dir*200,y:guest.P.y-12};assert.equal(guest.rattusDrivingStart(aim),true);run(.7);assert.equal(guest.rattusDrivingRelease(aim),true);end=()=>[dir*(guest.P.x-from.x),from.y-guest.P.y];}),[far,up]=end(),label=`${named(c)}, ${rise} px up, ${dir>0?'right':'left'}`;
    assert.ok(far>76-rise,`${label}: ${far.toFixed(1)} of ${80-rise} px`);assert.equal(up,rise,`${label}: ends on the higher floor`);assert.ok(r.thrown<1,`${label}: thrown ${r.thrown.toFixed(1)} px`);assert.equal(r.q.drivePhase,0,`${label}: the drive is over`);assert.ok(r.corrections<=2,`${label}: ${r.corrections} corrections`);
  }
});

test('a guest whose charge ends at a wall or over an edge is not thrown back, whatever they press next',()=>{
  const slab=(id,x,y,w,more)=>({id,x,y,w,h:3,...more}),ends={wall:[0,(x,y,d)=>[slab('wall',d>0?x+40:x-60,y-80,20,{h:120,solid:true})]],edge:[40,(x,y,d)=>[slab('low',d>0?x-60:x-40,y,100)]]};
  for(const [name,[up,lay]] of Object.entries(ends))for(const d of [1,-1])for(const c of connections){
    let phase;const place=({host,guest,member})=>{phase=()=>host.wrestlerState(member).drivePhase;const x=guest.P.x,y=guest.P.y-up;host.stageLayout().platforms=lay(x,y,d);Object.assign(guest.P,{y,platform:up?'low':null,grounded:true});};
    const r=lagged(...c,place,(guest,run)=>{const aim={x:guest.P.x+d*200,y:guest.P.y-12};assert.equal(guest.rattusDrivingStart(aim),true);run(.7);assert.equal(guest.rattusDrivingRelease(aim),true);run(.45);if(c===connections[0]&&!up)assert.equal(phase(),0,'the host knows at once that the wall ended it');run(.25);run(.6,-d);}),label=`${name}, ${named(c)}, ${d>0?'right':'left'}`;
    assert.ok(r.thrown<1,`${label}: thrown ${r.thrown.toFixed(1)} px`);assert.ok(r.corrections<=1,`${label}: ${r.corrections} corrections`);assert.equal(r.q.drivePhase,0,`${label}: the charge is over`);
  }
});

test('a guest latched onto something heavy is pulled there at every delay',()=>{
  for(const c of connections){
    const r=lagged(...c,({host,guest})=>anchor(host,guest.P.x+80,guest.P.y-12),(guest,run,from)=>assert.equal(guest.rattusLatch({x:from.x+80,y:from.y-12}),true));
    assert.ok(r.far>68,`${named(c)}: ${r.far.toFixed(1)} of 74 px`);assert.ok(r.corrections<=2,`${named(c)}: ${r.corrections} corrections`);
  }
});

test('a guest whose stomp clips the corner of a rock slides round it and is not thrown back',()=>{
  for(const side of [-1,1])for(const clip of [1,2,3])for(const c of connections){
    const rock=p=>{const {host,guest}=p,x=guest.P.x,y=guest.P.y;host.stageLayout().platforms=[{id:'rock',solid:true,x:side<0?x+4-clip:x-44+clip,y:y-60,w:40,h:36}];};
    const r=lagged(...c,rock,guest=>assert.equal(guest.rattusStomp(),true));
    assert.ok(r.high>40,`${named(c)}, ${clip} px: ${r.high.toFixed(1)} of 43 px`);assert.ok(r.thrown<1,`${named(c)}, ${clip} px: thrown ${r.thrown.toFixed(1)} px`);assert.ok(r.corrections<=2,`${named(c)}, ${clip} px: ${r.corrections} corrections`);assert.equal(r.q.stompPhase,0);
  }
});

test('a guest charges down open ground as far as anyone alone at every delay',()=>{
  // Garden 11 falls 14 px over the 40 px to the right of here, garden 14 as steeply to the left.
  for(const [world,at,dir] of [[11,120,1],[14,440,-1]])for(const c of connections){
    const slope=({host,guest,member})=>{for(const g of [host,guest]){g.rogueRun.world=world;g.rogueRun.seed=1;g.activeStageLayout=null;bare(g);}const x=host.levelOriginX(world)+at,y=host.surfaceY(x);Object.assign(guest.P,{x,y,platform:null,grounded:true});Object.assign(member.avatar,{x,y,world,grounded:true});};
    const r=lagged(...c,slope,(guest,run,from)=>{const aim={x:guest.P.x+dir*200,y:guest.P.y-12};assert.equal(guest.rattusDrivingStart(aim),true);run(.7);assert.equal(guest.rattusDrivingRelease(aim),true);});
    assert.ok(r.thrown<1,`garden ${world}, ${named(c)}: thrown ${r.thrown.toFixed(1)} px`);assert.ok(r.corrections<=2,`garden ${world}, ${named(c)}: ${r.corrections} corrections`);
  }
});

test('a place from before the last correction cannot come back, and nobody stays lost over it',()=>{
  const {host,guest,member,send,sync,advance}=party(),old=guest.coopAvatar(),away={...old,x:old.x+60};
  advance(66);send([],away);assert.equal(member.avatar.x,old.x);const {serial}=member.runnerCorrection;
  for(let i=0;i<12;i++){advance(66);send([],away);assert.equal(member.avatar.x,old.x,`${i*66} ms later`);assert.equal(member.runnerCorrection.serial,serial,'no second correction for the same mistake');}
  sync();assert.equal(guest.P.x,old.x);guest.P.x+=4;advance(66);send([]);assert.equal(member.avatar.x,old.x+4,'from the corrected place they go on');
  // Whoever does not answer the correction, on an older version say, counts again after a second.
  advance(66);send([],{...away,x:old.x+90,corrected:0});assert.equal(member.avatar.x,old.x+4);advance(1100);send([],{...away,x:old.x+90,corrected:0});assert.equal(member.avatar.x,old.x+90);
  // A correction from the garden before is no news in this one.
  send([],{...away,x:old.x+400,corrected:0});assert.equal(member.runnerCorrection.serial,serial+1);member.runnerCorrection.world=9;
  advance(300);send([],{...away,x:old.x+125,corrected:0});assert.equal(member.avatar.x,old.x+125);
});

test('a guest who charges at a wall right ahead hits the pest before it, and the boot after it counts',()=>{
  for(const gap of [2,5,9])for(const c of connections){
    let k;const health=[50],wall=({host,guest})=>{const {x,y}=guest.P;host.stageLayout().platforms=[{id:'wall',solid:true,x:x+4+gap,y:y-60,w:30,h:60}];k=anchor(host,x+3+gap,y-12);};
    lagged(...c,wall,(guest,run)=>{
      const watch=frames=>{while(frames-->0){run(1/60);if(k.hp<health.at(-1))health.push(k.hp);}},phase=()=>guest.rattusPhasePolicy().phase,aim={x:guest.P.x+96,y:guest.P.y-12};
      assert.equal(guest.rattusDrivingStart(aim),true);watch(30);assert.equal(guest.rattusDrivingRelease(aim),true);
      // The boot is pressed the moment this screen allows it.
      watch(1);for(let i=0;i<90&&phase()!=='none';i++)watch(1);
      assert.equal(phase(),'none');guest.throwBomb({x:k.x,y:k.y},0);watch(60);
    },.1);
    assert.equal(health.length,3,`${gap} px, ${named(c)}: the pest's health went ${health.map(v=>v.toFixed(1)).join(', ')}`);
  }
});

test('a guest who stomps while running is never pulled back, and boots as soon as anyone alone after it',()=>{
  for(const c of connections){
    let free=0;const r=lagged(...c,()=>{},(guest,run)=>{
      run(.4,1);assert.equal(guest.rattusStomp(),true);let landed=0;
      for(let i=0;i<150&&!free;i++){run(1/60,1);const marker=guest.P.rattusMotionObserved;if(!landed&&marker&&marker.kind==='stomp'&&marker.completed)landed=i;if(landed&&guest.rattusPhasePolicy().phase==='none')free=i-landed;}
      run(.3,1);assert.equal(guest.rattusPhasePolicy().phase,'none','the pause does not come a second time');
    },.2);
    assert.ok(r.thrown<1,`${named(c)}: thrown ${r.thrown.toFixed(1)} px`);assert.equal(r.corrections,2,`${named(c)}: ${r.corrections} corrections`);assert.ok(free>=11&&free<=13,`${named(c)}: free after ${free} frames`);
  }
});

test('the host takes a boot pressed after the pause on the own screen, though its own count of the pause still runs',()=>{
  const {host,guest,member,send,advance}=party(),q=host.wrestlerState(member),{x,y}=guest.P,aim={x:x+100,y:y-12},k=anchor(host,x+30,y-12);
  send([event(1,'utility',1,{phase:'start',...aim})]);advance(600);send([event(2,'utility',2,{phase:'release',startTag:1,...aim})]);
  const over={...guest.coopAvatar(),x:x+12,driving:q.driveSerial,driven:q.driveSerial};advance(66);send([],over);assert.equal(q.drivePhase,0);const {hp}=k;
  advance(130);assert.ok(host.rattusCaptureWrestler(q).driveRecoveryT>0);send([event(3,'throw',1,{x:k.x,y:k.y})],over);assert.ok(k.hp<hp,'the boot lands');
});

test('a friend who becomes host after a long silence stays where they are, and only a cast under way starts from the last word on it',()=>{
  for(const kit of [{classId:'runner',skinId:'rattus'},{classId:'bulwark',skinId:'cairn'},{classId:'herbalist',skinId:'moon'}]){
    const {guest,sync,advance}=party('garden',kit);sync();advance(11000);const x=guest.P.x+=140;
    guest.coopRoster({...guest.coop.network.room,host:ids[1]});assert.equal(guest.coop.host,true);assert.equal(guest.P.x,x,kit.classId);
  }
  for(const charge of ['under way','over on the own screen','over for everybody']){
    const {host,guest,member,send,sync,advance}=party(),{x,y}=guest.P,aim={x:x+100,y:y-12};host.wrestlerState(member).momentum=100;
    send([event(1,'utility',1,{phase:'start',...aim})]);advance(600);send([event(2,'utility',2,{phase:'release',startTag:1,...aim})]);const serial=host.wrestlerState(member).driveSerial;
    if(charge==='over for everybody'){advance(66);send([],{...guest.coopAvatar(),x:x+12,driving:serial,driven:serial});assert.ok(host.rattusCaptureWrestler(host.wrestlerState(member)).driveRecoveryT>0);}
    sync();guest.P.x=x+140;if(charge==='over on the own screen')guest.P.rattusMotionObserved={world:1,kind:'driving',serial,completed:true,recoveryUntil:0};
    guest.coopRoster({...guest.coop.network.room,host:ids[1]});const on=charge==='under way';assert.equal(guest.wrestlerState().drivePhase,on?2:0,charge);assert.equal(guest.P.x,on?x:x+140,charge);
  }
});
