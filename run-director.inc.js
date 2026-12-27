var RUN_STAGES=20,runLoot=[],runEncounters=[],runHazards=[],runDropId=0,hazardId=0,bossEvent=null,guardianView={key:'',found:false};
var GARDEN_BOSSES=[
  ['sprout-sentinel','SPROUT SENTINEL','roots'],['dew-duke','DEW DUKE','leap'],
  ['thorn-duelist','THORN DUELIST','dash'],['spore-oracle','SPORE ORACLE','spores'],
  ['mossback','MOSSBACK','milestone'],['root-ram','ROOT RAM','charge'],
  ['silk-weaver','SILK WEAVER','web'],['glass-snail','GLASS SNAIL','shell'],
  ['wick-hermit','WICK HERMIT','wick'],['tiara-head','TIARA','head'],
  ['frostjaw','FROSTJAW','pincer'],['spindle-widow','SPINDLE WIDOW','spindle'],
  ['orchard-mimic','ORCHARD MIMIC','orchard'],['tuning-fork','TUNING FORK','echo'],
  ['moon-moth','MOON MOTH','milestone'],['kiln-beetle','KILN BEETLE','furnace'],
  ['ash-ferryman','ASH FERRYMAN','ferry'],['compost-choir','COMPOST CHOIR','choir'],
  ['seed-engine','SEED ENGINE','engine'],['hollow-crown','HOLLOW CROWN','crown']
];
function gardenBossSpec(stage){var w=Math.max(1,Math.min(RUN_STAGES,stage|0)),s=GARDEN_BOSSES[w-1];return {id:s[0],name:s[1],pattern:s[2],stage:w,remix:Math.floor((w-1)/7)};}
function guardianBodyOffset(id){return id==='hollow-crown'?32:id==='tiara-head'?19:id==='mossback'?8:13;}
function guardianSiteIndex(seed,stage){
  var h=Math.imul((seed>>>0)^Math.imul(stage,0x9e3779b9),0x85ebca6b);
  h=Math.imul(h^h>>>13,0xc2b2ae35);return ((h^h>>>16)>>>0)%3;
}
function guardianCourtPlant(p,e){
  return !!(e&&!p.dead&&p.health>0&&Math.abs(p.x-e.courtX)<=160&&p.x>=e.courtLeft+8&&p.x<=e.courtRight-8);
}
function guardianGardenPlant(){
  return bossEvent&&gardenPlots.find(function(p){return p.growth>.12&&guardianCourtPlant(p,bossEvent);});
}
function initBossEvent(){
  if(relicRunMode()){bossEvent=null;return;}
  var sites=stageLayout().guardianSites,index=guardianSiteIndex(rogueRun.seed,worldLevel()),site=sites[index];
  bossEvent={stage:worldLevel(),siteId:site.id,siteIndex:index,x:site.x,y:site.y,courtX:site.courtX,courtY:site.courtY,courtLeft:site.courtLeft,courtRight:site.courtRight,status:'ready',startedAt:0};
  var id='guardian:'+worldLevel()+':seeds';
  if(!coopGuest()&&!seedCollected[id]&&!seedPickups.some(function(q){return q.id===id;}))seedPickups.push({id:id,guardianCache:true,x:site.x,y:site.y-6,amount:2,fall:false,ph:worldLevel()});
}
function interactBossEvent(){
  if(relicRunMode()||!bossEvent||bossEvent.stage!==worldLevel()||bossEvent.status!=='ready'||Math.abs(P.x-bossEvent.x)>16||Math.abs(P.y-bossEvent.y)>6||!P.grounded||P.wet||rogueRun.ended)return false;
  if(!guardianGardenPlant()){return false;}
  // Until the last wave is over, a Tend that can care for a plant or sow a seed does so, also right at the shrine.
  if((gardenWave<FINAL_WAVE||gardenRaidActive)&&Math.abs(P.y-surfaceY(P.x))<=4&&(nearestGardenPlot(P.x,18)||gardenSeeds>0))return false;
  if(gardenRaidActive)return true; // Each wave brings a boon of its own. The guardian would end it without one.
  if(coopGuest())return coopAction('encounter');
  if(runEncounters.some(function(e){return e.active&&!e.done;})){return true;}
  if(liveBoss())return true;
  if(floatKrek.length>=MAX_ACTIVE_ENEMIES){return true;}
  return startGardenGuardian();
}
function updateGuardianCall(dt){
  if(coopGuest()||!gardenWave||gardenRaidActive||!runActive)return false;
  var plant,caller=seedActors().find(function(a){
    var p=a.p,remote=a.member&&a.id!==coop.me;
    if(!p||!(remote?p.gardenTend&&performance.now()-a.member.last<500:heldSpace||heldDown||swipeDown))return false;
    if(!p.grounded||p.wet||p.dodging||p.dodgeT>0||p.tun>0||Math.abs(p.vx)>8||seedDown(a.member)||seedReviveTarget(a))return false;
    if(rattusPolicy(a.member).blockTend||cairnPolicy(a.member).blockTend||mycelPolicy(a.member).blockTend)return false;
    if(mechOwnerClass(a.member)==='mech'&&(p.mechWindup>0||engineerState(a.member).overloadWindup>0))return false;
    if(!['free','task','toCrouch','squat','watering'].includes(p.st))return false;
    plant=nearestGardenPlot(p.x,18);
    return plant&&plant.health>0&&(plant.growth>.12||gardenWave>=FINAL_WAVE);
  });
  if(!caller||floatKrek.length>=MAX_ACTIVE_ENEMIES){bossEvent=null;return false;}
  if(!bossEvent||bossEvent.plantId!==plant.id||bossEvent.caller!==caller.id){
    var x=Math.max(136,Math.min(window.MaxMasterMapData.width-136,plant.x)),y=surfaceY(plant.x);
    bossEvent={stage:worldLevel(),status:'calling',plantId:plant.id,caller:caller.id,hold:0,x:plant.x,y:y,courtX:x,courtY:y,courtLeft:x-136,courtRight:x+136};
  }
  bossEvent.hold+=dt;
  if(bossEvent.hold<1)return false;
  chime([330,494,659],.085,.05);
  return startGardenGuardian();
}
function startGardenGuardian(){
  var k=makeStageBoss(worldLevel());
  k.courtX=bossEvent.courtX;k.courtY=bossEvent.courtY;k.courtLeft=bossEvent.courtLeft;k.courtRight=bossEvent.courtRight;
  var origin=bossEvent.plantId?bossEvent.x:k.courtX,side=bossEvent.plantId?(origin<window.MaxMasterMapData.width/2?1:-1):(worldLevel()%2?1:-1);
  var spawnX=guardianAimX(k,dryX(origin+side*76)),offset=guardianBodyOffset(k.bossId);
  safeEnemyPosition(k,spawnX,surfaceY(spawnX)-offset);k.x=guardianAimX(k,k.x);k.y=surfaceY(k.x)-offset;k.cool=2.6;
  resetGuardianNodes(k);
  bossEvent.status='active';bossEvent.startedAt=runElapsed;
  gardenRaidActive=true;gardenBossSpawned=true;if(!bossEvent.plantId)gardenWave=FINAL_WAVE;
  rogueRun.raidRemaining=0;rogueRun.raidTotal=1;
  floatKrek.push(k);
  return true;
}
function gardenBossDefeated(k){
  if(relicRunMode()||!k.boss||k.guardianStage!==worldLevel()||rogueRun.bossDefeated)return;
  rogueRun.bossDefeated=true;rogueRun.overstay=null;
  if(bossEvent)bossEvent.status='defeated';
  runHazards=runHazards.filter(function(h){return h.guardianStage!==worldLevel();});
  floatKrek.forEach(function(q){if(q.guardianAdd===worldLevel()){q.raid=false;staggerKrek(q,30);}});
  gardenPlots.forEach(function(p){if(!p.dead){p.health=clamp01(p.health+.22);p.moisture=clamp01(p.moisture+.3);p.pulse=1.7;}});
  rogueMeta.petals=(rogueMeta.petals|0)+1;
  levelCleared();
}
function drawBossEvent(t){
  if(relicRunMode()||!bossEvent||bossEvent.plantId||bossEvent.stage!==worldLevel())return;
  var x=Math.round(bossEvent.x-camX),y=Math.round(bossEvent.y-camY);
  var key=rogueRun.seed+':'+bossEvent.stage+':'+bossEvent.siteId;
  if(guardianView.key!==key)guardianView={key:key,found:false};
  if(x>=-9&&x<=IW+9&&y>=0&&y<=IH+24&&Math.hypot(P.x-bossEvent.x,P.y-bossEvent.y)<90)guardianView.found=true;
  var ready=bossEvent.status==='ready',readyPlant=!!guardianGardenPlant(),ink=ready?'#e0b54f':'#536448',core=ready&&readyPlant?'#77bbb9':'#657668';
  var turtle=window.MaxTurtleArt&&window.MaxTurtleArt.enabled(stageLayout());
  var nearCourt=Math.abs(P.x-bossEvent.courtX)<(turtle?53:28)&&Math.abs(P.y-bossEvent.courtY)<16;
  // The turtle's entry court is known terrain; its distant shrine stays hidden.
  var entryCourt=turtle&&gardenSeeds>0&&nearCourt&&!gardenPlots.some(function(p){return guardianCourtPlant(p,bossEvent);});
  if(ready&&(guardianView.found||entryCourt)&&(Math.abs(bossEvent.courtX-bossEvent.x)>8||bossEvent.courtY-bossEvent.y>24)){
    var cx=Math.round(bossEvent.courtX-camX),cy=Math.round(bossEvent.courtY-camY);
    if(cx>=-12&&cx<=IW+12&&cy>=0&&cy<=IH+8){
      rect(cx-10,cy,21,1,'#82725b');rect(cx-8,cy-2,3,2,ink);rect(cx+6,cy-2,3,2,ink);rect(cx-1,cy-3,3,3,core);
      if(!readyPlant&&nearCourt)drawGuideLabel('PLANT',cx,cy-19);
    }
  }
  if(x<-24||x>IW+24||y<-12||y>IH+35)return;
  if(!drawDistrictProp('altar',ready&&readyPlant,x,y)){
    rect(x-9,y-3,19,3,'#293b37');rect(x-6,y-9,13,6,'#536448');
    rect(x-2,y-19,5,11,'#1d2b34');rect(x-5,y-20,3,5,ink);rect(x+3,y-20,3,5,ink);
    rect(x-1,y-24,3,5,ink);rect(x-1,y-12,3,3,ready?core:'#536448');
  }
  if(ready){
    var glint=Math.round(Math.sin(t*2.8)*3);rect(x-8,y-20+glint,1,1,ink);rect(x+8,y-17-glint,1,1,ink);
  }
  if(ready&&Math.abs(P.x-bossEvent.x)<44&&Math.abs(P.y-bossEvent.y)<32){
    var trial=runEncounters.some(function(e){return e.active&&!e.done;}),label=!readyPlant?(!turtle&&bossEvent.courtY-bossEvent.y>24?'PLANT BELOW':'PLANT'):trial?'TRIAL ACTIVE':gardenRaidActive||liveBoss()||floatKrek.length>=MAX_ACTIVE_ENEMIES?'CLEAR PESTS':'TEND';
    var courtCue=!readyPlant&&nearCourt&&(Math.abs(bossEvent.courtX-bossEvent.x)>8||bossEvent.courtY-bossEvent.y>24);
    if(!courtCue&&!rewardGuideObjective()&&chanceSeconds()==null)drawGuideLabel(label,x,y-40);
    // The guide's arrow already leads to a court without a plant.
    if(readyPlant)drawArrow(x-2,y-29+Math.round(Math.sin(t*4)),'down',ink);
  }else if(!turtle&&bossEvent.status==='active'&&bossEvent.courtY-bossEvent.y>24&&Math.abs(P.x-bossEvent.x)<44&&Math.abs(P.y-bossEvent.y)<32){
    drawArrow(x-2,y+3,'down','#e0b54f');
  }
}
var pickupNotice=null,hazardHits={},stageWeather=null;
var MAX_ACTIVE_ENEMIES=24;
var COMBAT_PROFILES={
  terraces:{kinds:[0,2,0,3,2,5,1,9,4,6,8,10,11],volley:false},
  canopy:{kinds:[2,3,2,4,0,6,9,2,1,5,8,10,11],volley:true},
  crossing:{kinds:[1,4,2,4,3,0,5,9,2,6,8,11,10],volley:true},
  ruins:{kinds:[5,0,4,1,5,6,2,9,0,3,8,10,11],volley:false},
  switchbacks:{kinds:[3,2,6,4,5,2,9,1,0,8,11,10],volley:true},
  crown:{kinds:[5,4,6,2,5,9,4,8,10,11,0,1,3],volley:true}
};
function stageCombatProfile(){
  var layout=typeof stageLayout==='function'?stageLayout():null;
  var kind=layout&&(layout.kind||layout.theme);
  return COMBAT_PROFILES[kind]||COMBAT_PROFILES[window.MaxStageLayout.theme(worldLevel())];
}
function enemyUnlocked(kind){
  var stage=worldLevel();
  if(kind===8)return stage>=({easy:12,medium:10,hard:9,insane:8}[rogueRun.difficulty]||10);
  if(kind<3)return true;
  var gate={3:[1,0,1],4:[2,18,2],5:[2,32,2],6:[3,48,3],9:[3,65,4],10:[4,82,4],11:[4,100,5]}[kind];
  if(!gate)return false;
  if(lastSeedMode())return gardenWave>=gate[2];
  return stage>=gate[0]||runElapsed>=gate[1]+(rogueRun.difficulty==='easy'?14:0);
}
function waveEnemyKind(index){
  var salt=worldLevel()*131+Math.max(0,gardenWave)*17;
  var draws=stageCombatProfile().kinds.map(function(kind,i){return {kind:kind,roll:secretHash(rogueRun.seed,salt+i)};});
  draws.sort(function(a,b){return a.roll-b.roll;});
  var kinds=Array.from(new Set(draws.map(function(draw){return draw.kind;}))).filter(enemyUnlocked);
  return kinds[Math.max(0,index|0)%kinds.length];
}
var RAID_PARTNERS={0:[1],1:[0,6],2:[3,11],3:[2,8],4:[5],5:[4,6],6:[1,5,11],8:[3],9:[10],10:[9],11:[2,6]};
function nextRunEnemyKind(){
  var d=rogueRun.enemyDirector||(rogueRun.enemyDirector={seen:0,last:-1,serial:0});
  var kinds=stageCombatProfile().kinds.filter(enemyUnlocked),unseen=kinds.filter(function(k){return !(d.seen&(1<<k));});
  var pool=unseen.length?unseen:kinds.filter(function(k){return k!==d.last;}),live=new Array(12).fill(0);
  floatKrek.forEach(function(k){if(!k.boss&&k.hp>0)live[k.kind]++;});
  var fewest=Math.min.apply(null,pool.map(function(kind){return live[kind];}));
  pool=pool.filter(function(kind){return live[kind]===fewest;});
  if(gardenRaidActive&&!lastSeedMode()&&(rogueRun.raidTotal-rogueRun.raidRemaining)%2===1){
    var partners=RAID_PARTNERS[d.last]||[],matches=pool.filter(function(kind){return partners.includes(kind);});
    if(matches.length)pool=matches;
  }
  var kind=pool[Math.floor(secretHash(rogueRun.seed,worldLevel()*419+(d.serial|0))*pool.length)];
  d.seen|=1<<kind;d.last=kind;d.serial=(d.serial|0)+1;return kind;
}
function safeEnemyPosition(k,x,y){
  if(masterMapMode())x=window.MaxMasterMap.x(window.MaxMasterMapData,x,12);
  var chosen=null,best=-1,players=runPlayers();
  for(var i=0;i<9;i++){
    var dx=i?Math.ceil(i/2)*44*(i%2?1:-1):0,cx=x+dx;if(masterMapMode())cx=window.MaxMasterMap.x(window.MaxMasterMapData,cx,12);var cy=y+surfaceY(cx)-surfaceY(x),distance=Infinity;
    players.forEach(function(a){distance=Math.min(distance,Math.hypot(cx-a.p.x,cy-(a.p.y-12)));});
    if(distance>best){best=distance;chosen={x:cx,y:cy};}
    if(distance>=72)break;
  }
  if(best<72&&!masterMapMode()){
    var left=Math.min.apply(null,players.map(function(a){return a.p.x;}))-80,right=Math.max.apply(null,players.map(function(a){return a.p.x;}))+80;
    var outside=Math.abs(left-x)<Math.abs(right-x)?left:right;chosen={x:outside,y:y+surfaceY(outside)-surfaceY(x)};
  }
  k.x=chosen.x;k.y=chosen.y;return k;
}
var runPixelFont=new Image();runPixelFont.src='assets/results-native/sprites/font-5x7.png';
function emptyTraits(){return {feathers:0,embers:0,dew:0};}
function cleanTraits(value){
  var out=emptyTraits();Object.keys(out).forEach(function(key){out[key]=Math.max(0,Math.min(99,(value&&value[key])|0));});return out;
}
function ownTraits(){return rogueRun.traits||(rogueRun.traits=emptyTraits());}
function featherJump(){var n=ownTraits().feathers;return Math.sqrt(1+.10*n/(1+.045*n));}
var TRAIT_EFFECT={feathers:'Jump higher',embers:'Stronger attacks',dew:'Stronger care'};
var TRAIT_UNLOCK={feathers:'Double jump',embers:'Ember burn',dew:'Rain dodge'};
function traitName(type,count){return (count===3?TRAIT_UNLOCK:TRAIT_EFFECT)[type];}
function traitNotice(type,count){
  pickupNotice={type:type,count:count,text:traitName(type,count),life:2.2};
  socialTone('gift');
}
function dropRunItem(type,x,y,owner){
  if(coopGuest()||!Object.hasOwn(emptyTraits(),type))return;
  var item={id:++runDropId,type:type,x:x,y:y==null?surfaceY(x)-10:y,owner:owner||'',ph:Math.random()*6.28};
  runLoot.push(item);return item;
}
function roomX(x){var b=stageLayout().bounds;return b?Math.max(b.x0+12,Math.min(b.x1-12,x)):x;}
// Every 2 px of open floor, dry unless they may wade, that a gardener can walk to from a spot without a jump.
function walkFloor(cx,floor,range,wade){
  var L=stageLayout(),S=window.MaxStageLayout,path=[];
  [-2,2].forEach(function(step){
    for(var x=cx+Math.max(0,step),px=cx,y=floor,on=null;Math.abs(x-cx)<=range;px=x,x+=step){
      // Between two ledges that do not meet there is a gap.
      var kept=on&&S.support(L,on.id,x),ledge=kept||S.at(L,x,y,6);if(on&&!kept&&ledge&&!ledge.solid&&(ledge.y<y||ledge.x-on.x-on.w>=6||on.x-ledge.x-ledge.w>=6))ledge=null;
      var next=ledge?ledge.y:bodyFloorY(x,y),wall=S.solid(L,px,y,x,next);
      if(wall&&wall.step){next=wall.y;ledge=S.at(L,x,next,1);} // A low block lifts the feet onto itself, a little before they stand on it.
      if(x!==roomX(x)||!ledge&&!(wall&&wall.step)&&Math.abs(next-y)>6||!wade&&playerWetAt(x,next)||wall&&(wall.x-x)*step<0)break;
      y=next;on=ledge;path.push({x:x,y:y,on:on&&on.id});
    }
  });
  return path;
}
function jumpRoom(x,y,rise){return !window.MaxStageLayout.solid(stageLayout(),x,y-rise,x,y-rise)&&combatLineClear(x,y-12,x,y-rise-20);}
// The parts of such a floor where a jump straight up is clear and lands back on it.
function jumpSpots(cx,floor,range){
  return clearJumpSpots(walkFloor(cx,floor,range));
}
function clearJumpSpots(path){
  var xs=path.map(function(q){return q.x;}),lo=Math.min.apply(null,xs)+8,hi=Math.max.apply(null,xs)-8;
  return path.filter(function(q){return q.x>=lo&&q.x<=hi&&!ladderAt(q.x,q.y-38,12)&&jumpRoom(q.x,q.y,26);});
}
var GIFT_RANGE=104;
// Three jump-high spots along one such floor, or null where they do not fit.
function giftSpots(cx,floor){
  // Beneath a low one-way shelf the gardener stays on the soil. The ordinary
  // walk probe would follow that shelf out over the drop instead.
  var shelf=window.MaxStageLayout.at(stageLayout(),cx,floor,6);
  if(shelf&&!shelf.solid&&shelf.y<floor-1)return null;
  // A phone shows about 60 px to each side; a fork that fits in there comes first.
  var spots=jumpSpots(cx,floor,GIFT_RANGE);return giftFork(cx,spots.filter(function(q){return Math.abs(q.x-cx)<=58;}),46)||giftFork(cx,spots,28);
}
function giftFork(cx,spots,gap){
  var fork=null;
  // A short ladder can grab the jump even when its top is below the gift.
  spots=spots.filter(function(q){return q.y<=bodyFloorY(q.x,q.y)+1&&!ladderAt(q.x,q.y,12,-1);});
  function near(x,lo,hi){return spots.reduce(function(best,q){return q.x>=lo&&q.x<=hi&&(!best||Math.abs(q.x-x)<Math.abs(best.x-x))?q:best;},null);}
  spots.forEach(function(c){
    var left=near(c.x-gap,c.x-60,c.x-28),right=near(c.x+gap,c.x+28,c.x+60);
    if(left&&right&&(!fork||Math.abs(c.x-cx)<Math.abs(fork[0].x-cx)))fork=[c,left,right];
  });
  return fork&&fork.map(function(q){return {x:q.x,y:q.y-38};});
}
// From a perch the guide can see several overlapping sets of stairs as one
// floor. Accept a single ledge, or a common way down to three walkable spots.
function sharedGiftLanding(fork,routes,at){
  var L=guideMap.layout,S=window.MaxStageLayout,bank=S.at(L,fork[0].x,fork[0].y+38,1);
  if(bank&&fork.every(function(q){return S.at(L,q.x,q.y+38,1)===bank;}))return true;
  if(!fork.every(function(q){return Math.abs(q.y-fork[0].y)<=10;}))return false;
  return routes[at].some(function(n){
    if(n.first&&n.first.y<n.first.fy)return false;
    // Allow one 2 px sample of rounding at the foot of the step.
    return fork.every(function(q){
      return n.cost+guideWalk(guideMap.floors[at],n.x,q.x)<=guideCost(routes,at,q.x)+2;
    });
  });
}
// A shelf just above the gardener can take a whole room to reach. Compare
// routes to dry floors long enough to walk beneath all three gifts.
function nearbyGiftSpots(cx,floor,home){
  growGuideMap();
  var routes=guideRoutes(guideFloor(cx,floor),cx),best=null,cost=Infinity;
  var raised=Math.abs(floor-surfaceY(cx))>1,L=stageLayout(),S=window.MaxStageLayout;
  if(raised&&home!=null){
    best=giftSpots(home,surfaceY(home));
    if(best)cost=Math.max.apply(null,best.map(function(q){return guideCost(routes,guideFloor(q.x,q.y+38),q.x);}));
  }
  routes.forEach(function(entries,at){
    if(entries.every(function(n){return n.cost>=cost;}))return;
    var path=guideMap.floors[at].path,dry=[];
    function consider(){
      if(dry.length<37)return; // two 28 px gaps and 8 px clear of each edge
      var spots=clearJumpSpots(dry);
      // On the way down, an overhang can catch the feet above the gift's base.
      if(raised)spots=spots.filter(function(q){return !S.landing(L,q.x,q.y-26,q.x,q.y-12);});
      // Routes enter each floor in order of cost. Centre a raised choice
      // where the gardener can get down, even if that is beside the perch.
      var fork=giftFork(raised?entries[0].x:cx,spots,28);
      if(!fork||raised&&!sharedGiftLanding(fork,routes,at))return;
      var far=Math.max.apply(null,fork.map(function(q){return guideCost(routes,at,q.x);}));
      if(far<cost){cost=far;best=fork;}
    }
    path.forEach(function(q){
      if(Math.abs(q.x-cx)<=340&&q.y<=bodyFloorY(q.x,q.y)+1&&!playerWetAt(q.x,q.y))dry.push(q);
      else if(dry.length){consider();dry=[];}
    });
    consider();
  });
  return best;
}
function movedGiftSpots(cx,floor,home){
  // If the plant is outside the local search, try a nearby landing before
  // sending the gardener back across the room. The lights still lead home.
  var y=surfaceY(home),fork=null;
  if(Math.abs(home-cx)>GIFT_RANGE&&!playerWetAt(cx,floor))fork=nearbyGiftSpots(cx,floor,home);
  if(!fork&&(cx!==home||floor!==y))fork=giftSpots(home,y);
  if(!fork)fork=nearbyGiftSpots(home,y);
  if(fork)return fork;
  // The guide can still be learning the room on a new host.
  var courts=(stageLayout().guardianSites||[]).map(function(site){return site.courtX;});
  courts.push(levelOriginX(worldLevel()));
  courts.sort(function(a,b){return Math.abs(a-home)-Math.abs(b-home);});
  for(var j=0;j<courts.length;j++){
    var x=courts[j],bank=giftSpots(x,surfaceY(x));if(bank)return bank;
  }
  return [0,-46,46].map(function(dx){return {x:roomX(home+dx),y:surfaceY(roomX(home+dx))-38};});
}
function dropRaidReward(){
  if(coopGuest()||gardenWave<1||gardenWave>FINAL_WAVE)return;
  var world=worldLevel(),bit=1<<(gardenWave-1),group=world+':'+gardenWave;
  runPlayers().forEach(function(a){
    var p=nearestGardenPlot(a.p.x);if(!p)return;
    var holder=a.member||rogueRun;
    if(holder.rewardWorld!==world){holder.rewardWorld=world;holder.rewardWaves=0;}
    if(holder.rewardWaves&bit)return;
    holder.rewardWaves=(holder.rewardWaves||0)|bit;
    // Walk beneath any gift without taking it, then jump to make the choice.
    var x=roomX(a.p.x),home=roomX(p.x),soil=bodyFloorY(x,a.p.y),ledge=window.MaxStageLayout.landing(stageLayout(),x,a.p.y-1,x,soil);
    var floor=ledge?ledge.y:soil,fork=giftSpots(x,floor),approach=!fork;
    if(!fork)fork=movedGiftSpots(x,floor,home);
    ['feathers','dew','embers'].forEach(function(type,index){
      var reward=dropRunItem(type,fork[index].x,fork[index].y,a.member&&a.member.id);
      if(!reward)return;
      reward.choiceGroup=group;reward.choiceWorld=world;reward.choiceWave=gardenWave;
      reward.choiceArmed=false;
      if(approach)reward.approach=true;
      if(!rogueRun.fireflyWard){reward.wave=gardenWave;reward.home=home;}
    });
  });
}
// Feet can land on either side of a walkable step (up to 10 px).
function underGift(actor,q){return Math.abs(actor.y-38-q.y)<=10;}
function onGiftBank(actor,q){
  if(Math.abs(actor.x-q.x)>18||!underGift(actor,q))return false;
  // The opposite lip of a gap can be in reach before takeoff. Stairs and
  // slopes on the same walkable floor still count as one landing.
  if(guideMap.layout!==stageLayout())return true;
  var bank=guideFloor(q.x,q.y+38),at=guideFloor(actor.x,actor.y);
  return bank<0||at<0||bank===at;
}
function armRunChoices(member){
  if(coopGuest()||rogueRun.ended||seedDown(member))return;
  var actor=member?coopMemberAvatar(member):P,owner=member?member.id:'';
  if(!actor||!actor.grounded||actor.wet||member&&member.id!==coop.me&&actor.world!==worldLevel())return;
  runLoot.forEach(function(q){
    if(!q.choiceGroup||q.choiceArmed||q.choiceWorld!==worldLevel()||(q.owner||'')!==owner)return;
    // A jump onto the next ledge must not buy whichever gift is in the way.
    if(q.approach&&!onGiftBank(actor,q))return;
    q.choiceArmed=true;
  });
}
function personalChoice(q,owner){
  return q.choiceGroup&&(q.owner||'')===owner&&q.choiceWorld===worldLevel()&&Number.isInteger(q.choiceWave)&&
    q.choiceWave>0&&q.choiceWave<=gardenWave&&q.choiceGroup===q.choiceWorld+':'+q.choiceWave&&Object.hasOwn(TRAIT_EFFECT,q.type);
}
// Walk the paint order backwards: at the same spot the newest gift is on top.
function nearestRunChoice(x,y,radius,collect){
  var owner=coop?coop.me:'',best=null;
  for(var i=runLoot.length-1;i>=0;i--){
    var q=runLoot[i];if(!personalChoice(q,owner))continue;
    if(collect&&q.claiming)return null; // Wait for the host's answer, even across snapshots.
    if(q.claiming||collect&&!q.choiceArmed)continue;
    var d=Math.hypot(q.x-x,q.y-y);
    if(d<radius){best=q;radius=d;}
  }
  return best;
}
function offersFireflies(item){
  return item.wave&&item.wave===gardenWave&&!gardenRaidActive&&(!bossEvent||bossEvent.status==='ready')&&
    !((rogueRun.fireflyClaims||0)&(1<<(item.wave-1)))&&
    rogueRun.clearedWorld!==worldLevel();
}
function claimRunItem(item,member,jump){
  var index=runLoot.indexOf(item),owner=member?member.id:'';
  if(coopGuest()||index<0||!Object.hasOwn(emptyTraits(),item.type)||item.owner&&item.owner!==owner)return false;
  if(item.choiceGroup){
    var remote=member&&coop&&member.id!==coop.me;
    if(remote?jump!==true:P.rewardJump!==true)return false;
    if(!item.choiceArmed||rogueRun.ended||seedDown(member)||!personalChoice(item,owner))return false;
    // Keep earlier forks for this gardener's next takeoff. This also gates
    // follow-up guest actions in the same packet and on the way back down.
    runLoot=runLoot.filter(function(q){
      if((q.owner||'')!==owner)return true;
      if(q.choiceGroup===item.choiceGroup)return false;
      if(q.choiceGroup)q.choiceArmed=false;
      return true;
    });
    if(!remote)P.rewardJump=false;
  }else runLoot.splice(index,1);
  awardRunItem(item.type,member);
  if(!offersFireflies(item))return true;
  rogueRun.fireflyClaims=(rogueRun.fireflyClaims||0)|(1<<(item.wave-1));
  runLoot.forEach(function(q){if(q.wave===gardenWave)delete q.wave;});
  rogueRun.firefly={world:worldLevel(),wave:gardenWave,home:item.home,step:0,x:item.x,y:item.y};
  lightFirefly(rogueRun.firefly);
  gardenRaidT=Math.max(gardenRaidT,8); // Whoever read the boon cards first still gets the chase, and time to breathe after it.
  return true;
}
// The lights lead from the plant one short hop, step or ladder at a time and then home; later waves lead further.
var trailMade={};
function fireflyTrail(f){
  var L=stageLayout(),S=window.MaxStageLayout,homeY=surfaceY(f.home),turn=rogueRun.seed+f.world*7+f.wave*3,walked=[],climbed=[],best=0;
  if(trailMade.layout===L&&trailMade.home===f.home&&trailMade.turn===turn&&trailMade.wave===f.wave)return trailMade.trail;
  function open(x,y){
    return x===roomX(x)&&Math.abs(x-f.home)<=280&&homeY-y<=280&&!playerWetAt(x,y)&&!S.solid(L,x,y,x,y)&&jumpRoom(x,y,16)&&
      !walked.some(function(q){return Math.abs(q.x-x)<=2&&Math.abs(q.y-y)<=2;});
  }
  (function climb(x,y,path,way){
    if(way>best&&jumpRoom(x,y,72)){best=way;climbed=path;} // The last light throws its gardener up, so nothing may hang over it.
    var floor=walkFloor(x,y,180).map(function(q){return {x:q.x,y:q.y,w:0};}),next=[];
    walked=walked.concat(floor);
    L.platforms.forEach(function(p){
      var px=Math.round(p.x+p.w/2);
      if(p.w>=12&&p.w<=120&&open(px,p.y)&&floor.some(function(q){return q.y-p.y>=8&&S.hopable(0,q,p)&&!S.solid(L,q.x,p.y,q.x,p.y);}))next.push({x:px,y:p.y});
    });
    (L.ladders||[]).forEach(function(q){
      if(q.bottom-q.top>=8&&open(q.x,q.top)&&floor.some(function(p){return Math.abs(p.x-q.x)<=4&&Math.abs(p.y-q.bottom)<=6;}))next.push({x:q.x,y:q.top});
    });
    if(!next.length)[-1,1].forEach(function(side){
      var end=floor.reduce(function(a,b){return (b.x-a.x)*side>0?b:a;},{x:x,y:y}),sx=end.x+side*12,sy=bodyFloorY(sx,end.y-19);
      if(Math.abs(end.x-x)<176&&Math.abs(sy-end.y)<=19&&open(sx,sy))next.push({x:sx,y:sy});
    });
    for(var i=0;i<next.length&&best<70*f.wave;i++){var q=next[(i+turn)%next.length];climb(q.x,q.y,path.concat(q),way+Math.abs(q.x-x)+Math.abs(q.y-y));}
  })(f.home,homeY,[],0);
  var trail=climbed.map(function(q,i){return {x:q.x,y:q.y-(i<climbed.length-1?14:36)};});
  if(!trail.length){
    // No ledge within a hop: run along the longer side of the plant's own floor and jump at its end.
    var sides=[-1,1].map(function(side){return jumpSpots(f.home,homeY,104+turn%17).filter(function(q){return (q.x-f.home)*side>=0;});});
    var run=sides[sides[0].length===sides[1].length?turn%2:sides[0].length>sides[1].length?0:1];
    if(run.length)trail=[run[Math.min(36,run.length>>1)],run[run.length-1]].map(function(q,i){return {x:q.x,y:q.y-(i?36:14)};});
  }
  trailMade={layout:L,home:f.home,turn:turn,wave:f.wave,trail:trail.concat({x:f.home,y:homeY-14})};
  return trailMade.trail;
}
// After the second wave three to five lights hang at once over the floors around the plant, for anyone to catch in any
// order. In the shared state each has two numbers of its own, which go when it is caught.
var SWARM=5;
function openLights(f){
  var open=[];
  for(var i=0;i<SWARM;i++)if(Number.isFinite(f['x'+i])&&Number.isFinite(f['y'+i]))open.push({x:f['x'+i],y:f['y'+i],i:i});
  return open;
}
// Every dry spot within 160 px of x,y with room for a jump, how far it is from there and how far home. The guide's map knows
// each floor that can be reached; the way back is the same map with every step turned round.
function roundTrips(x,y){
  growGuideMap();var here=addGuideFloor(x,y),spots=[];
  while(guideMap.done<guideMap.floors.length)growGuideMap();
  if(here<0)return spots;
  var back=guideMap.floors.map(function(q){return {path:q.path,ways:[]};}),holds=guideHolds(x,y);
  guideMap.floors.forEach(function(q,i){
    q.ways.forEach(function(w){back[w.to].ways.push({fx:w.x,x:w.fx,to:i,cost:w.cost});});
    if(i!==here&&holds(q))back[here].ways.push({fx:x,x:x,to:i,cost:0});
  });
  var from=guideRoutes(here,x),home=guideRoutes(here,x,back);
  guideMap.floors.forEach(function(floor,at){
    for(var i=guideSpot(floor,x-160);i<=guideSpot(floor,x+160);i+=4){
      var q={x:floor.path[i].x,y:floor.path[i].y,at:at,i:i};q.way=guideCost(from,at,q.x);q.home=guideCost(home,at,q.x);
      if(Math.abs(q.x-x)<=160&&q.way<=400&&q.home<Infinity&&!playerWetAt(q.x,q.y)&&jumpRoom(q.x,q.y,26))spots.push(q);
    }
  });
  return spots;
}
// One spot by the seed, then each as far as possible from home and the others. Height counts double.
function spreadSpots(spots,count,room,turn,home){
  for(var chosen=[home],i=0;i<count;i++){
    var gaps=spots.map(function(q){return Math.min.apply(null,chosen.map(function(p){return Math.hypot(q.x-p.x,(q.y-p.y)*2);}));}),fit=spots.filter(function(q,j){return gaps[j]>=room;});
    if(!fit.length)break;
    chosen.push(i?spots[gaps.indexOf(Math.max.apply(null,gaps))]:fit[turn%fit.length]);
  }
  return chosen;
}
function lightSwarm(f){
  growGuideMap();var y=surfaceY(f.home),L=stageLayout(),tour=0;addGuideFloor(f.home,y);var gift=addGuideFloor(f.x,f.y+38);
  // Any of them may be the last one, so the slowest gardener has to be able to walk home from each in time. Up is a jump there.
  var swarm=spreadSpots(roundTrips(f.home,y).filter(function(q){
    return q.home<=40*lightTime({x:q.x,y:q.y-36},{x:f.home,y:y-14})&&!window.MaxStageLayout.landing(L,q.x,q.y-50,q.x,q.y-5)&&
      !(L.ladders||[]).some(function(l){return Math.abs(l.x-q.x)<=12&&l.top<q.y&&l.bottom>q.y-38;});
  }),SWARM,44,rogueRun.seed+f.world*7,{x:f.home,y:y});
  if(swarm.length<4)return;
  // Time for the slowest gardener from where the gift hung, on foot and always to the nearest light, a third as much again
  // and six seconds to look around.
  for(var left=swarm.slice(1),at=gift,x=f.x;left.length;){
    var routes=guideRoutes(at,x),near=left.reduce(function(a,b){return guideCost(routes,b.at,b.x)<guideCost(routes,a.at,a.x)?b:a;});
    tour+=guideCost(routes,near.at,near.x);at=near.at;x=near.x;left.splice(left.indexOf(near),1);
  }
  if(tour>1600)return;
  swarm.slice(1).forEach(function(q,i){f['x'+i]=q.x;f['y'+i]=q.y-36;});
  f.swarm=1;f.count=swarm.length;f.limit=f.left=Math.round(tour/30+6);
}
// The seconds from one light to the next, or home from the last.
function lightTime(from,to){return 3+(Math.abs(to.x-from.x)+Math.abs(to.y-from.y))/30;}
// Lights the current step of the trail; false once the last light is home.
function lightFirefly(f){
  if(!f.step&&f.wave===2)lightSwarm(f);
  // After the last light comes nothing: it remembers where the flight home began instead.
  var open=openLights(f),caught={x:f.x,y:f.y},home={x:f.home,y:surfaceY(f.home)-14};
  var trail=f.swarm?open.concat(f.step<f.count?home:[]):fireflyTrail(f).slice(f.step),light=trail[0],next=trail[1]||(f.step?caught:light);
  if(!light)return false;
  if(!f.swarm)f.count=f.step+trail.length;
  if(!open.length)f.limit=f.left=lightTime(f,light)+(f.swarm?2:0); // The throw itself takes about two seconds.
  f.x=light.x;f.y=light.y;f.nx=next.x;f.ny=next.y;
  return true;
}
// The highest light throws whoever caught it up into the air, and the lights carry them home in one flight.
// Every player sees that for themselves; a guest who caught it hears back a moment later, wherever they are by then.
var lightSeen=null;
function liftByLights(f){
  var top=lightSeen;lightSeen=f&&{wave:f.wave,step:f.step};
  if(!top||!f||f.wave!==top.wave||f.step<=top.step||f.step!==f.count-1)return;
  if(P.st==='free'&&!P.wet&&!P.pounce&&(lightCarrier(f)===P||Math.hypot(P.x-f.nx,P.y-12-f.ny)<40)){bloomSpring({x:P.x,y:P.y},'#f5d25a','#fbf4cf');P.carried=true;}
}
// Carried gardeners sink slowly and pass through ledges until they land. Holding down lets go.
function lightsCarry(){
  var f=rogueRun.firefly;
  return !!P.carried&&!!f&&f.step===f.count-1&&P.st==='free'&&!P.wet&&!P.pounce&&!(heldDown||heldSpace||swipeDown);
}
// Above the plant a ledge lets them through only while another floor lies further down that is not far beneath the plant.
// Nobody sinks into a pit.
function lightsThrough(){
  if(!lightsCarry())return false;
  var soil=rogueRun.firefly.y+14,y=P.y+8;
  return P.y<soil-4&&(bodyFloorY(P.x,y)<=soil+20||!!window.MaxStageLayout.landing(stageLayout(),P.x,y,P.x,soil+20));
}
// On that flight sparks hang to both sides of the straight line home, about one for each second. They follow from where
// it began (nx, ny) and where it ends (x, y), so every player sees the same ones.
function lightSparks(f){
  var S=window.MaxStageLayout,L=stageLayout(),top=f.ny-52,sparks=[];
  if(f.count<2||f.step!==f.count-1)return sparks;
  for(var i=0,y=f.ny-30;i<6&&y<=f.y-16;i++,y+=40){
    var x=Math.round(f.nx+(f.x-f.nx)*(y-top)/(f.y-top)+((i+f.wave)%2?26:-26));
    if(x===roomX(x)&&y+12<=bodyFloorY(x,y)&&!S.solid(L,x,y+12,x,y+12))sparks.push({x:x,y:y,bit:1<<i});
  }
  return sparks;
}
function sparksCaught(f){for(var n=0,got=f.got|0;got;got&=got-1)n++;return n;}
function updateFirefly(dt){
  var f=rogueRun.firefly;
  liftByLights(f);
  if(!f||coopGuest()||runIsPaused())return;
  f.left-=dt;
  if(f.left<=0||f.world!==worldLevel()||gardenRaidActive||f.wave!==gardenWave||bossEvent&&bossEvent.status==='active'){
    rogueRun.firefly=null;return;
  }
  var here=runPlayers().filter(function(a){
    return a.p&&!seedDown(a.member)&&!(a.member&&a.member.id!==coop.me&&(a.p.world!==f.world||performance.now()-a.member.last>500));
  });
  function at(a,q){return Math.hypot(a.p.x-q.x,a.p.y-12-q.y)<12;}
  lightSparks(f).forEach(function(q){if(here.some(function(a){return at(a,q);}))f.got|=q.bit;});
  // Whoever caught the highest light brings it home; somebody waiting at the plant only does once they are gone.
  var carrier=f.count>1&&f.step===f.count-1&&here.find(function(a){return (a.member?a.member.slot:0)===f.by;});
  var by=null,open=openLights(f);
  (open.length?open:[f]).some(function(q){
    by=(carrier?[carrier]:here).find(function(a){return at(a,q);});
    if(by&&open.length){f.x=q.x;f.y=q.y;delete f['x'+q.i];delete f['y'+q.i];}
    return by;
  });
  if(!by)return;
  f.by=by.member?by.member.slot:0;f.step++;
  if(lightFirefly(f))return;
  rogueRun.firefly=null;rogueRun.fireflyWard=1;
  gardenPlots.forEach(function(p){
    if(p.dead||p.health<=0)return;
    p.health=clamp01(p.health+.18);p.moisture=clamp01(p.moisture+.25);p.pulse=1.5;
    if(Math.abs(p.x-f.home)<8)p.growth+=.08*sparksCaught(f);
  });
}
function blockWithFireflies(p){
  if(!rogueRun.fireflyWard||p.dead||p.health<=0||coopGuest())return false;
  rogueRun.fireflyWard=0;p.guard=.65;p.pulse=1.2;
  return true;
}
function awardRunItem(type,member){
  var traits=member?member.traits:ownTraits();traits[type]=Math.min(99,(traits[type]||0)+1);
  if(!member||member.id===coop.me){rogueRun.traits=traits;traitNotice(type,traits[type]);}
}
function runPlayers(){
  return coop?coopMembers().map(function(m){return {member:m,p:coopMemberAvatar(m)};}):[{member:null,p:P}];
}
function updateRunLoot(){
  timeGiftGuide();
  var guest=coopGuest(),choice=P.rewardJump===true&&nearestRunChoice(P.x,P.y-12,guest?18:14,true);
  if(guest){
    if(seedDown())return;
    for(var gi=runLoot.length-1;gi>=0;gi--){
      var own=runLoot[gi];
      if(own.owner&&own.owner!==coop.me)continue;
      if(own.choiceGroup&&own!==choice)continue;
      var claim={pickup:own.id};if(own.choiceGroup)claim.jump=true;
      if(!own.claiming&&Math.hypot(P.x-own.x,P.y-12-own.y)<18&&coopAction('pickup-item',claim)){
        if(own.choiceGroup)runLoot.forEach(function(q){if(q.choiceGroup===own.choiceGroup&&q.owner===own.owner)q.claiming=true;});
        else own.claiming=true;
      }
    }
    return;
  }
  armRunChoices(coop?coop.members[coop.me]:null);
  var pending=runLoot.slice();
  for(var i=pending.length-1;i>=0;i--){
    var item=pending[i],nearest=null,dist=14;
    if(item.choiceGroup&&item!==choice||runLoot.indexOf(item)<0)continue;
    runPlayers().forEach(function(a){
      if(seedDown(a.member))return;
      if(item.owner&&(!a.member||item.owner!==a.member.id))return;
      // Remote choices commit through a validated pickup action instead of an
      // old avatar left standing where an earned gift happens to appear.
      if(item.choiceGroup&&a.member&&a.member.id!==coop.me)return;
      var d=Math.hypot(a.p.x-item.x,a.p.y-12-item.y);
      if(d<dist){nearest=a;dist=d;}
    });
    if(nearest)claimRunItem(item,nearest.member);
  }
}
function initRunStage(){
  rogueRun.firefly=null;rogueRun.fireflyWard=0;rogueRun.fireflyClaims=0;
  if(relicRunMode()){bossEvent=null;runLoot=[];runEncounters=[];runHazards=[];runExpedition=null;stageWeather=null;seedPickups=[];return;}
  if(worldLevel()>1)runCheckpoint();
  if(masterMapMode()){bossEvent=null;runLoot=[];runEncounters=[];runHazards=[];runExpedition=null;stageWeather=null;seedPickups=[];hazardHits={};pickupNotice=null;rogueRun.overstay=null;rogueRun.bossDefeated=false;return;}
  runLoot=[];runEncounters=[];runHazards=[];hazardHits={};pickupNotice=null;
  var w=worldLevel(),origin=levelOriginX(w),side=w%2?1:-1;
  var players=runPlayers(),layout=typeof stageLayout==='function'?stageLayout():null;
  players.forEach(function(a,i){
    var route=layout&&layout.rewards&&layout.rewards[i%layout.rewards.length],x=route?route.x+(i>1?6:0):dryX(origin+side*(112+i*15));
    dropRunItem('feathers',x,route?route.y-12:surfaceY(x)-20,a.member&&a.member.id);
  });
  var seedRoute=layout&&layout.rewards&&layout.rewards[layout.rewards.length-1],seedId='route:'+w;
  seedPickups=seedPickups.filter(function(q){return !q.routeReward&&!q.placeCache;});
  if(seedRoute&&!seedCollected[seedId])seedPickups.push({id:seedId,routeReward:true,x:seedRoute.x,y:seedRoute.y-6,amount:Math.max(1,seedCount(2)),fall:false,ph:w});
  (layout&&layout.place?layout.place.caches:[]).forEach(function(c,i){var id='cache:'+w+':'+i;if(!seedCollected[id])seedPickups.push({id:id,placeCache:true,x:c.x,y:c.y-6,amount:Math.max(1,seedCount(c.secret?3:2)),fall:false,ph:w+i});});
  levelSpots(layout,'secret').forEach(function(s,i){var id='secret:'+w+':'+i;if(!seedCollected[id])seedPickups.push({id:id,placeCache:true,hidden:true,x:s.x,y:s.y-6,amount:Math.max(1,seedCount(3)),fall:false,ph:w*3+i});});
  digSpots().forEach(function(d){if(d.dug&&!seedCollected[d.id+':s'])seedPickups.push(digSeeds(d));});
  if(w>=3&&layout&&layout.bonuses&&layout.bonuses.length){
    var bonus=layout.bonuses[(w-1)%layout.bonuses.length];
    players.forEach(function(a,i){dropRunItem(w%2?'embers':'dew',bonus.x+(i-(players.length-1)/2)*4,bonus.y-12,a.member&&a.member.id);});
  }
  for(var i=0;i<2;i++){
    var type=w<4?['nest','rain','cache'][(w-1+i)%3]:['relay','loom','echo','nest','rain','cache'][(w-4+i)%6],route=layout&&layout.trials&&layout.trials[i],x=route?route.x:dryX(origin+side*(i?1:-1)*126);
    var goal=layout&&layout.rewards&&layout.rewards.slice().sort(function(a,b){return Math.abs(b.x-x)-Math.abs(a.x-x);})[0];
    runEncounters.push({id:w*2+i,x:x,y:route?route.y:surfaceY(x),type:type,cost:type==='cache'?3:type==='rain'?2:1,active:false,done:false,locked:false,progress:0,duration:type==='echo'?3:type==='loom'?4:type==='relay'?1:type==='nest'?10:14,goalX:goal?goal.x:x+48,goalY:goal?goal.y:surfaceY(x+48)});
  }
  stageWeather=makeStageWeather(w);
  rogueRun.bossDefeated=false;initExpedition();initBossEvent();
}
function encounterFloor(e){return Number.isFinite(e.y)?e.y:surfaceY(e.x);}
function encounterAt(x){return runEncounters.find(function(e){return !e.done&&!e.locked&&Math.abs(e.x-x)<14&&Math.abs(P.y-encounterFloor(e))<6;});}
function encounterGuardCount(e){return objectiveEncounter(e)?1+coopSize():3+Math.min(3,Math.floor(worldLevel()/5))+coopSize();}
function encounterPresent(e,a){
  if(seedDown(a.member)||a.member&&a.member.vital&&a.member.vital.hp<=0)return false;
  var p=a.p,floor=encounterFloor(e);
  if(Math.abs(p.x-e.x)<180&&Math.abs(p.y-floor)<64)return true;
  return e.type==='relay'&&p.x>Math.min(e.x,e.goalX)-60&&p.x<Math.max(e.x,e.goalX)+60&&p.y>Math.min(floor,e.goalY)-48&&p.y<=surfaceY(p.x)+6;
}
function warnEncounterGuard(e){
  if(!e.active||e.ingress||!e.guardsRemaining)return false;
  var i=e.guardIndex||0,side=i%2?1:-1,kind=waveEnemyKind(i+1),floor=encounterFloor(e),L=stageLayout(),best=null,score=-Infinity;
  if(e.type==='cache'&&enemyUnlocked(5)&&i===0)kind=5;
  if(e.type==='rain'&&enemyUnlocked(4)&&i===0)kind=4;
  if(kind===RAT_KIND)kind=1;
  var players=runPlayers().filter(function(a){return !seedDown(a.member);});
  for(var d=-88;d<=88;d+=8){
    var x=e.x+d,support=window.MaxStageLayout.at(L,x,floor,20),y=support?support.y:surfaceY(x);
    if(Math.abs(y-floor)>20||playerWetAt(x,y)||window.MaxStageLayout.inRock(L,x,y-12)||!combatLineClear(e.x,floor-12,x,y-12))continue;
    var distance=players.reduce(function(n,a){return Math.min(n,Math.hypot(x-a.p.x,y-a.p.y));},96);
    var value=Math.min(72,distance)+(d*side>0?30:0)-Math.abs(Math.abs(d)-60)*.2-Math.abs(y-floor)*.5;
    if(value>score){score=value;best={x:x,y:y-12};}
  }
  best=best||{x:e.x,y:floor-12};
  e.ingress=true;e.ingressX=best.x;e.ingressY=best.y;e.ingressSide=side;e.ingressKind=kind;e.ingressT=1.35;
  return true;
}
function spawnEncounterGuard(e){
  if(coopGuest()||!e.active||!e.ingress||e.ingressT>0||!e.guardsRemaining||floatKrek.length>=MAX_ACTIVE_ENEMIES)return false;
  if(floatKrek.filter(function(k){return k.eventId===e.id;}).length>=2+Math.floor(coopSize()/2))return false;
  var k=makeKrek(e.ingressSide,false,e.ingressKind);
  k.x=e.ingressX;k.y=e.ingressY;k.vx=k.vy=0;k.bite=.8;
  k.eventId=e.id;k.eventX=e.x;k.eventY=encounterFloor(e);k.trialGuard=true;
  floatKrek.push(k);e.guardIndex=(e.guardIndex||0)+1;e.guardsRemaining--;e.ingress=false;e.guardSpawn=.45;return true;
}
function interactEncounter(){
  if(!P.grounded||P.wet||runIsPaused())return false;
  if(interactBossEvent())return true;
  if(interactExpedition())return true;
  var e=encounterAt(P.x);if(!e)return false;
  if(e.active)return e.type==='loom';
  if(coopGuest())return coopAction('encounter');
  if(gardenSeeds<e.cost){puff(e.x,encounterFloor(e)-8,3,.3);return true;}
  gardenSeeds-=e.cost;e.active=true;
  e.age=0;e.away=0;e.carrier='';e.chargeA=e.chargeB=0;e.note=e.id%3;
  runEncounters.forEach(function(other){if(other!==e)other.locked=true;});
  e.guardsRemaining=encounterGuardCount(e);e.guardIndex=0;e.guardSpawn=0;warnEncounterGuard(e);
  return true;
}
function completeEncounter(e){
  if(!e.active||e.done||e.locked)return;
  e.active=false;e.done=true;e.ingress=false;e.guardsRemaining=0;var type=encounterReward(e);
  runHazards=runHazards.filter(function(h){return h.trialId!==e.id||h.tell<=0;});
  runPlayers().forEach(function(a,i){var x=e.x+(i-(coopSize()-1)/2)*8;dropRunItem(type,x,encounterFloor(e)-13,a.member&&a.member.id);});
  if(e.type==='rain'||e.type==='loom')gardenPlots.forEach(function(p){if(!p.dead){p.moisture=1;p.health=clamp01(p.health+.28);p.pulse=1.7;}});
  spawnLooseSeeds(e.x,encounterFloor(e)-16,e.cost,true);spawnLooseSeeds(e.x,encounterFloor(e)-16,1);grantRogueXP(runReward(4));
  if(objectiveEncounter(e)){floatKrek.forEach(function(k){if(k.eventId===e.id)staggerKrek(k,5);});}
}
function failEncounter(e,withdrawn){
  e.active=false;e.done=true;e.failed=true;e.withdrawn=!!withdrawn;e.carrier='';e.guardsRemaining=0;e.ingress=false;
  runHazards=runHazards.filter(function(h){return h.trialId!==e.id||h.tell<=0;});
  floatKrek.forEach(function(k){if(k.eventId===e.id){k.eventId=0;k.trialGuard=false;k.raid=false;staggerKrek(k,5);}});
  runEncounters.forEach(function(other){if(other!==e&&!other.done)other.locked=false;});
}
function updateEncounterGuard(k,dt){
  if(!k.trialGuard)return false;
  var e=runEncounters.find(function(q){return q.id===k.eventId;});
  if(!e||!e.active){k.trialGuard=false;return false;}
  var floor=encounterFloor(e),near=runPlayers().filter(function(a){return !seedDown(a.member)&&Math.abs(a.p.x-e.x)<140&&Math.abs(a.p.y-floor)<40;});
  near.sort(function(a,b){return Math.hypot(a.p.x-k.x,a.p.y-k.y)-Math.hypot(b.p.x-k.x,b.p.y-k.y);});
  var p=near.length?near[0].p:null;
  if(k.windup>0){k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);return true;}
  var ranged=k.kind===4||k.kind===9,side=k.x<(p?p.x:e.x)?-1:1;
  var x=Math.max(e.x-70,Math.min(e.x+70,(p?p.x:e.x)+side*(ranged?32:18))),y=Math.max(floor-26,Math.min(floor-10,(p?p.y:floor)-12));
  if(!combatLineClear(k.x,k.y,x,y)){x=e.x;y=floor-12;}
  moveEnemyTo(k,x,y,dt,k.kind===3?24:16);
  if(p&&k.bite<=0&&Math.hypot(k.x-p.x,k.y-(p.y-12))<64){
    beginEnemyWarning(k);k.tell=k.windup=1.15;k.bite=ranged?3.2:2.8;
    var h=enemyHazard(k,ranged?(k.kind===4?'spore':'root'):'gust',p.x,k.kind===5?14:10,1.15,0,k.x,k.y,p.y);
    if(h){k.rootHazard=h.id;h.trialId=e.id;}
  }
  return true;
}
function updateEncounters(dt){
  if(coopGuest())return;
  runEncounters.forEach(function(e){
    if(!e.active)return;
    e.age=(e.age||0)+dt;
    if(e.age>75){failEncounter(e,false);return;}
    var present=runPlayers().some(function(a){return encounterPresent(e,a);});
    e.away=present?0:(e.away||0)+dt;
    if(e.away>=4){failEncounter(e,true);return;}
    if(e.ingress){e.ingressT=Math.max(0,e.ingressT-dt);if(e.ingressT<=0)spawnEncounterGuard(e);}
    else {e.guardSpawn=Math.max(0,(e.guardSpawn||0)-dt);if(e.guardsRemaining>0&&e.guardSpawn<=0)warnEncounterGuard(e);}
    if(objectiveEncounter(e)){updateObjectiveEncounter(e,dt);return;}
    var defended=!e.guardsRemaining&&!floatKrek.some(function(k){return k.eventId===e.id;});
    if(runPlayers().some(function(a){var height=a.p.y-encounterFloor(e);return !seedDown(a.member)&&Math.abs(a.p.x-e.x)<78&&height>=-28&&height<6;}))e.progress=Math.min(e.duration,e.progress+dt*(defended?4:1));
    if(e.progress>=e.duration&&defended)completeEncounter(e);
  });
}
function objectiveEncounter(e){return e.type==='relay'||e.type==='loom'||e.type==='echo';}
function encounterReward(e){return {nest:'feathers',rain:'dew',cache:'embers',relay:'feathers',loom:'dew',echo:'embers'}[e.type];}
function carrierPlayer(id){return runPlayers().find(function(a){return (a.member?a.member.id:'solo')===id&&!seedDown(a.member);});}
var LOOM_READY=1.65;
// One test for the arrow and the actual Tend. The gap in the middle is the altar.
function loomBed(e,p){
  if(!p.grounded||p.wet||!(Math.abs(p.y-encounterFloor(e))<6))return 0;
  return Math.abs(p.x-(e.x-8))<6?-8:Math.abs(p.x-(e.x+8))<6?8:0;
}
function updateObjectiveEncounter(e,dt){
  e.hitCool=Math.max(0,(e.hitCool||0)-dt);
  if(e.type==='relay'){
    var carrier=carrierPlayer(e.carrier);if(e.carrier&&!carrier)e.carrier='';
    if(!e.carrier)runPlayers().some(function(a){if(!seedDown(a.member)&&Math.hypot(a.p.x-e.goalX,a.p.y-10-(e.goalY-10))<16){e.carrier=a.member?a.member.id:'solo';return true;}});
    carrier=carrierPlayer(e.carrier);if(carrier&&Math.hypot(carrier.p.x-e.x,carrier.p.y-encounterFloor(e))<18){e.progress=1;completeEncounter(e);}
  }else if(e.type==='loom'){
    ['chargeA','chargeB'].forEach(function(key,i){
      var tending=runPlayers().some(function(a){
        var held=a.member&&a.member.id!==coop.me?a.p.gardenTend:heldDown||heldSpace||swipeDown;
        return held&&!seedDown(a.member)&&loomBed(e,a.p)===(i?8:-8);
      });
      e[key]=Math.max(0,Math.min(2,(e[key]||0)+dt*(tending?1:-.12)));
    });
    e.progress=e.chargeA+e.chargeB;if(e.chargeA>=LOOM_READY&&e.chargeB>=LOOM_READY)completeEncounter(e);
  }
}
function encounterBlast(x,y,r,context){
  if(coopGuest()||relicRunMode())return;
  runEncounters.forEach(function(e){if(!e.active||e.type!=='echo'||e.hitCool>0)return;
    if(context&&(e.done||e.locked))return;
    var index=-1,dist=r+4;for(var i=0;i<3;i++){var point={x:e.x+(i-1)*23,y:encounterFloor(e)-8},d=Math.hypot(x-point.x,y-point.y);if(d<dist&&(!context||context.canContact(point))){dist=d;index=i;}}
    if(index<0)return;e.hitCool=.45;
    if(index===e.note){e.progress++;if(context)context.useful=true;e.note=(e.note+1+e.id%2)%3;chime([659,880],.07,.025);if(e.progress>=3)completeEncounter(e);}
    else{e.guardsRemaining=Math.min(2,(e.guardsRemaining||0)+1);var h=addRunHazard('root',e.x+(index-1)*23,8,1.2,.4,null,null,encounterFloor(e));if(h)h.trialId=e.id;}
  });
}
// Pure admission uses the same reachable points and progress gates as the blast helpers.
function mycelObjectivePoints(point,r){
  var points=[];if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||!Number.isFinite(r)||r<0)return points;
  var x=point.x,y=point.y;
  function reachable(p){return mycelContactPoint(point,p,r);}
  if(!relicRunMode()){
    floatKrek.forEach(function(k){
      if(!k.guardianStage||k.hp<=0||!k.nodes||k.exposed>0&&k.bossId!=='hollow-crown')return;
      if(k.bossId==='hollow-crown'&&(k.crownTransition>0||k.phase!==2&&k.phase!==4))return;
      var hits=k.nodes.filter(function(n){return n.hp>0&&n.kind!=='ferry'&&Math.hypot(n.x-x,n.y-y)<r+4&&reachable(n);});
      if(k.pattern==='orchard')hits.sort(function(a,b){return Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y);}).splice(1);
      hits.forEach(function(n){points.push({x:n.x,y:n.y});});
    });
    runEncounters.forEach(function(e){
      if(!e.active||e.done||e.locked||e.type!=='echo'||e.hitCool>0)return;
      var best=null,index=-1,dist=r+4;
      for(var i=0;i<3;i++){var p={x:e.x+(i-1)*23,y:encounterFloor(e)-8},d=Math.hypot(x-p.x,y-p.y);if(d<dist&&reachable(p)){best=p;index=i;dist=d;}}
      if(best&&index===e.note)points.push(best);
    });
  }
  if(runActive&&wonders.world===worldLevel()){
    var z=wonders.pz,px=wonders.pzx,p;
    if(z==='crack'&&!wonders.pzd&&Math.abs(x-px)<18&&Math.abs(y-wonders.pzy)<24){p={x:px,y:wonders.pzy-2};if(reachable(p))points.push(p);}
    if(z==='bells'&&!wonders.pzd)[-30,0,30].forEach(function(o,i){if(Math.abs(x-px-o)<14&&Math.abs(y-surfaceY(px+o))<24&&!(wonders.pzs&1<<i)){var p={x:px+o,y:surfaceY(px+o)-2};if(reachable(p))points.push(p);}});
    if(wonders.en==='beetle'&&!wonders.end&&!wonders.ens&&Math.abs(x-wonders.enx)<45&&Math.abs(y-wonders.eny)<45){p={x:wonders.enx,y:wonders.eny-3};if(reachable(p))points.push(p);}
    if(wonders.en==='statue'&&!wonders.end&&wonders.enq==='bomb'&&Math.abs(x-wonders.enx)<24&&Math.abs(y-wonders.eny)<45){p={x:wonders.enx,y:wonders.eny-3};if(reachable(p))points.push(p);}
  }
  if(runActive)digSpots().forEach(function(d){var p={x:d.x,y:d.y-4};if(!d.dug&&Math.abs(x-d.x)<=18&&Math.abs(y-p.y)<=22&&reachable(p))points.push(p);});
  var e=runExpedition,E=stageLayout().expedition;
  if(e&&E&&!e.done&&(E.mode==='bells'||E.mode==='salvage'))for(var i=0;i<E.nodes.length;i++){
    var n=E.nodes[i],p={x:n.x,y:n.y-10};if(e.mask&(1<<i)||Math.hypot(x-p.x,y-p.y)>22||!reachable(p))continue;
    if(E.mode!=='bells'||e.mask===(1<<i)-1)points.push(p);break;
  }
  return points;
}
function makeStageWeather(stage){
  var pool=['seedfall','bloom','drizzle','dewfall','forage'];
  if(stage>=4&&rogueRun.difficulty!=='easy')pool.push('drought');
  pool.sort(function(a,b){return secretHash(rogueRun.seed,stage*97+['seedfall','bloom','drizzle','dewfall','forage','drought'].indexOf(a))-secretHash(rogueRun.seed,stage*97+['seedfall','bloom','drizzle','dewfall','forage','drought'].indexOf(b));});
  return {type:pool[0],next:pool[1],at:18+Math.floor(secretHash(rogueRun.seed,stage*97+10)*10),life:0,started:false,round:0};
}
function updateStageWeather(dt){
  var w=stageWeather;if(!w||coopGuest())return;
  if(w.started&&w.life<=0&&w.round===0){w.type=w.next;w.round=1;w.started=false;w.at+=40+Math.floor(secretHash(rogueRun.seed,worldLevel()*97+11)*18);}
  if(!w.started&&rogueRun.worldElapsed>=w.at){
    w.started=true;w.life=14;
    if(w.type==='seedfall')runPlayers().forEach(function(a){spawnLooseSeeds(a.p.x,a.p.y-70,3);});
    if(w.type==='dewfall')runPlayers().forEach(function(a){dropRunItem('dew',a.p.x,a.p.y-12,a.member&&a.member.id);});
    if(w.type==='forage'){
      var layout=stageLayout(),spots=(layout.rewards||[]).concat(layout.bonuses||[]);
      spots.slice(0,3).forEach(function(s,i){var id='forage:'+worldLevel()+':'+i;if(!seedCollected[id]&&!seedPickups.some(function(q){return q.id===id;}))seedPickups.push({id:id,hidden:true,placeCache:true,x:s.x,y:s.y-6,amount:2,fall:false,ph:i});});
    }
    chime(w.type==='drought'?[196,185]:[523,659],.10,.022);
  }
  if(w.life<=0)return;w.life=Math.max(0,w.life-dt);
  gardenPlots.forEach(function(p){if(p.dead)return;
    if(w.type==='bloom'){p.health=clamp01(p.health+dt*.012);p.growth+=dt*.008;}
    if(w.type==='drizzle')p.moisture=clamp01(p.moisture+dt*.025);
    if(w.type==='drought'){p.moisture=Math.max(0,p.moisture-dt*.009);}
  });
}
// The enemies' clock. Every second in this garden counts in full, a second on the way here a fifth, and up to three tenths
// in the last gardens: with three waves a garden takes two to three minutes, and the way up should grow harder by the garden,
// not by how long the first ones took. The end is the hardest, because the build is all but complete by then.
function pressureClock(){
  var all=Math.max(0,runElapsed),here=worldLevel()<2&&!rogueRun.fell?all:Math.min(all,+rogueRun.worldElapsed||0);
  return here+(all-here)*(.2+worldLevel()*worldLevel()/4000);
}
// Once in a garden the fall of the last plant is not the end. Its seed goes back into the pocket, whatever came for it
// leaves and a wave starts over. The garden's clock does too: time to get down from the highest gallery and plant again.
var QUIET=12,CHANCE=20;
// The count ends at zero, and the seed of a Tend begun in time has one more second to reach the soil.
function lastChance(){return rogueRun.fell===worldLevel()?CHANCE+1-rogueRun.worldElapsed:0;}
function gardenFell(){
  rogueRun.fell=worldLevel();rogueRun.fellWave=gardenWave;rogueRun.worldElapsed=0;rogueRun.overstay=null;
  if(gardenRaidActive&&!(bossEvent&&bossEvent.status==='active')){gardenRaidActive=false;gardenWave--;}
  gardenRaidT=openingRaidT();krekSpawnT=CHANCE+1;gardenSeeds=Math.min(99,gardenSeeds+1);
  floatKrek=floatKrek.filter(function(k){
    if(k.overstay)runHazards=runHazards.filter(function(h){return h.guardianOwner!==k.ph;});
    else if(!k.boss&&!k.eventId&&!k.keeperWorld){k.raid=false;k.leaving=1;staggerKrek(k,QUIET);}
    return !k.overstay;
  });
}
function runTimeThreat(){return Math.pow(1+pressureClock()*difficultyProfile().pressure/180,1.7);}
function runDurabilityScale(k){var d=difficultyProfile(),clock=1+.65*(runTimeThreat()-1);return d.durability*(k&&k.guardianStage?Math.sqrt(clock):clock);}
function runDamageScale(){var d=difficultyProfile();if(highTideMode())return d.damage*(1+.08*rogueRun.survival.bosses);return d.damage*(1+(worldLevel()-1)*.14*.065)*(1+.45*(runTimeThreat()-1));}
function runPlayerPower(){return 1+.2*Math.max(0,(rogueRun.level|0)-1);}
function runRewardScale(){return Math.sqrt(1+.65*(runTimeThreat()-1));}
function runReward(base){return Math.max(1,Math.round(base*runRewardScale()));}
function runRaidLimit(){var d=difficultyProfile();return Math.min(MAX_ACTIVE_ENEMIES,Math.max(2,Math.round((5+Math.floor((worldLevel()-1)/5)+Math.max(0,coopSize()-1)+(gardenWave===FINAL_WAVE?1:0)+Math.floor(pressureClock()/60))*d.density)));}
function runRaidInterval(){
  var beat=(.85-(gardenWave-1)*.045)/(Math.max(.2,difficultyProfile().pressure)*(1+pressureClock()/180));
  var pairComplete=(rogueRun.raidTotal-rogueRun.raidRemaining)%2===0;
  return pairComplete?Math.max(.45,beat+Math.min(1.5,beat*1.6)):Math.max(.12,beat*.8);
}
// Waves with a character, each with one plain task. Which one comes follows from the seed, the garden and the number of the
// wave alone, so nothing new travels to friends. share: of an ordinary wave's number; size: how many belong together; gap:
// the beat between them.
var WAVES={
  swarm:{name:'SWARM',verb:'SCARE',noun:'BIRDS',kind:2,share:1.35,least:6,size:5,gap:.1},
  thieves:{name:'THIEVES',verb:'CATCH',noun:'THIEVES',kind:3,share:.5,least:6,size:4,gap:.75},
  roost:{name:'SLEEPERS',share:1,least:4},
  divers:{name:'DIVERS',verb:'DODGE',noun:'DIVERS',kind:2,share:1,least:4,size:3,gap:.7}
};
// Every garden has an ordinary wave, one of SWARM and THIEVES and one of SLEEPERS and DIVERS; the garden beside it has the
// other two. The first garden begins at the plant and ends with the sleepers.
function waveStyle(n){
  var w=worldLevel(),pair=Math.ceil(w/2)*977,roll=function(i){return secretHash(rogueRun.seed,i);},turn=function(i){return (w+Math.floor(roll(pair+i)*2))%2;};
  if(masterMapMode()||relicRunMode()||n<1||n>FINAL_WAVE)return '';
  var kinds=[turn(0)?'swarm':'thieves',(w<3?w<2:turn(1))?'roost':'divers'];
  if(w>1&&roll(w*613)<.5)kinds.reverse();
  kinds.splice(w<2?1:Math.floor(roll(w*613+1)*3),0,'');return WAVES[kinds[n-1]]?kinds[n-1]:'';
}
function waveSide(n,group){return (group+worldLevel()+n)%2?1:-1;}
function waveGroup(s,index){
  var total=rogueRun.raidTotal,groups=Math.max(2,Math.min(4,Math.round(total/s.size))),n=Math.floor(index*groups/total),first=Math.ceil(n*total/groups);
  return {n:n,i:index-first,last:index===Math.ceil((n+1)*total/groups)-1};
}
// The groups go round the gardeners on their feet, in the same order on every device: divers to them, the others to the
// plant nearest to them.
function waveHome(s,n){
  var up=runPlayers().filter(function(a){return !seedDown(a.member);}).sort(function(a,b){return a.member.slot-b.member.slot;}),a=(up[n%up.length]||{p:P}).p;
  return s===WAVES.divers?a:nearestGardenPlot(a.x)||a;
}
// Where that group comes in, for the arrow and the sparks.
function waveFrom(n,group){return waveHome(WAVES[waveStyle(n)],group).x+waveSide(n,group)*110;}
function waveKrek(s,group,side,elite){
  var home=waveHome(s,group.n),k=makeKrek(side,elite,s.kind);
  if(s===WAVES.swarm){var floor=surfaceY(home.x);safeEnemyPosition(k,home.x+side*(100+group.i*9),Math.max(floor-60,Math.min(floor,surfaceY(home.x+side*100))-30-group.i%3*7));k.swarm=.25;k.diveCool=99;if(home.id)k.target=home;}
  else if(s===WAVES.divers){k.x=home.x+side*110;k.y=home.y-60;k.diver=.4;k.diveCool=0;}
  else{k.x=roomX(home.x+side*110);k.y=surfaceY(k.x)-36;k.stolen=elite?3:1;k.stoleAt=k.x;k.escape=-side;k.hop=36;} // A jump high, on their way with the seeds.
  return k;
}
// SLEEPERS sit there from the start: four side by side to a nest, two nests and one more for each gardener, spread over the
// floors around the tallest plant. Whoever stands in the middle hits all four. The nearest nest wakes first, bird by bird.
var ROOST_SLEEP=12;
function sleeps(k){return k.roost>0&&!k.leaving;}
function seatSleepers(){
  var plant=gardenPlots.filter(function(p){return !p.dead;}).sort(function(a,b){return b.growth-a.growth;})[0],home={x:plant.x,y:surfaceY(plant.x)},seats=[];
  function seat(q,n){return guideMap.floors[q.at].path[q.i+n];}
  spreadSpots(roundTrips(home.x,home.y).filter(function(q){
    return q.way<=300&&q.home<=300&&[-12,-6,6].every(function(n){var p=seat(q,n);return p&&Math.abs(p.y-q.y)<4&&!playerWetAt(p.x,p.y);});
  }),2+coopSize(),56,rogueRun.seed+worldLevel()*7+gardenWave,home).slice(1).sort(function(a,b){return a.way-b.way;}).forEach(function(q){
    [0,-6,6,-12].forEach(function(n){seats.push(seat(q,n));});
  });
  seats=seats.slice(0,Math.max(0,Math.min(rogueRun.raidTotal,MAX_ACTIVE_ENEMIES-floatKrek.length)));
  seats.forEach(function(q,i){
    var k=makeKrek(1,!i&&gardenWave===FINAL_WAVE,i%3);
    k.raid=true;k.x=q.x;k.perch=q.y-5;k.y=k.perch-24;k.roost=ROOST_SLEEP+i*runRaidInterval();floatKrek.push(k);
  });
  if(seats.length){rogueRun.raidTotal=seats.length;rogueRun.raidRemaining=0;}
}
function runPatrolLimit(active){var d=difficultyProfile(),base=(active?2+Math.ceil(active/2):1+coopSize())+Math.floor(pressureClock()/45)+Math.max(0,coopSize()-1);return Math.min(MAX_ACTIVE_ENEMIES,Math.max(1,Math.round(base*d.density)));}
function runPatrolInterval(){var d=difficultyProfile();return Math.max(.18,7/(Math.max(.35,d.pressure)*Math.pow(1+pressureClock()/120,1.4)));}
function raidBudget(active){
  var base=5+gardenWave*2+Math.floor((worldLevel()-1)/3)+Math.min(3,Math.floor(active/3))+Math.floor(pressureClock()/45);
  return Math.min(36,Math.max(3,Math.ceil(base*(1+Math.max(0,coopSize()-1)*.42)*difficultyProfile().budget)));
}
function enemyKind(){
  return waveEnemyKind(Math.floor(Math.random()*24));
}
// A garden's own guardian fights three acts, like the Crown. Its health holds at each notch on the bar until a hit lands
// in an opening; that hit ends the act and closes the guard again.
function guardianActs(k){return k.guardianStage>0&&!k.tideBoss&&k.bossId!=='hollow-crown';}
function guardianNotch(k){return k.maxHp*(3-k.phase)/3;}
function guardianHeld(k){return guardianActs(k)&&k.exposed<=0&&k.hp<=guardianNotch(k)+k.maxHp*.021;}
function enemyHpAfter(k,damage){
  if(k.bossId==='hollow-crown')return hollowCrownDamage(k,damage);
  var notch=guardianNotch(k),hp=k.hp-damage;
  // An ordinary pest does not hang on by a thread, or Max would need a second bomb for each from the first minute.
  if(!k.boss&&hp<.2)return 0;
  if(!guardianActs(k)||hp>notch)return hp;
  if(k.exposed<=0)return Math.min(k.hp,notch+k.maxHp*.02);
  k.exposed=0;k.cool=Math.min(k.cool,.8);return notch;
}
// However strong they have grown, one hit takes at most a quarter of a plant, up to a third in the last gardens, or a third of
// a gardener: there is always time to answer. Not for those who linger: from about the fifth minute in a garden the shelter
// fades, after fifteen it is gone.
function plantPart(){return Math.max(1/4,worldLevel()/60);}
function cappedHit(damage,full,part){return relicRunMode()?damage:Math.min(damage,full*Math.max(part,(+rogueRun.worldElapsed||0)/900));}
function damagePest(k,amount,x,build,context){
  if(coopGuest()||!k||k.hp<=0)return false;
  var frontal=k.kind===5&&!(k.flee>0)&&(x-k.x)*k.face>=-1;
  var factor=frontal?.25:1;
  if(k.guardianStage&&k.exposed<=0){
    if(k.pattern==='shell'&&(x-k.x)*k.face>=0){factor*=.3;k.shellHits=(k.shellHits||0)+1;if(k.shellHits===2)openGuardian(k,3.4);}
    if(['wick','spindle','choir','engine'].includes(k.pattern)&&(k.nodes||[]).some(function(n){return n.hp>0;}))factor*=.45;
    if(k.pattern==='echo'&&k.windup>0){openGuardian(k,3.4);if(context)context.useful=true;gardenPlots.forEach(function(p){if(!p.dead&&Math.abs(p.x-k.x)<110)combatPlotRestore(p,.05,.1,context);});}
  }
  if(k.boss&&k.exposed>0)factor*=2;
  if(sleeps(k)){k.roost=0;amount=1e6;} // Asleep it falls to any hit.
  var damage=amount*factor*runPlayerPower()/runDurabilityScale(k);
  var beforeHp=k.hp;k.hp=enemyHpAfter(k,damage);if(frontal)k.guard=.35;else k.flash=1;if(context&&k.hp<beforeHp)context.useful=true;
  if(k.bossId==='moon-moth'&&k.healing&&k.windup>0){k.healing=false;if(k.guardianStage&&!k.tideBoss)openGuardian(k,3.4);else{k.windup=0;k.exposed=k.guardianStage?2.2:1.4;k.cool=k.exposed+.8;}}
  if(build&&build.emberStacks>=3){k.burn=1.6;k.burnRate=.35;mycelSetBurnCause(k,context);}
  if(!(build&&build.cairnExactStagger)&&!(context&&context.skipHitStagger)&&!k.boss&&!frontal&&(k.divePhase===1||isRat(k)&&k.windup>0||k.healing||!(k.hitStaggerCooldown>0))){staggerKrek(k,.42);k.hitStaggerCooldown=Math.min(3,pressureClock()/180);}
  if(k.hp<=0){var i=floatKrek.indexOf(k);if(i>=0)floatKrek.splice(i,1);burstKrek(k,context,build);return true;}
  return false;
}
function healPest(k,amount){if(k)k.hp=Math.min(k.maxHp,k.hp+amount/runDurabilityScale(k));}
function beginEnemyWarning(k){
  if(!k.combatId)k.combatId=++classPestId;
  cairnBeginAttack(k);
  k.warningSerial=(k.warningSerial||0)+1;k.warnedAttack=true;
}
function polgeEnemyWarning(k,landed){
  if(!k||k.hp<=0||!k.warnedAttack||k.healing||k.draining||k.stolen)return null;
  if(!landed){
    var rat=isRat(k)&&k.ratState==='attack',head=k.bossId==='tiara-head'&&k.attackT>0,charge=k.chargeT>0||k.dashLeft>0||k.boss&&k.attackT>0&&(k.bossId==='mossback'||k.pattern==='dash'||k.pattern==='charge'||head&&k.headMove!=='jump');
    if(!(k.divePhase===2||rat||charge||head||k.boss&&k.attackT>0&&k.pattern==='leap'))return null;
    if(rat&&(Math.abs(P.y-k.y-RAT_FOOT)>=14||(P.x-k.x)*(k.face||1)<-4))return null;
    if(charge&&(P.x-k.x)*(Math.sign(k.chargeV||k.dashV)||k.face||1)<-5)return null;
  }
  return {warned:true,key:'enemy:'+k.combatId+':'+k.warningSerial};
}
function polgeHazardWarning(h){return h&&h.total>0&&(h.warned||h.guardianStage===20&&Number.isFinite(h.guardianOwner))?{warned:true,key:'hazard:'+(h.crownGroup||h.id)}:null;}
function gardenerDodging(member,a){
  if(!member||!coop||member.id===coop.me)return a.dodgeT>0;
  var d=member.dodge,now=performance.now();
  return !!(d&&d.world===worldLevel()&&now<d.expires&&now-member.last<300&&(member.classId!=='polge'||fighterState(member.id).slip>0));
}
function enemyHazard(k,type,x,r,tell,power,sourceX,sourceY,targetY){
  var h=addRunHazard(type,x,r,tell,power,sourceX,sourceY,targetY);
  if(h){h.warned=tell>0;if(campaignDamageMode()&&tell>0&&power===0)h.gardenerPower=.6;cairnTagHazard(h,k,'hazard');}
  return h;
}
function addRunHazard(type,x,r,tell,power,sourceX,sourceY,targetY){
  if(runHazards.length>=32)return;
  var hazard={id:++hazardId,type:type,x:x,y:targetY==null?surfaceY(x):targetY,r:r,tell:tell,total:tell,life:.45,hit:false,power:power==null?1:power,sx:sourceX==null?x:sourceX,sy:sourceY==null?surfaceY(x)-40:sourceY};
  if(bossEvent&&bossEvent.status==='active')hazard.guardianStage=bossEvent.stage;
  runHazards.push(hazard);return hazard;
}
function hazardPosition(h,ahead){
  var p=clamp01(1-Math.max(0,h.tell-(ahead||0))/h.total);
  return {x:h.sx+(h.x-h.sx)*p,y:h.sy+(h.y-h.sy)*p-Math.sin(p*Math.PI)*22};
}
function sporeAt(x,y,range){
  var found=null,best=range;
  runHazards.forEach(function(h){if(h.type!=='spore'||h.tell<=0)return;var q=hazardPosition(h),d=Math.hypot(q.x-x,q.y-y);if(d<best){found=h;best=d;}});
  return found;
}
function sporeAim(h){
  var target=hazardPosition(h);
  for(var i=0;i<3;i++){
    var time=Math.max(.36,Math.min(1,.3+Math.hypot(target.x-(P.x+P.face*10),target.y-(P.y-12))/240));
    target=hazardPosition(h,time);
  }
  target.spore=h.id;return target;
}
function updateRunHazards(dt){
  for(var i=runHazards.length-1;i>=0;i--){
    // A guardian that falls to a parry takes its other strikes with it.
    if(i>=runHazards.length)continue;
    var h=runHazards[i];
    if(h.tell>0){h.tell=Math.max(0,h.tell-dt);if(!h.tell)rootAbsorb(h);continue;}
    if(h.crownOrbit){
      updateCrownOrbitHazard(h,dt);h.life-=dt;
      if(!singleSeedMode())runHazardGardenerContact(h);
      if(h.life<=0)runHazards.splice(i,1);
      continue;
    }
    if(!h.hit){
      h.hit=true;rootAbsorb(h);
      runHazardGardenerContact(h);
      if(highTideMode()&&h.tide&&!h.absorbed){var mother=highTidePlant(),tip=highTideTip();if(mother&&h.power>0&&Math.abs(tip.x-h.x)<h.r&&Math.abs(tip.y-h.y)<20){highTideDamagePlant(mother,.06*h.power,false,{source:h,kind:'hazard',pointX:tip.x,pointY:tip.y,accepted:true});}}
      if(!highTideMode()&&!h.absorbed&&!rootAbsorb(h))gardenPlots.forEach(function(p){if(h.power>0&&!p.dead&&Math.abs(p.x-h.x)<h.r&&Math.abs(surfaceY(p.x)-h.y)<20){
        if(blockWithFireflies(p))return;
        p.health=clamp01(p.health-cappedHit(.12*h.power*runDamageScale(),1,plantPart())*plantProtection(p,false));
        p.moisture=Math.max(0,p.moisture-.07);p.hit=1;
        if(p.health<=.01)plantFalls(p);
      }});
      puff(h.x,h.y-4,6,.5);
    }
    h.life-=dt;if(h.life<=0)runHazards.splice(i,1);
  }
}
function runHazardTouches(h,x,y){
  if(h.crownOrbit)return Math.abs(x-h.x)<h.r+3&&y>h.y-4&&y<h.y+24;
  return Math.abs(x-h.x)<h.r&&(h.height?y>h.y-h.height&&y<h.y+10:Math.abs(y-h.y)<20);
}
function spendCrownRingContact(h,member){
  if(!h.crownOrbit||!h.crownGroup)return true;
  if(coopGuest())return false;
  var owner=member?member.id:coop?coop.me:'local',ring=runHazards.filter(function(q){return q.crownGroup===h.crownGroup;});
  if(!ring.length)return false;
  for(var i=1;i<=4;i++)if(ring.some(function(q){return q['crownContact'+i]===owner;}))return false;
  var slot=1;while(slot<=4&&ring[0]['crownContact'+slot])slot++;
  if(slot>4)return false;
  // Each string is a single player ID; ordinary scalar hazard snapshots retain
  // the bounded four-player ledger through a join or authority handoff.
  ring.forEach(function(q){q['crownContact'+slot]=owner;});return true;
}
function runHazardGardenerContact(h){
  if(h.absorbed)return;
  runPlayers().forEach(function(a){
    if(seedDown(a.member)||!runHazardTouches(h,a.p.x,a.p.y))return;
    if(campaignDamageMode()&&(a.p.st==='float'||a.p.st==='climb'&&a.p.exitClimb||a.p===P&&climb&&climb.exit))return;
    if(h.crownOrbit&&(a.p.st==='float'||a.p.st==='climb'&&a.p.exitClimb||a.p===P&&climb&&climb.exit||!spendCrownRingContact(h,a.member)))return;
    var warning=polgeHazardWarning(h),contact=cairnContact(h,{kind:h.cairnContactKind||'hazard',pointX:a.p.x,pointY:a.p.y-12,accepted:true});
    var damagePower=campaignDamageMode()&&Number.isFinite(h.gardenerPower)?h.gardenerPower:h.power;
    if((singleSeedMode()||campaignDamageMode())&&damagePower>0)damageGardener(a.member,24*damagePower*runDamageScale(),warning,contact);
    else if(a.p.st!=='float'&&!(a.p.st==='climb'&&a.p.exitClimb)&&!(a.p===P&&climb&&climb.exit)){if(gardenerDodging(a.member,a.p))polgeAvoidedWarning(a.member,warning);else if(!curledMember(a.member,a.p))cairnStrike(a.member,contact);}
  });
}
function updateHazardContact(){
  if(seedDown())return;
  for(var i=0;i<runHazards.length;i++){
    var h=runHazards[i],key=h.crownGroup||h.id;if(h.tell>0||h.absorbed||hazardHits[key]||P.st==='float'||climb&&climb.exit)continue;
    if(h.headContactOwner&&h.headContactOwner!==(coop?coop.me:'solo'))continue;
    if(runHazardTouches(h,P.x,P.y)){
      hazardHits[key]=true;
      var member=coop&&coop.members[coop.me],fresh=spendCrownRingContact(h,member);
      if(P.dodgeT>0){if(fresh)polgeAvoidedWarning(member,polgeHazardWarning(h));continue;}
      P.struck=h.id;
      if(!h.headContactOwner)cairnStrike(member,cairnContact(h,{kind:h.cairnContactKind||'hazard',pointX:P.x,pointY:P.y-12,accepted:true}));
      if(P.brace>0||P.tun>0)continue;
      var resistance=ownClass().id==='runner'?rattusKnockbackFactor():1;if(ownClass().id==='runner')rattusCancelMotion(rattusMember(),'hazard');
      if(ownClass().id==='bulwark')cairnCancelMotion(undefined,'hazard');
      if(ownClass().id==='herbalist')mycelInterrupt('hazard');
      P.hurt=2;P.vx=(h.headContactOwner?h.headFace:P.x<h.x?-1:1)*68*ownClass().knockback*resistance;P.vy=-88*ownClass().knockback*resistance;P.grounded=false;P.coyote=0;P.pounce=0;task=null;holdWater=null;if(climb&&!climb.exit){P.climbRegrab=.35;P.climbIgnoreId=climb.p&&climb.p.id||null;P.platform=null;climb=null;climbGoal=null;}P.st='free';setAnim('rise');
    }
  }
  if(Object.keys(hazardHits).length>80){var active={};runHazards.forEach(function(h){var key=h.crownGroup||h.id;if(hazardHits[key])active[key]=true;});hazardHits=active;}
}
function updateRunDirector(dt){
  if(nightRelayMode())return;
  if(highTideMode()||lastSeedMode()||masterMapMode()){updateRunLoot();updateFirefly(dt);updateRunHazards(dt);return;}
  updateRunLoot();updateFirefly(dt);updateEncounters(dt);updateExpedition(dt);updateStageWeather(dt);updateOverstay(dt);updateRunHazards(dt);
}
function updateOverstay(dt){
  if(coopGuest()||relicRunMode()||!runActive||rogueRun.ended||runIsPaused()||worldLevel()===20||warp||climb&&climb.exit)return;
  var profiles={easy:[240,100],medium:[110,55],hard:[90,45],insane:[70,35]},limits=profiles[rogueRun.difficulty]||profiles.medium;
  var o=rogueRun.overstay;
  if(!o||o.stage!==worldLevel())o=rogueRun.overstay={stage:worldLevel(),count:0,at:(rogueRun.clearedWorld===worldLevel()?rogueRun.worldElapsed:0)+limits[0],pending:false,tell:0};
  if(rogueRun.firefly||gardenRaidActive)o.at+=dt;
  if(rogueRun.worldElapsed<o.at||bossEvent&&bossEvent.status==='active'||floatKrek.filter(function(k){return k.overstay&&k.hp>0;}).length>=3||floatKrek.length>=MAX_ACTIVE_ENEMIES)return;
  if(!o.pending){
    var ingress={active:true,guardsRemaining:1,guardIndex:o.count,type:'nest',x:P.x,y:P.y};warnEncounterGuard(ingress);
    o.x=ingress.ingressX;o.y=ingress.ingressY;o.bossStage=[5,10,15][(Math.floor(secretHash(rogueRun.seed,worldLevel()*811)*3)+o.count)%3];o.pending=true;o.tell=5;return;
  }
  o.tell=Math.max(0,o.tell-dt);if(o.tell>0)return;
  var k=makeStageBoss(o.bossStage,true);k.x=o.x;k.y=o.y;k.guardianStage=-1;k.overstay=true;k.raid=false;k.finalBoss=false;k.elite=true;
  k.hp=k.maxHp=(10+worldLevel()*2+o.count*6)*(1+Math.max(0,coopSize()-1)*.55);k.cool=2;
  floatKrek.push(k);o.count++;o.pending=false;
  o.at=rogueRun.worldElapsed+Math.max(20,limits[1]-o.count*7);
}
function drawOverstay(){
  var o=rogueRun.overstay;if(!o||o.stage!==worldLevel()||!o.pending)return;
  var x=Math.round(o.x-camX),y=Math.round(o.y-camY);ctx.fillStyle='#e0b54f';
  ctx.fillRect(x-16,y+12,33,2);ctx.fillRect(x-16,y-16,1,27);ctx.fillRect(x+16,y-16,1,27);
  drawGuideLabel('ROAMING GUARDIAN',Math.max(55,Math.min(IW-55,x)),Math.max(safeTopArt()+16,y-26),'#e0b54f');
}
function dewDodge(){
  if(ownTraits().dew<3||coopGuest())return;
  gardenPlots.forEach(function(p){if(!p.dead&&Math.hypot(P.x-p.x,P.y-surfaceY(p.x))<32){p.moisture=clamp01(p.moisture+.16);p.health=clamp01(p.health+.035);p.pulse=1;}});
  for(var i=0;i<8;i++)parts.push({x:P.x+(Math.random()-.5)*36,y:P.y-6,vx:0,vy:12,l:.4,m:.4,c:'130,202,214'});
}
function cairnRamMoveTo(k,x,y,dt,speed){
  var context={grounded:true,supportId:'ground',foot:11,bodyRadius:7};
  var before=Object.assign({},k,{grounded:true}),grounded=cairnPestGround(before,context);
  var grit=grounded?cairnPestSlow(before,context):1;
  var distance=moveEnemyTo(k,x,y,dt,speed);
  if(!grounded||!cairnPestGround(k,context))return distance;
  k.x=before.x+(k.x-before.x)*grit;k.y=before.y+(k.y-before.y)*grit;
  var accepted=cairnPestStep(k,before,{x:k.x,y:k.y,vx:k.vx,vy:k.vy,grounded:true},context);
  k.x=accepted.x;k.y=accepted.y;k.vx=accepted.vx;k.vy=accepted.vy;
  return distance;
}

// Replace ONLY kind11 charge movement with this sequence; its existing
// terminal bite/recovery and raw-dt charge countdown remain in the caller.
function cairnRamChargeStep(k,dt){
  var step=Math.min(dt,k.chargeT),context={grounded:true,supportId:'ground',foot:11,bodyRadius:7};
  var before=Object.assign({},k,{grounded:true}),grounded=cairnPestGround(before,context);
  var grit=grounded?cairnPestSlow(before,context):1;
  k.x+=k.chargeV*step*mechWetFactor(k)*mycelSlowFactor(k);k.y=surfaceY(k.x)-11;
  if(grounded&&cairnPestGround(k,context)){
    k.x=before.x+(k.x-before.x)*grit;k.y=surfaceY(k.x)-11;
    var accepted=cairnPestStep(k,before,{x:k.x,y:k.y,vx:k.vx,vy:k.vy,grounded:true},context);
    k.x=accepted.x;k.y=accepted.y;k.vx=accepted.vx;k.vy=accepted.vy;
  }
  k.chargeT=Math.max(0,k.chargeT-dt);
}

function moveEnemyTo(k,x,y,dt,speed){
  if(masterMapMode())x=window.MaxMasterMap.x(window.MaxMasterMapData,x,8);
  var dx=x-k.x,dy=y-k.y,d=Math.hypot(dx,dy);k.face=dx<0?-1:1;
  if(d<3){k.vx=k.vy=0;return d;}
  var sp=speed*(1+raidPressure()*.035)*Math.pow(.86,(coop?coopTeamPerks():rogueRun.perks).slow||0)*(k.glue>0?.2:1);
  k.vx+=(dx/d*sp-k.vx)*Math.min(1,dt*3);k.vy+=(dy/d*sp-k.vy)*Math.min(1,dt*3);var wet=mechWetFactor(k)*mycelSlowFactor(k);k.x+=k.vx*dt*wet;k.y+=k.vy*dt*wet;return d;
}
// Where a pest keeps its distance from a plant: on its own side, but only as far out as the rock leaves a clear line
// and a floor lies close enough below for a bomb planted there to reach it.
function standoff(k,x,dx,dy){
  var L=stageLayout(),side=k.x<x?-1:1,s=k.stand;
  if(!s||s.layout!==L||s.plant!==x||s.side!==side){
    var rock=window.MaxStageLayout.inRock,top=surfaceY(x)-12,d=0,at=function(d){return {x:x+side*d,y:top-(dy-12)*d/dx};};
    for(;d<dx;d+=2){
      var q=at(d+8),soil=bodyFloorY(q.x,q.y),ledge=window.MaxStageLayout.landing(L,q.x,q.y-1,q.x,soil);
      if(rock(L,q.x,q.y-3)||rock(L,q.x,q.y+3)||(ledge?ledge.y:soil)-q.y>28)break;
    }
    s=k.stand=at(Math.min(d,dx));s.layout=L;s.plant=x;s.side=side;
  }
  return s;
}
function cancelPestDive(k){
  if(k.divePhase===2){k.vx*=.2;k.vy=-12;} // Broken off in its fall it brakes, or it would sink into the floor.
  if(k.diveHazard){runHazards=runHazards.filter(function(h){return h.id!==k.diveHazard||h.tell<=0;});}
  k.diveHazard=0;k.divePhase=0;k.diveT=0;k.warnedAttack=false;k.diveCool=k.diver?k.diveCool:2.8; // DIVERS fall once each: one that is broken off before has it still ahead.
}
// One dive for each of the DIVERS: whoever lands on nobody crashes, whoever hits a gardener goes on to the plant. Whether a
// friend got away in time only their own device knows, so the bird lies there until it says so (struck), .4 s at most.
function diverLands(k){
  var under=runPlayers().filter(function(a){return !seedDown(a.member)&&!gardenerDodging(a.member,a.p)&&runHazardTouches({x:k.diveX,y:k.diveY,r:12},a.p.x,a.p.y);});
  if(!under.length)diverCrashes(k);
  else if(!under.some(function(a){return a.p===P;})){k.divePhase=3;k.diveT=.4;}
}
function diverCrashes(k){floatKrek.splice(floatKrek.indexOf(k),1);burstKrek(k);}
function updatePestDive(k,dt){
  if(k.kind!==2||worldLevel()<2&&runElapsed<75&&!k.scout)return false;
  k.diveCool=Math.max(0,(k.diveCool||0)-dt);
  if(k.divePhase===1){
    if(k.windup<=0){cancelPestDive(k);return false;}
    k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);
    if(!k.windup){
      k.divePhase=2;k.diveT=k.attackDuration=.36;k.attackT=.36;
      k.vx=(k.diveX-k.x)/.36;k.vy=(k.diveY-10-k.y)/.36;
    }
    return true;
  }
  if(k.divePhase===2){
    var step=Math.min(dt,k.diveT),wet=mechWetFactor(k)*mycelSlowFactor(k);k.x+=k.vx*step*wet;k.y+=k.vy*step*wet;k.diveT=Math.max(0,k.diveT-dt);k.attackT=k.diveT;
    if(!k.diveT){
      k.divePhase=0;k.diveCool=k.diver?99:3.8;k.vx*=.2;k.vy=-12;k.bite=.65;
      if(k.diver)diverLands(k);
    }
    return true;
  }
  if(k.divePhase===3){
    k.diveT-=dt;
    if(runPlayers().some(function(a){return a.p.struck===k.diveHazard;}))k.divePhase=0;
    else if(k.diveT<=0)diverCrashes(k);
    return true;
  }
  if(k.diveCool>0)return false;
  if(k.diver){ // High above and nearly over somebody before it falls, but below the words at the top of a low screen.
    var prey=runPlayers().filter(function(a){return !seedDown(a.member);}).map(function(a){return a.p;}).sort(function(a,b){return Math.abs(a.x-k.x)-Math.abs(b.x-k.x);})[0];
    if(prey&&Math.abs(prey.x-k.x)>34){k.target=null;k.vx=Math.sign(prey.x-k.x)*150;k.vy=(prey.y-60-k.y)*3;k.x+=k.vx*dt;k.y+=k.vy*dt;return true;}
  }
  var target=null,near=125;
  runPlayers().forEach(function(a){var d=Math.hypot(a.p.x-k.x,a.p.y-12-k.y);if(k.diver&&seedDown(a.member))return;
    if(a.p.st!=='float'&&!(a.p===P&&climb&&climb.exit)&&d<near&&d>30){target=a.p;near=d;}
  });
  if(!target)return false;
  var warning=enemyHazard(k,'gust',target.x,12,1.21,0,k.x,k.y,target.y);
  if(!warning)return false;
  beginEnemyWarning(k);
  cairnTagHazard(warning,k,'hazard');
  k.diveX=target.x;k.diveY=target.y;k.diveHazard=warning.id;k.divePhase=1;k.tell=k.windup=.85;k.target=null;k.attackTarget=null;k.vx=k.vy=0;
  return true;
}
function updateEnemyRole(k,dt){
  if(updateExpeditionGuard(k,dt))return true;
  if(updateEncounterGuard(k,dt))return true;
  if(isRat(k)){updateRat(k,dt);return true;}
  if(k.boss){if(k.finalBoss===false)updateStageBoss(k,dt);else updateHollowCrown(k,dt);return true;}
  if(k.crownGuard&&k.crownOwner&&updateCrownGuard(k,dt))return true;
  if(updatePestDive(k,dt))return true;
  if(k.kind===3){
    if(k.stolen){
      var hand=runPlayers().find(function(a){return !seedDown(a.member)&&Math.abs(a.p.x-k.x)<13&&Math.abs(a.p.y-12-k.y)<17;});
      if(hand){scarePest(k,hand.p.x);return true;} // Whoever touches a thief has its seed.
      k.face=k.escape||1;k.vx=k.face*36*(1+raidPressure()*.035);k.x+=k.vx*dt*mechWetFactor(k)*mycelSlowFactor(k);
      if(k.hop){var pool=waterAt(k.x);k.y+=((pool?Math.min(pool.level,surfaceY(k.x)):surfaceY(k.x))-k.hop-k.y)*Math.min(1,dt*6);}
      if(Math.abs(k.x-k.stoleAt)>260||masterMapMode()&&(k.x<0||k.x>window.MaxMasterMapData.width)){floatKrek.splice(floatKrek.indexOf(k),1);}return true;
    }
    var seed=null,sd=180;seedPickups.forEach(function(q){var d=Math.hypot(q.x-k.x,q.y-k.y);if(!q.sky&&d<sd){sd=d;seed=q;}});
    if(seed){
      if(moveEnemyTo(k,seed.x,seed.y-2,dt,24)<8){
        if(k.windup<=0){k.tell=.7;k.windup=.7;}
        else {k.windup-=dt;if(k.windup<=0){
          k.stolen=seed.amount||1;k.stoleAt=k.x;k.escape=k.x<P.x?-1:1;
          if(seed.id)seedCollected[seed.id]=1;seedPickups.splice(seedPickups.indexOf(seed),1);
        }}
      }else k.windup=0;
      return true;
    }
  }
  if(k.kind===6){
    var friend=null,fd=110;
    floatKrek.forEach(function(q){var d=Math.hypot(q.x-k.x,q.y-k.y);if(q!==k&&!q.boss&&q.kind!==6&&q.hp>0&&q.hp<q.maxHp&&(q.mended||0)<q.maxHp&&d<fd){friend=q;fd=d;}}); // A pest is mended once over at most.
    k.healing=false;
    if(friend){
      k.healX=friend.x;k.healY=friend.y;
      if(moveEnemyTo(k,friend.x-k.face*20,friend.y-10,dt,17)<34){
        if(k.windup<=0){k.windup=.9;k.tell=.9;}
        else {k.windup-=dt;if(k.windup<=0){var hurt=friend.hp;healPest(friend,.55);friend.mended=(friend.mended||0)+friend.hp-hurt;friend.flash=.3;k.bite=.9;}}
        if(k.bite>0)k.windup=0;
        k.healing=true;
      }
      return true;
    }
  }
  if(k.kind===4){
    var target=pickKrekTarget(k);if(!target)return false;
    k.target=target;
    var hover=standoff(k,target.x,34,24);
    if(moveEnemyTo(k,hover.x,hover.y,dt,14)<7){
      if(k.windup>0){k.windup=Math.max(0,k.windup-dt);if(k.windup===0){
        enemyHazard(k,'spore',target.x,15,1.15,.8,k.x,k.y);k.volley=(k.volley||0)+1;k.bite=2.25;
        if(worldLevel()>=8&&stageCombatProfile().volley&&k.volley%2===0){
          var player=runPlayers().slice().sort(function(a,b){return Math.abs(a.p.x-k.x)-Math.abs(b.p.x-k.x);})[0];
          if(player&&Math.abs(player.p.x-target.x)>24)enemyHazard(k,'spore',player.p.x,11,1.35,.65,k.x,k.y,player.p.y);
        }
      }}
      else if(k.bite<=0){beginEnemyWarning(k);k.tell=.95;k.windup=.95;}
    }else k.windup=0;
    return true;
  }

  if(k.kind===9){
    var rootTarget=pickKrekTarget(k),rootAnchor=rootTarget?rootTarget.x:P.x;
    if(k.windup>0){k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);return true;}
    if(k.bite<=0){
      beginEnemyWarning(k);k.tell=k.windup=.95;
      var root=enemyHazard(k,'root',rootAnchor,11,1.05,.48,k.x,k.y,rootTarget?surfaceY(rootTarget.x):P.y);k.rootHazard=root?root.id:0;
      k.bite=2.8;
      return true;
    }
    var post=standoff(k,rootAnchor,58,26);moveEnemyTo(k,post.x,post.y,dt,13);
    return true;
  }
  if(k.kind===10){
    var driest=null,dry=2;
    gardenPlots.forEach(function(p){if(!p.dead&&p.health>0&&p.moisture<dry){dry=p.moisture;driest=p;}});
    if(!driest)return false;
    var perch=standoff(k,driest.x,28,20),dd=moveEnemyTo(k,perch.x,perch.y,dt,16);
    k.draining=dd<34;
    if(k.draining){
      var drain=dt*runDamageScale()*plantProtection(driest,false);driest.moisture=Math.max(0,driest.moisture-drain*.055);
      if(driest.moisture<.08)driest.health=clamp01(driest.health-drain*.008);
      healPest(k,dt*.05);k.bite=.3;
    }
    return true;
  }
  if(k.kind===11){
    if(k.chargeT>0){
      cairnRamChargeStep(k,dt);
      if(!k.chargeT){k.vx=0;k.bite=2.4;}return true;
    }
    var ramTarget=pickKrekTarget(k);if(!ramTarget)return false;
    var ramDx=ramTarget.x-k.x,ramD=Math.abs(ramDx);
    if(k.windup>0){
      k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);
      if(!k.windup){k.chargeV=(ramDx<0?-1:1)*95;k.chargeT=.46;}
      return true;
    }
    if(ramD<105&&k.bite<=0){
      beginEnemyWarning(k);k.face=ramDx<0?-1:1;k.tell=k.windup=1.0;
      var ram=enemyHazard(k,'root',ramTarget.x,14,1.0,.72,k.x,k.y,surfaceY(ramTarget.x));k.rootHazard=ram?ram.id:0;
      return true;
    }
    cairnRamMoveTo(k,ramTarget.x+(ramDx<0?-45:45),surfaceY(ramTarget.x)-11,dt,10);
    return true;
  }
  return false;
}
function makeHollowCrown(){
  var k=makeKrek(1,true),p=gardenPlots.find(function(p){return !p.dead;}),x=p?p.x:P.x;
  safeEnemyPosition(k,x+80,surfaceY(x)-32);k.boss=true;k.finalBoss=true;k.bossId='hollow-crown';k.queen=true;k.raid=true;k.kind=7;
  k.hp=k.maxHp=95+Math.max(0,coopSize()-1)*55+Math.floor(raidPressure()*3);
  initHollowCrown(k);
  return k;
}
function makeStageBoss(stage,roaming){
  var w=stage||worldLevel(),spec=gardenBossSpec(w),id=spec.id;
  if(roaming&&w===10){spec={id:'bellkeeper',name:'BELLKEEPER',pattern:'milestone',remix:1};id=spec.id;}
  if(w===RUN_STAGES){var crown=makeHollowCrown();crown.guardianStage=w;crown.bossName=spec.name;return crown;}
  var k=makeKrek(w%2?1:-1,true),p=gardenPlots.find(function(p){return !p.dead;}),x=p?p.x:P.x,offset=guardianBodyOffset(id);
  safeEnemyPosition(k,x+(w%2?1:-1)*90,surfaceY(x)-offset);
  k.boss=true;k.finalBoss=false;k.bossId=id;k.queen=false;k.raid=true;k.kind=7;
  k.guardianStage=w;k.bossName=spec.name;k.pattern=spec.pattern;k.remix=spec.remix;
  k.hp=k.maxHp=(8+w*2.3)*(1+Math.max(0,coopSize()-1)*.55);
  k.phase=1;k.attack=0;k.cool=2;k.exposed=0;k.windup=0;k.vx=k.vy=0;k.target=null;k.attackT=0;k.attackDuration=.35;
  if(id==='tiara-head'){k.headMove='idle';k.headMotionT=0;k.headLandT=0;k.bodyHalfW=16;k.bodyTop=18;k.bodyBottom=19;}
  resetGuardianNodes(k);
  return k;
}
function guardianAimX(k,x){return Number.isFinite(k.courtLeft)&&Number.isFinite(k.courtRight)?Math.max(k.courtLeft+8,Math.min(k.courtRight-8,x)):x;}
// It goes for a gardener on its court's ground; only an empty court turns it on the plant.
function guardianTarget(k){
  if(!Number.isFinite(k.courtX))return pickKrekTarget(k);
  var near=guardianActs(k)?guardianPlayers(k).filter(function(a){return !seedDown(a.member)&&a.p.x>=k.courtLeft&&a.p.x<=k.courtRight&&Math.abs(a.p.y-surfaceY(a.p.x))<40;}):[];
  if(near.length)return near.map(function(a){return a.p;}).sort(function(a,b){return Math.abs(a.x-k.x)-Math.abs(b.x-k.x);})[0];
  var local=gardenPlots.filter(function(p){return guardianCourtPlant(p,k);});
  local.sort(function(a,b){return Math.abs(a.x-k.x)-Math.abs(b.x-k.x);});
  return local[0]||null;
}
function guardianPlayers(k){
  var players=runPlayers();if(!Number.isFinite(k.courtX))return players;
  var local=players.filter(function(a){return Math.abs(a.p.x-k.courtX)<192;});return local.length?local:players;
}
function guardianRecovery(k){
  k.exposed=({easy:3.2,medium:2.75,hard:2.5,insane:2.35}[rogueRun.difficulty]||2.75);
  k.vx=k.vy=0;k.cool=k.exposed+.7*(k.life>60?.55:1);
}
function guardianSettles(k,dt){
  if(!(k.settleT>0))return false;
  k.vx=k.vy=0;k.settleT=Math.max(0,k.settleT-dt);
  if(!k.settleT)guardianRecovery(k);
  return true;
}
function openGuardian(k,seconds){
  k.windup=0;k.attackT=0;k.warnedAttack=false;k.settleT=0;k.vx=k.vy=0;k.exposed=Math.max(k.exposed||0,seconds);k.cool=k.exposed+.8;
  runHazards=runHazards.filter(function(h){return h.guardianOwner!==k.ph;});
}
function guardianCoreHit(k,context){
  openGuardian(k,3.4);
  damagePest(k,k.maxHp*.08*runDurabilityScale(k)/(2*runPlayerPower()),k.x,undefined,context);
  if(k.hp>0)openGuardian(k,3.4);
  chime([523,784,1047],.07,.025);
}
function resetGuardianNodes(k){
  var count={wick:3,spindle:2,orchard:3,ferry:2,choir:3,engine:3}[k.pattern]||0;
  if(!count)return;
  var p=guardianTarget(k),anchor=Number.isFinite(k.courtX)?k.courtX:p?p.x:k.x,ripe=((k.attack||0)+(k.guardianStage||0))%3;
  k.nodes=[];
  for(var i=0;i<count;i++){
    var x=guardianAimX(k,dryX(anchor+(count===2?(i?46:-46):(i-1)*42)));
    k.nodes.push({x:x,y:surfaceY(x)-8,hp:1,kind:k.pattern,index:i,ripe:i===ripe,quiet:0,carrier:''});
  }
}
function updateGuardianNodes(k,dt){
  if(k.pattern==='echo'){
    k.echoClock=(k.echoClock||0)-dt;
    if(k.echoClock<=0&&!(k.windup>0)){var players=guardianPlayers(k),a=players[(k.attack||0)%players.length].p;k.echoX=a.x;k.echoY=a.y;k.echoClock=.7;}
  }
  (k.nodes||[]).forEach(function(n,i){
    if(n.kind==='engine'){var angle=(k.life||0)*(.65+k.phase*.15)+i*Math.PI*2/3;n.x=guardianAimX(k,k.x+Math.cos(angle)*32);n.y=surfaceY(n.x)-9-Math.max(0,Math.sin(angle))*22;}
    if(n.kind==='choir'&&n.hp<=0&&k.exposed<=0){n.quiet=Math.max(0,n.quiet-dt);if(!n.quiet)n.hp=1;}
    if(n.kind!=='ferry'||n.hp<=0)return;
    var a=carrierPlayer(n.carrier);if(n.carrier&&!a)n.carrier='';
    if(!n.carrier)runPlayers().some(function(p){if(!seedDown(p.member)&&Math.hypot(p.p.x-n.x,p.p.y-10-n.y)<15){n.carrier=p.member?p.member.id:'solo';return true;}});
    a=carrierPlayer(n.carrier);
    if(a&&Math.hypot(a.p.x-k.x,a.p.y-10-k.y)<22){n.hp=0;n.carrier='';guardianCoreHit(k);}
  });
}
function guardianBlast(x,y,r,context){
  if(coopGuest()||relicRunMode())return;
  floatKrek.slice().forEach(function(k){if(!k.guardianStage||k.hp<=0||!k.nodes||k.exposed>0&&k.bossId!=='hollow-crown')return;
    var hits=k.nodes.filter(function(n){return n.hp>0&&n.kind!=='ferry'&&Math.hypot(n.x-x,n.y-y)<r+4&&(!context||context.canContact(n));});
    if(k.pattern==='orchard')hits.sort(function(a,b){return Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y);}).splice(1);
    if(k.bossId==='hollow-crown'){var before=hits.map(function(n){return n.hp;});hollowCrownNodeHit(k,hits);if(context&&hits.some(function(n,i){return n.hp<before[i];}))context.useful=true;return;}
    hits.forEach(function(n){n.hp=0;n.quiet=7;if(context)context.useful=true;puff(n.x,n.y,6,.5);
      if(n.kind==='orchard'){if(n.ripe){k.nodes.forEach(function(q){q.hp=0;});guardianCoreHit(k,context);}else{summonBossGuard(k,0,n.index);guardianHazard(k,'root',n.x,9,1.3,.5);}}
    });
    if(hits.length&&k.pattern!=='orchard'&&k.nodes.every(function(n){return n.hp<=0;}))guardianCoreHit(k,context);
  });
}
// The threads run behind the bodies. A target itself must show even when
// the plant or the guardian stands on it. The strike warnings come last.
function drawSpindleSilk(){
  floatKrek.forEach(function(k){
    if(k.pattern!=='spindle'||k.exposed>0)return;
    (k.nodes||[]).forEach(function(n){
      if(n.hp<=0)return;
      var dx=k.x-n.x,dy=k.y-n.y,steps=Math.min(Math.max(IW,IH),Math.ceil(Math.hypot(dx,dy)/3));
      for(var j=0;j<steps;j++)rect(Math.round(n.x-camX+dx*j/steps),Math.round(n.y-camY+dy*j/steps),1,1,'#c3b89b');
    });
  });
}
function drawGuardianNodes(t){
  floatKrek.forEach(function(k){
    if(!k.guardianStage||k.bossId==='hollow-crown')return;
    (k.nodes||[]).forEach(function(n){
      if(n.hp<=0&&!(n.kind==='choir'&&n.quiet>0))return;
      var carrier=n.carrier&&carrierPlayer(n.carrier);
      var x=Math.round((carrier?carrier.p.x:n.x)-camX),y=Math.round((carrier?carrier.p.y-27:n.y)-camY);
      if(x<-10||x>IW+10||y<-12||y>IH+12)return;
      var beat=t*5+(n.index||0)*2;
      // Only dew still accepts contact while the guardian is open.
      var resting=k.exposed>0&&n.kind!=='ferry';
      if(resting){ctx.save();ctx.globalAlpha*=.4;}
      if(n.kind==='wick'){
        if(!resting)drawGlow(x,y-3,10,'245,161,60',.52+.12*Math.sin(beat*2));
        drawSmallArt('wick',x,y,Math.sin(beat)>0);
      }else if(n.kind==='spindle')drawSmallArt('spindle',x,y);
      else if(n.kind==='orchard'){
        if(n.ripe&&!resting)drawGlow(x,y,12,'114,213,216',.7+.15*Math.sin(beat));
        drawSmallArt(n.ripe?'ripe':'fruit',x,y);
      }else if(n.kind==='choir'){
        drawSmallArt(n.hp>0?'voice':'hushed',x,y);
        if(n.hp<=0){
          rect(x-5,y+6,11,2,'#10171c');
          rect(x-4,y+6,Math.ceil(n.quiet/7*9),1,'#77bbb9');
        }else if(!resting){
          var up=Math.floor(beat%6);
          rect(x+4,y-5-up,2,1,'#f8ecb4');rect(x+5,y-7-up,1,2,'#f8ecb4');
        }
      }else if(n.kind==='engine')drawSmallArt('gearSeed',x,y);
      else if(n.kind==='ferry'){
        drawGlow(x,y,10,'114,213,216',.65);
        drawSmallArt('dew',x,y);
      }
      if(resting)ctx.restore();
    });
  });
}
function summonBossGuard(k,kind,index){
  if(floatKrek.length>=MAX_ACTIVE_ENEMIES)return;
  var side=index%2?1:-1,add=makeKrek(side,false,kind);add.raid=!k.overstay;add.guardianAdd=k.guardianStage||0; // Those of a roaming guardian are no birds of the wave.
  safeEnemyPosition(add,k.x+side*76,k.y-10);floatKrek.push(add);
}
function guardianHazard(k,type,x,r,tell,power,y){
  x=guardianAimX(k,x);
  var floor=y==null?surfaceY(x):y;
  if(Number.isFinite(k.courtX)&&runHazards.some(function(h){return h.guardianOwner===k.ph&&h.type===type&&Math.abs(h.x-x)<1&&Math.abs(h.y-floor)<1&&Math.abs(h.tell-tell)<.5;}))return;
  var h=enemyHazard(k,type,x,r,tell,power,k.x,k.y,y);
  if(h){
    h.guardianStage=k.guardianStage;h.guardianOwner=k.ph;
    if(k.windup>0||k.attackT>0||k.settleT>0){
      var remaining=k.windup>0?k.windup+(k.attackDuration||.35):Math.max(0,k.attackT||0);
      k.settleT=Math.max(k.settleT||0,tell+h.life-remaining+.08);
    }
  }
}
function updateBossCombat(k,dt,mode){
  var crown=mode==='crown',patterned=mode==='guardian';
  var phase=k.hp<=k.maxHp/3?3:k.hp<=k.maxHp*2/3?2:1;
  if(phase>k.phase){
    k.phase=phase;
    if(patterned){if(k.guardianStage>=4)summonBossGuard(k,k.pattern==='spores'?4:1,phase);}
    else for(var i=0;i<(crown?phase+1:3);i++)summonBossGuard(k,crown?(phase===3?5:2):k.bossId==='mossback'?1:k.bossId==='bellkeeper'?4:5,i);
  }
  k.life=(k.life||0)+dt;k.flee=0;k.exposed=Math.max(0,k.exposed-dt);
  var rage=k.life>60?.6:1,moth=k.bossId==='moon-moth';
  if(patterned){updateGuardianNodes(k,dt);if(k.hp<=0)return null;}
  if(k.guardianStage&&(crown||moth)&&k.exposed>0)k.y+=(surfaceY(k.x)-13-k.y)*Math.min(1,dt*12);
  if(k.attackT>0&&(!crown||k.guardianStage)){
    var step=Math.min(dt,k.attackT);k.attackT=Math.max(0,k.attackT-dt);
    if(crown)k.vx=k.vy=0;
    else if(k.pattern==='leap'){
      var f=1-k.attackT/k.attackDuration;
      if(!Number.isFinite(k.attackMove))k.attackMove=Math.max(0,k.attackDuration-k.attackT-step);
      k.attackMove=Math.min(k.attackDuration,k.attackMove+step*mechWetFactor(k)*mycelSlowFactor(k));
      k.x=k.fromX+(k.landX-k.fromX)*k.attackMove/k.attackDuration;k.y=surfaceY(k.x)-13-Math.sin(f*Math.PI)*48;
    }else if(k.pattern==='dash'||k.pattern==='charge'||k.bossId==='mossback'){
      k.x=guardianAimX(k,k.x+k.chargeV*step*mechWetFactor(k)*mycelSlowFactor(k));k.y=surfaceY(k.x)-(k.bossId==='mossback'?8:13);k.vx=k.chargeV;
    }
    if(k.guardianStage&&moth)k.y+=(surfaceY(k.x)-13-k.y)*Math.min(1,step*12);
    if(!k.attackT){
      k.vx=k.vy=0;
      if(patterned||k.guardianStage){if(!(k.settleT>0))guardianRecovery(k);}
      else{k.exposed=k.bossId==='mossback'?1.2:1;k.cool=(2.2-(k.phase-1)*.35)*rage;}
    }
    return null;
  }
  if(k.windup>0){
    k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);
    if(!k.windup){
      if(crown&&!k.guardianStage){k.exposed=1.2;k.cool=(2.6-(k.phase-1)*.4)*rage;}
      else{
        if(patterned)k.fromX=k.x;
        else if(!crown){
          if(k.healing){healPest(floatKrek.find(function(q){return q.ph===k.healTarget&&q!==k&&!q.boss;}),1.4);k.healing=false;}
          k.attackDuration=k.bossId==='mossback'?.42:.35;
        }
        k.attackT=k.attackDuration;k.attackMove=0;
      }
    }
    return null;
  }
  if((patterned||k.guardianStage)&&guardianSettles(k,dt))return null;
  k.cool-=dt;
  var target=guardianTarget(k),anchor=guardianAimX(k,target?target.x:Number.isFinite(k.courtX)?k.courtX:P.x);
  var spread=patterned?30:crown?42:52,offset=patterned?13:crown?26:k.bossId==='mossback'?8:moth?40:13,speed=patterned?18+k.remix*2:crown?12:moth?24:15;
  if(k.exposed<=0)moveEnemyTo(k,guardianAimX(k,anchor+(k.attack%2?-spread:spread)),surfaceY(anchor)-offset,dt,speed);
  else k.vx=k.vy=0;
  return k.cool>0||k.exposed>0?null:anchor;
}
function updateGardenGuardian(k,dt){
  var anchor=updateBossCombat(k,dt,'guardian');if(anchor===null)return;
  var players=guardianPlayers(k),a=players[k.attack%players.length].p;
  if(k.nodes&&k.nodes.every(function(n){return n.hp<=0;}))resetGuardianNodes(k);
  // Every attack leaves the glass shell to crack anew.
  beginEnemyWarning(k);k.attack++;k.tell=k.windup=(rogueRun.difficulty==='easy'?1.45:1.15);k.attackDuration=.42;k.settleT=0;k.shellHits=0;
  var aim=guardianAimX(k,k.attack%2?anchor:Math.max(anchor-96,Math.min(anchor+96,a.x))),dir=aim<k.x?-1:1;
  k.face=dir;k.landX=aim;k.chargeV=dir*(k.pattern==='dash'?145:112);
  var power=.5+Math.min(.35,k.guardianStage*.015),extra=k.phase>1?1:0;
  if(k.pattern==='roots'){
    guardianHazard(k,'root',aim,12,k.tell,power);
    if(k.phase===3)guardianHazard(k,'root',aim+dir*34,9,k.tell+.3,power);
  }else if(k.pattern==='leap'){
    k.attackDuration=.55;guardianHazard(k,'root',aim,18,k.tell+k.attackDuration,power);
    if(k.remix)for(var side=-1;side<=1;side+=2)guardianHazard(k,'spore',aim+side*38,10,k.tell+.8,power*.7);
  }else if(k.pattern==='charge'||k.pattern==='dash'){
    for(var i=0;i<3+extra+k.remix;i++)guardianHazard(k,'root',k.x+dir*(18+i*19),8,k.tell+i*.07,power*.7);
    if(k.remix>=2)guardianHazard(k,'spore',anchor-dir*32,12,k.tell+.6,power);
  }else if(k.pattern==='spores'){
    for(var i=-1-extra;i<=1+extra;i++)guardianHazard(k,'spore',aim+i*30,9,k.tell+Math.abs(i)*.12,power*.7);
    if(k.remix&&k.attack%3===0)summonBossGuard(k,4,k.attack);
  }else if(k.pattern==='web'){
    for(var side=-1;side<=1;side+=2)guardianHazard(k,'root',aim+side*34,12,k.tell,power);
    if(k.phase>1||k.remix)guardianHazard(k,'root',aim,12,k.tell+.7,power*.8);
  }else if(k.pattern==='pincer'){
    for(var side=-1;side<=1;side+=2)guardianHazard(k,'root',aim+side*23,11,k.tell,power);
    if(k.phase===3)guardianHazard(k,'spore',aim,9,k.tell+.75,power);
  }else if(k.pattern==='furnace'){
    for(var i=0;i<3+k.remix;i++)guardianHazard(k,'spore',aim+(i-1)*27,10,k.tell+i*.18,power*.75);
    if(k.phase>1)guardianHazard(k,'root',k.x,17,k.tell+.35,power);
  }else if(k.pattern==='shell'){
    for(var i=0;i<3+k.phase;i++)guardianHazard(k,'root',k.x+dir*(18+i*17),7,k.tell+i*.22,power*.65);
  }else if(k.pattern==='wick'){
    (k.nodes||[]).forEach(function(n,i){if(n.hp>0)guardianHazard(k,'spore',a.x+(i-1)*24,9,k.tell+i*.28,power*.65);});
  }else if(k.pattern==='spindle'){
    (k.nodes||[]).forEach(function(n){if(n.hp>0){guardianHazard(k,'root',(n.x+k.x)/2,10,k.tell,power*.6);guardianHazard(k,'root',n.x,8,k.tell+.65,power*.6);}});
  }else if(k.pattern==='orchard'){
    guardianHazard(k,'root',aim,15,k.tell,power);guardianHazard(k,'spore',aim-dir*36,9,k.tell+.55,power*.65);
  }else if(k.pattern==='echo'){
    k.tell=k.windup=2.45;
    guardianHazard(k,'root',Number.isFinite(k.echoX)?k.echoX:a.x,13,k.tell,power,Number.isFinite(k.echoY)?k.echoY:a.y);
    guardianHazard(k,'spore',a.x,10,k.tell+.5,power*.7,a.y);
  }else if(k.pattern==='ferry'){
    for(var i=1;i<=3;i++)guardianHazard(k,'root',k.x+dir*i*23,9,k.tell+i*.18,power*.65);
  }else if(k.pattern==='choir'){
    (k.nodes||[]).forEach(function(n,i){if(n.hp>0)guardianHazard(k,'spore',aim+(i-1)*30,8,k.tell+i*.36,power*.65);});
  }else if(k.pattern==='engine'){
    (k.nodes||[]).forEach(function(n,i){if(n.hp>0)guardianHazard(k,'root',n.x,9,k.tell+i*.25,power*.7);});
  }
}
function updateStageBoss(k,dt){
  if(k.bossId==='tiara-head'){updateTiaraBoss(k,dt);return;}
  if(k.pattern&&k.pattern!=='milestone'){updateGardenGuardian(k,dt);return;}
  var anchor=updateBossCombat(k,dt,'milestone');if(anchor===null)return;
  beginEnemyWarning(k);k.attack++;k.tell=k.windup=k.guardianStage&&rogueRun.difficulty==='easy'?1.4:k.bossId==='mossback'?1:.95;k.attackDuration=k.bossId==='mossback'?.42:.35;k.settleT=0;
  if(k.attack%4===0)summonBossGuard(k,k.bossId==='mossback'?1:k.bossId==='bellkeeper'?4:5,k.attack);
  if(k.bossId==='mossback'){
    var dir=anchor<k.x?-1:1;k.face=dir;k.chargeV=dir*118;
    for(var i=0;i<3;i++)guardianHazard(k,'root',k.x+dir*(22+i*23),10,k.tell,.75);
  }else if(k.bossId==='bellkeeper'){
    guardianHazard(k,'spore',anchor,13,k.tell,.85);
    if(k.attack%2)for(var side=-1;side<=1;side+=2)guardianHazard(k,'spore',anchor+side*34,10,k.tell+.2,.7);
    else guardianPlayers(k).forEach(function(a){guardianHazard(k,'root',a.p.x,10,k.tell,.65,a.p.y);});
  }else{
    var wounded=floatKrek.filter(function(q){return q!==k&&!q.boss&&q.hp<q.maxHp&&(!Number.isFinite(k.courtX)||Math.abs(q.x-k.courtX)<192);}).sort(function(a,b){return (b.maxHp-b.hp)-(a.maxHp-a.hp);})[0];
    if(wounded&&k.attack%2===0){k.healing=true;k.healTarget=wounded.ph;k.healX=wounded.x;k.healY=wounded.y;}
    else{
      guardianHazard(k,'spore',anchor,12,k.tell,.85);
      guardianPlayers(k).forEach(function(a){guardianHazard(k,'gust',a.p.x,12,k.tell+.15,0,a.p.y);});
    }
  }
}
function tiaraAimX(k,x){
  var aim=guardianAimX(k,dryX(x));
  return Number.isFinite(k.courtLeft)&&Number.isFinite(k.courtRight)?Math.max(k.courtLeft+20,Math.min(k.courtRight-20,aim)):aim;
}
function tiaraHeadContact(k,fromX,fromY){
  if(coopGuest())return;
  var dx=k.x-fromX,dy=k.y-fromY,length=dx*dx+dy*dy;
  guardianPlayers(k).forEach(function(a){
    if(k.hp<=0)return;
    if(seedDown(a.member)||a.p.st==='float'||a.p.st==='burrow'||a.p.st==='climb'&&a.p.exitClimb||a.p===P&&climb&&climb.exit)return;
    var id=a.member?a.member.id:'solo';
    if([1,2,3,4].some(function(i){return k['headContact'+i]===id;}))return;
    var px=a.p.x,py=a.p.y-12,f=length?Math.max(0,Math.min(1,((px-fromX)*dx+(py-fromY)*dy)/length)):0;
    var x=fromX+dx*f,y=fromY+dy*f;
    if(Math.hypot(px-x,py-y)>20||!combatLineClear(x,y,px,py))return;
    for(var i=1;i<=4;i++)if(!k['headContact'+i]){k['headContact'+i]=id;break;}
    var warning=polgeEnemyWarning(k,true),contact=cairnContact(k,{kind:'strike',pointX:px,pointY:py,accepted:true});
    if(gardenerDodging(a.member,a.p)){polgeAvoidedWarning(a.member,warning);return;}
    if(gardenerHealthMode())damageGardener(a.member,(k.headMove==='headbutt'?25:20)*runDamageScale(),warning,contact);
    else if(!curledMember(a.member,a.p))cairnStrike(a.member,contact);
    // This short owner-scoped receipt only supplies the existing local recoil.
    // The host has already spent contact, health and any Cairn counter above.
    if(k.hp>0&&!seedDown(a.member)&&!curledMember(a.member,a.p)){
      var h=addRunHazard('head-impact',a.p.x,20,0,0,k.x,k.y,a.p.y);
      if(h){h.hit=true;h.life=.15;h.headContactOwner=id;h.headFace=k.face||1;h.guardianOwner=k.ph;h.guardianStage=k.guardianStage;}
    }
  });
}
function updateTiaraBoss(k,dt){
  if(coopGuest()||k.hp<=0)return;
  k.phase=k.hp<=k.maxHp/3?3:k.hp<=k.maxHp*2/3?2:1;
  k.life=(k.life||0)+dt;k.flee=0;k.exposed=Math.max(0,k.exposed-dt);k.headLandT=Math.max(0,(k.headLandT||0)-dt);
  if(k.windup>0){
    k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);
    if(!k.windup){k.attackT=k.attackDuration;k.headMotionT=0;k.headFromX=k.x;k.headJumpHeight=48+(k.phase-1)*8;}
    return;
  }
  if(k.attackT>0){
    var oldX=k.x,oldY=k.y,step=Math.min(dt,k.attackT),duration=k.attackDuration;
    k.attackT=Math.max(0,k.attackT-dt);if(k.attackT<1e-9)k.attackT=0;
    k.headMotionT=Math.min(duration,(k.headMotionT||0)+step*mechWetFactor(k)*mycelSlowFactor(k));
    var f=k.headMotionT/duration,arc=1-k.attackT/duration;
    var nextX=tiaraAimX(k,k.headFromX+(k.headAimX-k.headFromX)*f),nextY=surfaceY(nextX)-19;
    if(k.headMove==='jump')nextY-=Math.sin(arc*Math.PI)*(k.headJumpHeight||48);
    if(combatLineClear(oldX,oldY,nextX,nextY)){k.x=nextX;k.y=nextY;}
    k.vx=step?(k.x-oldX)/step:0;k.vy=step?(k.y-oldY)/step:0;
    tiaraHeadContact(k,oldX,oldY);
    if(k.hp<=0)return;
    if(!k.attackT){
      k.y=surfaceY(k.x)-19;k.vx=k.vy=0;k.headLandT=.4;
      // Impact originates at the actual landing, including movement slows.
      // Its short ground warning clears before the normal bomb opening starts.
      if(k.headMove==='jump'){
        k.settleT=.001;
        guardianHazard(k,'root',k.x,18,.3,.8);
        if(k.phase>1)for(var side=-1;side<=1;side+=2)guardianHazard(k,'root',k.x+side*30,9,.5,.55);
      }
      if(!(k.settleT>0))guardianRecovery(k);
    }
    return;
  }
  if(guardianSettles(k,dt))return;
  k.cool-=dt;
  if(k.exposed>0){k.vx=k.vy=0;k.y=surfaceY(k.x)-19;return;}
  var players=guardianPlayers(k).filter(function(a){return !seedDown(a.member);});if(!players.length)return;
  var a=players[(k.attack||0)%players.length].p,anchor=guardianTarget(k),court=anchor?anchor.x:Number.isFinite(k.courtX)?k.courtX:a.x;
  if(k.cool>0){moveEnemyTo(k,tiaraAimX(k,court+(k.attack%2?-52:52)),surfaceY(k.x)-19,dt,17);k.y=surfaceY(k.x)-19;return;}
  beginEnemyWarning(k);k.attack++;k.headMove=['jump','roll','headbutt'][(k.attack-1)%3];
  k.face=a.x<k.x?-1:1;k.headAimX=tiaraAimX(k,k.x+Math.max(-112,Math.min(112,a.x-k.x+(k.headMove==='roll'?k.face*28:0))));
  if(k.headMove==='headbutt')k.headAimX=tiaraAimX(k,k.x+k.face*Math.min(48,Math.max(28,Math.abs(a.x-k.x))));
  k.tell=k.windup=rogueRun.difficulty==='easy'?1.5:k.headMove==='roll'?1.25:1.15;
  k.attackDuration=(k.headMove==='jump'?.8:k.headMove==='roll'?.9:.36)*(k.phase===3?.9:1);
  k.headMotionT=0;k.headFromX=k.x;k.settleT=0;k.vx=k.vy=0;
  for(var i=1;i<=4;i++)k['headContact'+i]='';
}
// An ember flickers; a feather and a drop hang still.
function drawRunItem(type,x,y){var name=SMALL_ART[type]?type:'embers';drawSmallArt(name,x,y-2,name==='embers'&&(performance.now()/160|0)%2);}
function lightCarrier(f){
  if(!coop)return P;
  var m=coopMembers().find(function(q){return q.slot===f.by;});
  return m&&(m.id===coop.me?P:m.draw||m.avatar);
}
function drawFireflies(t){
  var f=rogueRun.firefly,gold='#f5d25a',cream='#fbf4cf';
  if(f){
    // The light after this one waits dimly, so the next hop can be planned.
    var nx=Math.round(f.nx-camX),ny=Math.round(f.ny-camY),open=openLights(f),top=guideTop(hudBoonRows().length),x,y;
    if(!open.length&&f.step<f.count-1){drawGlow(nx,ny,6,'245,210,90',.35);rect(nx-1,ny-1,2,2,'#a08a48');}
    (open.length?open:[f]).forEach(function(q,i){
      x=Math.round(q.x-camX);y=Math.round(q.y-camY+Math.sin(t*5+i)*1.5);var wing=Math.sin(t*18+i)>0?1:0;
      drawGlow(x,y,14,'245,210,90',.6);
      rect(x-2,y-2,5,5,'#4c3c22');rect(x-1,y-2,3,5,gold);rect(x-2,y-1,5,3,gold);
      rect(x-1,y-1,3,3,cream);rect(x-4,y-2-wing,3,1+wing,'#bbebd7');rect(x+2,y-2-wing,3,1+wing,'#bbebd7');
      // Of several, those beyond the screen or behind the label glint at the edge, below the label.
      var ex=Math.max(3,Math.min(IW-4,x)),ey=Math.max(top+17,Math.min(IH-8,y));
      if(open.length&&(ex!==x||ey!==y&&(y<0||y>top-3))){drawGlow(ex,ey,7,'245,210,90',.5);rect(ex-1,ey-1,3,3,gold);rect(ex,ey,1,1,cream);}
    });
    lightSparks(f).forEach(function(q){
      if(f.got&q.bit)return;
      var sx=Math.round(q.x-camX),sy=Math.round(q.y-camY+Math.sin(t*4+q.x)*1.5);
      drawGlow(sx,sy,9,'245,210,90',.5);rect(sx-2,sy-2,5,5,'#4c3c22');rect(sx-1,sy-1,3,3,gold);rect(sx,sy,1,1,cream);
    });
    // What has been caught circles the light to catch, or whoever caught the last one of several, or brings it home.
    var who=(open.length?f.step:f.count>1&&f.step===f.count-1)&&lightCarrier(f),n=f.step+sparksCaught(f);
    if(who){x=Math.round(who.x-camX);y=Math.round(who.y-camY)-12;}
    for(var i=0;i<n;i++){
      var a=t*4+i*2*Math.PI/n;
      rect(x+Math.round((who?14:8)*Math.cos(a))-1,y+Math.round((who?10:6)*Math.sin(a))-1,2,2,cream);
    }
  }
  if(rogueRun.fireflyWard)gardenPlots.forEach(function(p){
    if(p.dead||p.health<=0)return;
    var x=p.x-camX,y=surfaceY(p.x)-camY-9;
    for(var i=0;i<3;i++){
      var a=t*2.5+i*2.094;
      rect(x+Math.cos(a)*12,y+Math.sin(a)*6,2,2,gold);
      rect(x+Math.cos(a-.32)*12,y+Math.sin(a-.32)*6,1,1,cream);
    }
  });
}
function drawRunExploration(t){
  drawOverstay();
  drawBossEvent(t);
  drawSpindleSilk();
  drawExpedition(t);
  var nearestTrial=null,trialDistance=Infinity;
  runEncounters.forEach(function(e){
    if(e.active||e.done||e.locked||Math.abs(P.x-e.x)>=48||Math.abs(P.y-encounterFloor(e))>=24)return;
    var distance=Math.abs(P.x-e.x)+Math.abs(P.y-encounterFloor(e));
    if(distance<trialDistance){nearestTrial=e;trialDistance=distance;}
  });
  runEncounters.forEach(function(e){
    var x=Math.round(e.x-camX),y=Math.round(encounterFloor(e)-camY);if(x<-20||x>IW+20)return;
    if(!drawDistrictProp('altar',!e.locked&&(e.active||e.done),x,y)){
      ctx.fillStyle=e.locked?'#202827':'#252f30';ctx.fillRect(x-9,y-5,18,5);ctx.fillRect(x-6,y-15,12,10);
      ctx.fillStyle=e.locked?'#344039':e.done?'#465346':'#657668';ctx.fillRect(x-7,y-16,14,2);ctx.fillRect(x-6,y-13,2,7);ctx.fillRect(x+4,y-13,2,7);
    }
    if(!e.done&&!e.locked)drawRunItem(encounterReward(e),x,y-9);
    if(e.active){
      ctx.fillStyle='#d1c67f';ctx.fillRect(x-9,y-20,Math.round(18*e.progress/e.duration),1);
      ctx.globalAlpha=.18;ctx.fillRect(x-78,y-1,156,1);ctx.globalAlpha=1;
      ctx.fillStyle='#d1c67f';ctx.fillRect(x-78,y-5,1,4);ctx.fillRect(x+77,y-5,1,4);
      if(Math.abs(P.x-e.x)<85&&Math.abs(P.y-encounterFloor(e))<48){
        var guards=(e.guardsRemaining||0)+floatKrek.filter(function(k){return k.eventId===e.id;}).length;
        ctx.fillStyle=e.away?'#d99d6b':'#d1c67f';
        if(e.away)ctx.fillRect(x-9,y-26,Math.round(18*(1-e.away/4)),2);
        else for(var guard=0;guard<guards;guard++)ctx.fillRect(x-(guards-1)*2+guard*4,y-26,2,2);
      }
    }else if(e===nearestTrial){
      ctx.fillStyle=gardenSeeds>=e.cost?'#e0d291':'#797b6d';
      for(var c=0;c<e.cost;c++)ctx.fillRect(x-e.cost*2+c*4,y-22,2,2);
      var guardCount=encounterGuardCount(e);ctx.fillStyle='#879793';
      for(var g=0;g<guardCount;g++)ctx.fillRect(x-(guardCount-1)*2+g*4,y-31,2,2);
      ctx.fillRect(x,y-29,1,3);ctx.fillRect(x-2,y-27,1,1);ctx.fillRect(x+2,y-27,1,1);ctx.fillRect(x-1,y-26,3,1);
      // The altar already displays its reward and seed cost. Only the word tells it from the shrine.
      if(chanceSeconds()==null&&!rogueRun.firefly)expeditionText('TRIAL',x,y-39);
    }
  });
  runEncounters.forEach(function(e){if(!e.active||!e.ingress)return;
    var x=Math.round(e.ingressX-camX),y=Math.round(e.ingressY-camY);if(x<-15||x>IW+15||y<-20||y>IH+20)return;
    ctx.fillStyle='#d5ad63';ctx.globalAlpha=.7+.3*Math.sin(t*9)*Math.sin(t*9);
    ctx.fillRect(x-8,y-9,4,1);ctx.fillRect(x+5,y-9,4,1);ctx.fillRect(x-8,y-9,1,18);ctx.fillRect(x+8,y-9,1,18);
    ctx.fillRect(x-8,y+12,17,1);ctx.fillRect(x-8,y+15,Math.round(17*(1-e.ingressT/1.35)),2);
    var side=e.x>=e.ingressX?1:-1;ctx.fillRect(x+side*13,y,3,1);ctx.fillRect(x+side*15,y-1,1,3);
    ctx.globalAlpha=1;
  });
  if(stageWeather&&stageWeather.life>0){
    var dry=stageWeather.type==='drought';ctx.fillStyle=dry?'#b79b68':'#a4bd82';ctx.globalAlpha=.45;
    for(var i=0;i<9;i++){var x=Math.round((i*47+t*9)%IW),y=Math.round((i*31+t*(dry?-4:8)+IH*20)%IH);ctx.fillRect(x,y,1,dry?1:2);}
    ctx.globalAlpha=1;
  }
}
function drawTrialTargets(t){
  runEncounters.forEach(function(e){
    if(!e.active||e.done||e.locked||!objectiveEncounter(e))return;
    var x=Math.round(e.x-camX),y=Math.round(encounterFloor(e)-camY);
    if(e.type==='relay'){
      var a=e.carrier&&carrierPlayer(e.carrier);
      drawRunItem('dew',Math.round((a?a.p.x:e.goalX)-camX),Math.round((a?a.p.y-27:e.goalY-13)-camY));
    }
    if(e.type==='loom')for(var i=0;i<2;i++){
      var bed=x+(i?8:-8),charge=(i?e.chargeB:e.chargeA)||0;
      drawSmallArt('bed',bed,y-3);
      // Both meters stay visible while two gardeners stand on the beds.
      rect(bed-4,y-33,9,3,'#10171c');
      rect(bed-3,y-32,7,1,'#415049');
      rect(bed-3,y-32,Math.round(7*charge/2),1,charge>=LOOM_READY?'#ebffde':'#77bbb9');
    }
    if(e.type==='echo')for(var j=0;j<3;j++){
      var nx=x+(j-1)*23,active=j===e.note;
      if(active)drawGlow(nx,y-8,11,'114,213,216',.65+.15*Math.sin(t*5));
      drawSmallArt(active?'liveEgg':'egg',nx,y-8);
    }
  });
}
// A gift that hangs high sheds a little of itself down to the ground, so that whoever passes below looks up.
function giftFall(q,t){
  var fall=[],high=surfaceY(q.x)-q.y,feather=q.type==='feathers';
  if(high<60||q.choiceGroup||q.owner&&coop&&q.owner!==coop.me)return fall;
  for(var i=0;i*30<high;i++){
    var sway=t*1.8+i*2.4;
    fall.push({x:Math.round(q.x+(feather?Math.sin(sway)*7:i*2%5-2)),y:Math.floor(q.y+(t*(feather?13:30)+i*30)%high),side:Math.cos(sway)>0?1:-1});
  }
  return fall;
}
var LOOT_GLOW={feathers:'220,220,202',embers:'240,150,70',dew:'120,200,220'};
function drawGiftFall(q,t){
  giftFall(q,t).forEach(function(d){
    var x=d.x-camX,y=d.y-camY,s=d.side;if(x<-6||x>IW+6||y<-6||y>IH+6)return;
    drawGlow(x,y,6,LOOT_GLOW[q.type],.3);
    if(q.type==='feathers'){rect(x-2,y,5,1,'#dcdcca');rect(s>0?x+1:x-2,y-1,2,1,'#fbf4cf');rect(s>0?x-3:x+3,y+1,1,1,'#829f9c');}
    else if(q.type==='dew'){rect(x,y-2,1,1,'#8ccbd3');rect(x-1,y-1,3,3,'#8ccbd3');rect(x,y,1,1,'#e6efdc');}
    else{rect(x-1,y-1,3,2,'#dfa462');rect(x,y-2,1,1,'#dfa462');rect(x,y-1,1,1,'#f1d587');}
  });
}
function visibleRunItem(q,index){
  if(q.owner&&coop&&q.owner!==coop.me)return false;
  if(!q.choiceGroup)return true;
  if(q.claiming)return false;
  // Identical sites share one glow and silhouette, including the bobbing frame.
  for(var i=index+1;i<runLoot.length;i++){
    var other=runLoot[i];
    if(other.choiceGroup&&!other.claiming&&other.owner===q.owner&&other.x===q.x&&other.y===q.y)return false;
  }
  return true;
}
function drawRunLoot(t){
  runLoot.forEach(function(q,i){
    if(!visibleRunItem(q,i))return;
    var x=Math.round(q.x-camX),y=Math.round(q.y-camY+Math.sin(t*2.5+q.ph));if(x<-12||x>IW+12)return;
    drawGiftFall(q,t);
    drawGlow(x,y-2,13,LOOT_GLOW[q.type],.45+.1*Math.sin(t*2.5+q.ph));drawRunItem(q.type,x,y);
  });
}
function drawRunHazards(t){
  runHazards.forEach(function(h){
    if(h.headContactOwner)return;
    if(/^crown-/.test(h.type)||floatKrek.some(function(k){return k.bossId==='hollow-crown'&&k.ph===h.guardianOwner;}))return;
    var x=Math.round(h.x-camX),y=Math.round(h.y-camY);if(x<-h.r||x>IW+h.r)return;
    if(drawRatHazard(h,x,y))return;
    drawStrike(h,t);
  });
}
function drawRoleEnemy(k,x,y,t){
  var native=window.MaxNativeArt&&window.MaxNativeArt.drawEnemy(ctx,k,x,y,t);
  if(k.crownGuard&&native)return true;
  if(k.bossId==='hollow-crown'){drawCrownBody(k,x,y,t,native);return true;}
  if(isRat(k)){drawRat(k,x,y,t,!!native);return true;}
  if(k.boss){
    var color=k.exposed>0?'#89c5cd':k.windup>0?'#dbad63':'#888a72';
    if(k.bossId==='tiara-head'&&k.windup>0&&Number.isFinite(k.headAimX)){
      var hx=Math.round(k.headAimX-camX),hy=Math.round(surfaceY(k.headAimX)-camY);
      ctx.fillStyle='#dbad63';ctx.fillRect(hx-18,hy-2,37,1);ctx.fillRect(hx-18,hy-6,1,4);ctx.fillRect(hx+18,hy-6,1,4);
      if(k.headMove==='jump')drawArrow(hx,hy-13,'down','#dbad63');
      else for(var n=1;n<=3;n++)ctx.fillRect(Math.round(x+(hx-x)*n/4),hy-4,2,2);
    }
    if(!native){
    ctx.fillStyle='#202b2a';ctx.fillRect(x-9,y-10,19,18);ctx.fillRect(x-6,y-14,13,4);
    ctx.fillStyle=k.flash?'#c6c4a1':'#49534a';ctx.fillRect(x-8,y-9,3,16);ctx.fillRect(x+5,y-9,3,16);
    ctx.fillStyle=color;
    for(var i=-1;i<=1;i++){ctx.fillRect(x+i*7-1,y-18+(i?3:0),3,6);ctx.fillRect(x+i*5-1,y+8,2,5);}
    ctx.fillRect(x-8,y-12,17,2);ctx.fillRect(x-4,y-5,2,2);ctx.fillRect(x+3,y-5,2,2);
    ctx.fillStyle='#131c1b';ctx.fillRect(x-3,y,7,7);
    }
    if(k.bossId==='moon-moth'&&k.healing){ctx.fillStyle='#ad93bd';ctx.globalAlpha=.6;
      for(var a=0;a<9;a++){var q=a/9;ctx.fillRect(Math.round(x+(k.healX-k.x)*q),Math.round(y+(k.healY-k.y)*q),1,1);}ctx.globalAlpha=1;}
    return true;
  }
  if((k.kind<3||k.kind>6)&&k.kind!==9&&k.kind!==10&&k.kind!==11)return false;
  if(k.kind===6&&k.healing){ctx.fillStyle='#ad93bd';ctx.globalAlpha=.6;
    for(var a=0;a<7;a++){var q=a/7;ctx.fillRect(Math.round(x+(k.healX-k.x)*q),Math.round(y+(k.healY-k.y)*q),1,1);}ctx.globalAlpha=1;}
  if(k.guard>0){var spark=Math.round((.35-k.guard)*20);ctx.fillStyle='#c0b789';for(var b=-1;b<2;b++)ctx.fillRect(x+k.face*(8+spark),y+b*(2+spark),1,1);} // A blocked hit glances off the shield.
  if(k.windup>0){var gap=7+Math.ceil(3*k.windup/(k.tell||1));ctx.fillStyle='#e4b15d';ctx.fillRect(x-gap,y-3,2,3);ctx.fillRect(x+gap,y-3,2,3);}
  if(k.elite){ctx.fillStyle='#dcc477';ctx.fillRect(x-2,y-9,5,1);ctx.fillRect(x,y-11,1,2);}
  return true;
}
function drawPickupNotice(dt){
  if(!pickupNotice)return;
  if(!runIsPaused())pickupNotice.life-=dt;
  if(pickupNotice.life<=0){pickupNotice=null;return;}
  var x=Math.round(P.x-camX),y=Math.round(P.y-camY)-(rogueRun.firefly?56:40);
  // Words that would slide behind the label at the top stay below it.
  if(guideLabel&&y-8<guideLabel.y+guideLabel.h+3&&y+7>guideLabel.y)y=guideLabel.y+guideLabel.h+11;
  ctx.save();ctx.globalAlpha=Math.min(1,pickupNotice.life*2);
  var text=pickupNotice.text.toUpperCase(),tw=text.length*6-1,left=Math.max(3,Math.min(IW-tw-3,Math.round(x-tw/2)));
  x=Math.round(left+tw/2);
  if(runPixelFont.complete&&runPixelFont.naturalWidth){
    ctx.fillStyle='rgba(12,20,22,.85)';ctx.fillRect(left-3,y-8,tw+6,15);
    for(var i=0;i<text.length;i++){var n=text.charCodeAt(i)-32;ctx.drawImage(runPixelFont,n%16*6,Math.floor(n/16)*8,5,7,left+i*6,y-7,5,7);}
    for(var dot=0;dot<3;dot++){ctx.fillStyle=dot<pickupNotice.count?'#ddd79c':'#48554e';ctx.fillRect(x-5+dot*4,y+3,2,2);}
  }else drawRunItem(pickupNotice.type,x,y-4);
  ctx.restore();
}

var runExpedition=null;
var districtProps=loadImg('assets/district-props-v1/props.png'),districtLandmarks=loadImg('assets/district-props-v1/landmarks.png');
function drawDistrictProp(name,lit,x,y){
  if(!districtProps.complete||!districtProps.naturalWidth)return false;
  var column=['relay','bells','salvage','watch','altar','cache'].indexOf(name);if(column<0)return false;
  ctx.drawImage(districtProps,column*32,lit?32:0,32,32,Math.round(x)-16,Math.round(y)-31,32,32);return true;
}
function initExpedition(){
  var E=stageLayout().expedition;
  runExpedition=E?{stage:worldLevel(),mask:0,active:false,done:false,queued:0,serial:0,watch:-1,charge:0,egg:false,eggHold:0,glow:0,circuitChoice:-1,circuitActive:false,circuitDone:false,circuitFailed:false,circuitQueued:0,circuitSerial:0,circuitTell:0,circuitAge:0,circuitAway:0}:null;
  if(!E)return;
  E.rooms.forEach(function(r,i){var id='exp-cache:'+worldLevel()+':'+i;
    if(!seedCollected[id])seedPickups.push({id:id,placeCache:true,hidden:i!==0,x:r.secret.x,y:r.secret.y-6,amount:seedCount(i===0?1:2),fall:false,ph:i});
  });
}
function expeditionNear(p,n,r){return Math.abs(p.x-n.x)<(r||16)&&Math.abs(p.y-n.y)<7;}
function expeditionNode(){var E=stageLayout().expedition;return E&&E.nodes.findIndex(function(n){return expeditionNear(P,n);});}
function expeditionWake(i){
  var e=runExpedition;e.active=true;e.anchor=i;e.queued+=worldLevel()<6?1:2;e.glow=1;
  chime([330+i*110,660+i*110],.07,.025);
}
function circuitPresent(p,C,margin){
  var a=C.arena;return p.x>=a.left-margin&&p.x<=a.right+margin&&p.y>=a.top-margin&&p.y<=a.bottom+margin;
}
function circuitTell(e,C){
  var a=C.arena,spots=[a.x+9,a.x+a.w-9],players=runPlayers().filter(function(q){return !seedDown(q.member);});
  spots.sort(function(x,y){function distance(cx){return Math.min.apply(null,players.map(function(q){return Math.hypot(cx-q.p.x,a.y-13-(q.p.y-12));}));}return distance(y)-distance(x);});
  e.circuitSpawnX=spots[0];e.circuitSpawnY=a.y-13;e.circuitTell=1.35;
  var kinds=C.family==='bell'?[2,0,9]:C.family==='arch'?[0,2,4]:[0,2,5];
  var kind=kinds[e.circuitSerial%kinds.length];e.circuitKind=enemyUnlocked(kind)?kind:0;
}
function interactCircuit(e,E){
  var C=E.circuit;if(!C||!P.grounded||P.wet)return false;
  var choice=C.choices.findIndex(function(q){return expeditionNear(P,q,12);});if(choice<0)return false;
  if(coopGuest())return coopAction('encounter');
  if(e.circuitActive||e.circuitDone||e.circuitFailed)return true;
  e.circuitChoice=choice;e.circuitActive=true;e.circuitAge=0;e.circuitAway=0;
  e.circuitQueued=2+(worldLevel()>=8?1:0)+(coopSize()>2?1:0);e.circuitSerial=0;
  circuitTell(e,C);
  return true;
}
function updateCircuit(e,E,dt){
  var C=E.circuit;if(!C||!e.circuitActive)return;
  var id=2000+worldLevel(),present=runPlayers().some(function(q){return !seedDown(q.member)&&circuitPresent(q.p,C,72);});
  e.circuitAge+=dt;e.circuitAway=present?0:e.circuitAway+dt;
  if(e.circuitAway>=4||e.circuitAge>=75){
    e.circuitActive=false;e.circuitFailed=true;e.circuitQueued=0;e.circuitTell=0;
    runHazards=runHazards.filter(function(h){return h.circuitStage!==worldLevel()||h.tell<=0;});
    floatKrek.forEach(function(k){if(k.eventId===id){k.eventId=0;k.circuit=false;k.expedition=false;staggerKrek(k,5);}});
    return;
  }
  if(e.circuitQueued>0&&floatKrek.length<MAX_ACTIVE_ENEMIES){
    e.circuitTell=Math.max(0,e.circuitTell-dt);
    if(e.circuitTell<=0){
      var occupied=runPlayers().some(function(q){return !seedDown(q.member)&&Math.hypot(q.p.x-e.circuitSpawnX,q.p.y-12-e.circuitSpawnY)<18;});
      if(occupied){circuitTell(e,C);return;}
      var k=makeKrek(e.circuitSpawnX<C.focus.x?-1:1,false,e.circuitKind);
      k.x=e.circuitSpawnX;k.y=e.circuitSpawnY;k.eventId=id;k.eventX=C.focus.x;k.eventY=C.arena.y;k.expedition=true;k.circuit=true;k.bite=1.3;
      floatKrek.push(k);e.circuitSerial++;e.circuitQueued--;
      if(e.circuitQueued)circuitTell(e,C);
    }
  }
  if(!e.circuitQueued&&!floatKrek.some(function(k){return k.eventId===id;})){
    e.circuitActive=false;e.circuitDone=true;e.circuitTell=0;
    runHazards=runHazards.filter(function(h){return h.circuitStage!==worldLevel()||h.tell<=0;});
    var gift=C.choices[e.circuitChoice];
    runPlayers().forEach(function(q,i){dropRunItem(gift.item,gift.x+(i-(coopSize()-1)/2)*4,gift.y-12,q.member&&q.member.id);});
    spawnLooseSeeds(C.focus.x,C.arena.y-13,2);grantRogueXP(runReward(3));
  }
}
function interactExpedition(){
  var e=runExpedition,E=stageLayout().expedition;if(!e||!E)return false;
  if(interactCircuit(e,E))return true;
  if(e.done)return false;
  var i=expeditionNode();if(i<0||i==null)return false;
  if(coopGuest())return coopAction('encounter');
  if(e.mask&(1<<i))return true;
  if(E.mode==='relay'){expeditionWake(i);e.mask|=1<<i;}
  else if(E.mode==='watch'&&e.watch!==i){e.watch=i;e.charge=0;if(!(e['woke'+i])){e['woke'+i]=true;expeditionWake(i);}}
  else if(E.mode!=='watch'){puff(E.nodes[i].x,E.nodes[i].y-12,3,.3);}
  return true;
}
function expeditionBlast(x,y,context){
  var e=runExpedition,E=stageLayout().expedition;
  if(coopGuest()||!e||!E||e.done||!(E.mode==='bells'||E.mode==='salvage'))return;
  for(var i=0;i<E.nodes.length;i++){
    var n=E.nodes[i];if(e.mask&(1<<i)||Math.hypot(x-n.x,y-(n.y-10))>22||context&&!context.canContact({x:n.x,y:n.y-10}))continue;
    if(E.mode==='bells'&&e.mask!==(1<<i)-1){chime([165],.08,.018);return;}
    expeditionWake(i);e.mask|=1<<i;if(context)context.useful=true;puff(n.x,n.y-12,8,.5);return;
  }
}
function updateExpedition(dt){
  var e=runExpedition,E=stageLayout().expedition;if(coopGuest()||!e||!E)return;
  updateCircuit(e,E,dt);
  e.glow=Math.max(0,e.glow-dt);
  if(e.watch>=0&&!(e.mask&(1<<e.watch))){
    var n=E.nodes[e.watch],present=runPlayers().some(function(a){return expeditionNear(a.p,n,24)&&a.p.grounded;});
    if(present)e.charge=Math.min(6,e.charge+dt);
    if(e.charge>=6){e.mask|=1<<e.watch;e.watch=-1;e.charge=0;chime([659,880],.06,.02);}
  }
  if(e.queued>0&&floatKrek.length<MAX_ACTIVE_ENEMIES){
    var n=E.nodes[e.anchor||0],kind=E.guards[e.serial%E.guards.length];
    if(!enemyUnlocked(kind))kind=2;
    var side=e.serial%2?1:-1,k=makeKrek(side,false,kind);
    safeEnemyPosition(k,n.x+side*85,n.y-32);k.eventId=1000+worldLevel();k.eventX=n.x;k.eventY=n.y;k.expedition=true;k.bite=1.2;
    floatKrek.push(k);e.serial++;e.queued--;
  }
  if(e.mask===7&&!e.queued&&!e.done&&!floatKrek.some(function(k){return k.eventId===1000+worldLevel();})){
    e.done=true;e.glow=4;
    runPlayers().forEach(function(a,i){dropRunItem(E.item,E.summit.x+i*4,E.summit.y-12,a.member&&a.member.id);});
    grantRogueXP(runReward(5));chime([523,659,784,1047],.07,.03);
  }
  var secret=E.rooms[2].secret;
  if(!e.egg){
    if(runPlayers().some(function(a){return expeditionNear(a.p,secret,12)&&a.p.grounded&&Math.abs(a.p.vx||0)<3;}))e.eggHold+=dt;else e.eggHold=0;
    if(e.eggHold>=2){e.egg=true;e.glow=4;spawnLooseSeeds(secret.x,secret.y-14,1);chime([784,988,1175],.1,.024);}
  }
}
function updateExpeditionGuard(k,dt){
  if(!k.expedition)return false;
  if(k.circuit)return updateCircuitGuard(k,dt);
  var nearest=runPlayers().slice().sort(function(a,b){return Math.hypot(a.p.x-k.x,a.p.y-k.y)-Math.hypot(b.p.x-k.x,b.p.y-k.y);})[0];
  var p=nearest&&nearest.p;if(!p)return true;
  var close=Math.hypot(p.x-k.eventX,p.y-k.eventY)<220,target=close?p:{x:k.eventX,y:k.eventY};
  if(k.kind===2&&updatePestDive(k,dt))return true;
  if(k.windup>0){k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);return true;}
  var ranged=k.kind===4||k.kind===9,offset=ranged?48:26,side=k.x<target.x?-1:1;
  moveEnemyTo(k,target.x+side*offset,target.y-24,dt,k.kind===3?27:17);
  if(close&&k.bite<=0&&Math.hypot(k.x-p.x,k.y-p.y)<110){
    beginEnemyWarning(k);k.tell=k.windup=.9;k.bite=2.8;
    var h=enemyHazard(k,k.kind===4?'spore':k.kind===9?'root':'gust',p.x,k.kind===5?15:10,1.15,0,k.x,k.y,p.y);
    if(h)k.rootHazard=h.id;
  }
  return true;
}
function updateCircuitGuard(k,dt){
  var E=stageLayout().expedition,C=E&&E.circuit;if(!C)return true;
  var players=runPlayers().filter(function(q){return !seedDown(q.member)&&circuitPresent(q.p,C,28);});
  players.sort(function(a,b){return Math.hypot(a.p.x-k.x,a.p.y-k.y)-Math.hypot(b.p.x-k.x,b.p.y-k.y);});
  var p=players[0]&&players[0].p,a=C.arena,target=p||C.focus;
  if(k.windup>0){k.vx=k.vy=0;k.windup=Math.max(0,k.windup-dt);return true;}
  var ranged=k.kind===4||k.kind===9,side=k.x<target.x?-1:1;
  var x=Math.max(a.x+6,Math.min(a.x+a.w-6,target.x+side*(ranged?31:13))),y=Math.max(a.top+8,Math.min(a.y-12,target.y-12));
  moveEnemyTo(k,x,y,dt,ranged?15:22);
  if(p&&k.bite<=0&&Math.hypot(k.x-p.x,k.y-(p.y-12))<76){
    beginEnemyWarning(k);k.tell=k.windup=.9;k.bite=3;
    var h=enemyHazard(k,k.kind===4?'spore':k.kind===9?'root':'gust',p.x,ranged?10:8,1.2,0,k.x,k.y,p.y);
    if(h){h.circuitStage=worldLevel();k.rootHazard=h.id;}
  }
  return true;
}
function expeditionText(text,x,y,color){
  drawGuideLabel(text,x,y,color);
}
function drawExpedition(t){
  drawRouteGuides();
  var E=stageLayout().expedition,e=runExpedition;if(!E||!e)return;
  var entryX=Math.round(E.start.x-camX),entryY=Math.round(E.start.y-camY);
  var origin=levelOriginX(worldLevel());
  for(var wx=origin+E.side*80;E.side*(E.start.x-wx)>35;wx+=E.side*64){
    var sx=Math.round(wx-camX),sy=Math.round(surfaceY(wx)-camY);if(sx<-5||sx>IW+5||waterAt(wx))continue;
    ctx.fillStyle='#53695c';ctx.fillRect(sx,sy-10,1,10);ctx.fillStyle='#b8bd83';ctx.fillRect(sx-1,sy-11,3,2);ctx.fillRect(sx+E.side*3,sy-10,1,1);
  }
  ctx.fillStyle='#556d63';ctx.fillRect(entryX-2,entryY-23,2,23);ctx.fillRect(entryX-8,entryY-23,15,7);
  ctx.fillStyle='#ded59f';ctx.fillRect(entryX-1,entryY-21,1,4);ctx.fillRect(entryX-2,entryY-20,3,1);
  drawRunItem(E.item,entryX+12,entryY-14);
  E.nodes.forEach(function(n,i){
    var x=Math.round(n.x-camX),y=Math.round(n.y-camY);if(x<-50||x>IW+50||y<-40||y>IH+40)return;
    var lit=e.mask&(1<<i),near=expeditionNear(P,n,26);
    if(!drawDistrictProp(E.mode,lit,x,y)){
      ctx.fillStyle='#263b3c';ctx.fillRect(x-7,y-7,14,7);ctx.fillRect(x-5,y-19,10,12);
      ctx.fillStyle=lit?'#cce0a2':'#a69b6b';
      if(E.mode==='bells'){ctx.fillRect(x-5,y-16,10,2);ctx.fillRect(x-3,y-20,6,4);ctx.fillRect(x,y-14,1,3);}
      else if(E.mode==='salvage'){ctx.fillRect(x-6,y-15,12,2);ctx.fillRect(x-1,y-13,2,4);}
      else if(E.mode==='watch'){ctx.fillRect(x-5,y-18,10,1);ctx.fillRect(x-1,y-25,2,7);ctx.fillRect(x-5,y-25,10,1);}
      else{ctx.fillRect(x-1,y-22,2,12);ctx.fillRect(x-4,y-22,8,3);}
    }
    ctx.fillStyle=lit?'#cce0a2':'#a69b6b';
    for(var j=0;j<=i;j++)ctx.fillRect(x-i*3+j*6,y-31,2,2);
    if(lit){ctx.fillStyle='#d9edaa';ctx.fillRect(x-3,y-11,6,1);ctx.fillRect(x-1,y-13,2,5);}
    if(e.watch===i&&!lit){ctx.fillStyle='#8ccbd3';ctx.fillRect(x-9,y-35,Math.round(e.charge*3),2);}
    if(near&&!lit&&chanceSeconds()==null)expeditionText(E.mode==='bells'?'STRIKE IN ORDER':E.mode==='salvage'?'STRIKE':E.mode==='watch'?'HOLD TEND':'TEND',x,y-43);
    if(i===2)drawRunItem(E.item,x+12,y-12);
  });
  E.rooms.forEach(function(r,i){
    var x=Math.round(r.secret.x-camX),y=Math.round(r.secret.y-camY),near=Math.hypot(P.x-r.secret.x,P.y-r.secret.y)<38;
    if(x<-24||x>IW+24||y<-24||y>IH+24)return;
    if(!drawDistrictProp('cache',!!seedCollected['exp-cache:'+worldLevel()+':'+i],x,y)){ctx.fillStyle='#334a46';ctx.fillRect(x-9,y-17,2,17);ctx.fillRect(x+7,y-17,2,17);ctx.fillRect(x-9,y-19,18,2);}
    if(!near){ctx.fillStyle='#496354';for(var k=0;k<5;k++)ctx.fillRect(x-6+k*3,y-16,2,8+(k%3)*3);}
    if(i===2&&near){
      ctx.fillStyle='#bbaf79';var shape=worldLevel()%4;
      if(shape===0){ctx.fillRect(x-4,y-10,9,7);for(var c=-1;c<=1;c++)ctx.fillRect(x+c*3,y-13,2,4);}
      else if(shape===1){ctx.fillRect(x-3,y-9,6,6);ctx.fillRect(x+3,y-8,3,3);}
      else if(shape===2){ctx.fillRect(x-5,y-10,10,7);ctx.fillStyle='#ede0af';ctx.fillRect(x,y-10,1,7);}
      else{ctx.fillRect(x-4,y-8,8,5);ctx.fillRect(x+2,y-11,3,4);}
      if(e.egg)expeditionText(E.egg,x,y-32);
    }
  });
  drawCircuit(E,e,t);
  if(e.glow>0){var n=e.done?E.summit:E.nodes[e.anchor||0],x=Math.round(n.x-camX),y=Math.round(n.y-camY);ctx.fillStyle='#d7dca4';for(var s=0;s<8;s++){var a=s*Math.PI/4+t;ctx.fillRect(Math.round(x+Math.cos(a)*16),Math.round(y-18+Math.sin(a)*12),1,2);}}
}
function drawCircuit(E,e,t){
  var C=E.circuit;if(!C)return;
  var fork=stageLayout().platforms.find(function(p){return p.id===C.fork;}),a=C.arena;
  if(fork){
    var fx=Math.round(fork.x+fork.w/2-camX),fy=Math.round(fork.y-camY),dir=C.focus.x>fork.x?1:-1;
    ctx.fillStyle='#7faaa0';ctx.fillRect(fx,fy-10,1,10);ctx.fillRect(fx,fy-10,dir*7,2);ctx.fillRect(fx+dir*7,fy-12,1,6);
    if(Math.abs(P.x-(fork.x+fork.w/2))<48&&Math.abs(P.y-fork.y)<22&&!e.circuitDone&&!e.circuitFailed){
      C.choices.forEach(function(q,i){drawRunItem(q.item,fx-8+i*16,fy-20);});
    }
  }
  var x=Math.round(C.focus.x-camX),y=Math.round(a.y-camY);
  if(x<-a.right+a.left-64||x>IW+a.right-a.left+64||y<-80||y>IH+90)return;
  if(districtLandmarks.complete&&districtLandmarks.naturalWidth){
    var column=C.family==='bell'?2:C.family==='arch'?1:0;
    ctx.drawImage(districtLandmarks,column*48,0,48,64,x-24,y-63,48,64);
  }
  var nearestChoice=-1,choiceDistance=Infinity;
  C.choices.forEach(function(q,i){
    if(!expeditionNear(P,q,13))return;
    var distance=Math.abs(P.x-q.x)+Math.abs(P.y-q.y);
    if(distance<choiceDistance){nearestChoice=i;choiceDistance=distance;}
  });
  C.choices.forEach(function(q,i){
    var qx=Math.round(q.x-camX),qy=Math.round(q.y-camY),chosen=e.circuitChoice===i,lit=chosen&&(e.circuitActive||e.circuitDone);
    if(!drawDistrictProp('altar',lit,qx,qy)){ctx.fillStyle=lit?'#d7dca4':'#425954';ctx.fillRect(qx-7,qy-8,14,8);ctx.fillRect(qx-5,qy-10,10,2);}
    if(!e.circuitFailed&&(!e.circuitActive&&!e.circuitDone||chosen))drawRunItem(q.item,qx,qy-25);
    if(i===nearestChoice&&!e.circuitActive&&!e.circuitDone&&!e.circuitFailed){
      expeditionText('TEND',qx,qy-39);
    }
  });
  if(e.circuitActive){
    var remaining=e.circuitQueued+floatKrek.filter(function(k){return k.eventId===2000+worldLevel();}).length;
    if(circuitPresent(P,C,20)){ctx.fillStyle='#d7dca4';for(var keeper=0;keeper<remaining;keeper++)ctx.fillRect(x-(remaining-1)*3+keeper*6,y-69,3,2);}
    if(e.circuitQueued>0){
      var sx=Math.round(e.circuitSpawnX-camX),sy=Math.round(e.circuitSpawnY-camY);
      ctx.fillStyle='#e1b86c';ctx.fillRect(sx-8,sy+12,16,1);ctx.fillRect(sx-8,sy+9,1,3);ctx.fillRect(sx+7,sy+9,1,3);
      ctx.fillRect(sx-1,sy-6,2,7);ctx.fillRect(sx-1,sy+3,2,2);
    }
  }
}
