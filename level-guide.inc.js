// Local wayfinding reads the shared world; it never changes progression. A shrine stays hidden until the last wave is over.
function guideLines(text,width){
  var limit=Math.max(1,Math.floor((width-8)/6)),lines=[],line='';
  String(text).toUpperCase().split(/\s+/).forEach(function(word){
    while(word.length>limit){if(line){lines.push(line);line='';}lines.push(word.slice(0,limit));word=word.slice(limit);}
    if(!word)return;
    if(line&&line.length+word.length+1>limit){lines.push(line);line='';}
    line+=(line?' ':'')+word;
  });
  if(line)lines.push(line);return lines;
}
var guideLabelQueue=[],guideCollecting=false,guideLabel=null;
function beginGuideLabels(){guideLabelQueue=[];guideCollecting=true;}
function flushGuideLabels(){
  guideCollecting=false;
  var labels=guideLabelQueue,placed=[];guideLabelQueue=[];
  // Two words that would cover each other stand one above the other.
  labels.forEach(function(q){
    function covers(b){return q.box.x<b.x+b.w&&q.box.x+q.box.w>b.x&&q.y-2<b.y+b.h&&q.y-2+q.box.h>b.y;}
    for(var below;below=placed.find(covers);)q.y=below.y-q.box.h+1;
    placed.push(drawGuideLabel(q.text,q.cx,q.y,q.ink));
  });
}
function drawGuideLabel(text,cx,y,ink){
  var lines=guideLines(text,IW-8),width=lines.reduce(function(w,line){return Math.max(w,line.length*6-1);},0);
  cx=Math.round(Math.max(width/2+4,Math.min(IW-width/2-4,cx)));y=Math.round(y);
  var bounds={x:Math.round(cx-width/2)-3,y:y-2,w:width+6,h:lines.length*9+2};
  if(guideCollecting){guideLabelQueue.push({text:text,cx:cx,y:y,ink:ink,box:bounds});return bounds;}
  ctx.fillStyle='rgba(5,12,15,.86)';ctx.fillRect(Math.round(cx-width/2)-3,y-2,width+6,lines.length*9+2);
  lines.forEach(function(line,i){drawBossWord(line,cx,y+i*9,1);});
  if(ink){ctx.fillStyle=ink;ctx.fillRect(bounds.x,bounds.y+bounds.h-1,bounds.w,1);}
  return bounds;
}
function drawGuideStack(texts,cx,bottom){
  var total=texts.reduce(function(h,text){return h+guideLines(text,IW-8).length*9+4;},0),cursor=bottom-total;
  return texts.map(function(text){var bounds=drawGuideLabel(text,cx,cursor+2);cursor+=bounds.h+2;return bounds;});
}
// On a phone with a keyboard, follow the last input used in the game.
// Touch support alone tells us what to show only before the first move.
var gardenInput='';
function rememberGardenKey(k){
  if(k==='ArrowDown')gardenInput='DOWN';
  else if(k==='s'||k==='S')gardenInput='S';
  else if(k===' '||!gardenInput||gardenInput==='DRAG DOWN')gardenInput='SPACE';
}
function gardenControl(){
  if(gardenInput)return gardenInput;
  if(lastPad&&performance.now()-padUsedAt<20000)return pad.single?'TEND':'DOWN';
  return window.navigator&&window.navigator.maxTouchPoints?'DRAG DOWN':'SPACE';
}
// A tap only asks about a gift. Keep its identity across host snapshots.
var giftFocus=null,guideWave=0,giftsAt=0;
// Start the three seconds of gift guidance when the wave ends, even for a
// guest who first sees the choices partway through the host's clock cycle.
function timeGiftGuide(){
  var wave=gardenRaidActive?0:gardenWave;
  if(wave!==guideWave){guideWave=wave;giftsAt=wave?tSec:0;}
}
function giftAtPoint(x,y,touch){
  if(!gardenWave||!runLoot.length||relicRunMode()||seedDown())return null;
  var radius=touch?Math.max(9,Math.min(13,22*IW/cv.getBoundingClientRect().width)):7;
  var q=nearestRunChoice(x,y+2,radius,false);
  return q&&q.x>=camX&&q.x<camX+IW&&q.y-2>=camY&&q.y-2<camY+IH?q:null;
}
function inspectGift(q,touch){
  giftFocus={id:q.id,group:q.choiceGroup,touch:touch,at:tSec};
}
function giftInstruction(gift,ready,step,touch){
  if(!ready&&!P.grounded&&P.st!=='ladder')return 'LAND FIRST';
  if(step&&Math.abs(P.x-step.fx)<10){
    if(step.ladder)return step.y<step.fy?'CLIMB UP':'CLIMB DOWN';
    if(step.y<step.fy-6)return step.x<step.fx?'JUMP LEFT':step.x>step.fx?'JUMP RIGHT':'JUMP UP';
  }
  var dx=(step?step.fx:gift.x)-P.x;
  if((ready||gift.approach)&&Math.abs(dx)>10)return dx<0?'MOVE LEFT':'MOVE RIGHT';
  if(!ready)return gift.approach?'REACH THE LEDGE':'LAND FIRST';
  if(P.grounded&&!P.wet&&underGift(P,gift))return touch&&gardenControl()==='DRAG DOWN'?'SWIPE UP':'JUMP TO CHOOSE';
}
function rewardGuideObjective(){
  var mine=coop&&coop.members[coop.me],traits=mine?mine.traits:rogueRun.traits;
  var focus=giftFocus&&tSec-giftFocus.at<5.5&&runLoot.find(function(q){
    return q.id===giftFocus.id&&q.choiceGroup===giftFocus.group&&!q.claiming&&personalChoice(q,coop?coop.me:'');
  });
  var nearest=focus||nearestRunChoice(P.x,P.y-12,Infinity,false);if(!nearest)return null;
  var count=Math.max(0,(traits&&traits[nearest.type])|0),ready=nearest.choiceArmed!==false;
  var approach=nearest.approach&&!ready,way=approach&&guideWay(nearest.x,nearest.y+38),step=way&&way.first;
  var text=ready?'JUMP':'LAND',dir=ready?'up':'down',dx=nearest.x-P.x;
  if((approach||focus&&ready)&&Math.abs(dx)>10)dir=dx<0?'left':'right';
  if(focus){
    text=traitName(focus.type,count+1).toUpperCase();
    if(tSec-giftFocus.at>=2.25)text=giftInstruction(focus,ready,step,giftFocus.touch)||text;
  }
  return {id:'choice',text:text,dir:dir,step:step,inspect:!!focus,ready:ready,count:Math.min(3,count),
    ink:{feathers:'#ddd7a0',embers:'#df9565',dew:'#91c9dc'}[nearest.type],target:nearest};
}
// The nearest seed a gardener can see, by the way there; hidden caches stay a secret.
function seedObjective(){
  var seed=null,least=Infinity;
  seedPickups.forEach(function(q){
    var way=pickupShown(q)&&guideWay(q.x,q.y),cost=way?way.cost:1000+Math.abs(q.x-P.x)+3*Math.abs(q.y-P.y);
    if(pickupShown(q)&&cost<least){seed=q;least=cost;}
  });
  return {id:'seed',text:'PICK UP A SEED',ink:'#ddd7a0',target:seed};
}
// Seeds and water need the soil itself: not a ledge above it, a floor below it or a pool on it.
function overSoil(){
  var y=surfaceY(P.x),ledge=window.MaxStageLayout.landing(stageLayout(),P.x,P.y-1,P.x,y);
  return P.y<=y+4&&!playerWetAt(P.x,y)&&!(ledge&&ledge.y<y-4);
}
// Where a Tend sows with the feet at that height: a step ahead, or at the feet or behind where rock, water or a drop is in the way.
function sowSpot(y){
  for(var step=6;step>=-6;step-=6){
    var x=dryX(P.x+P.face*step);
    if(!waterAt(x)&&!nearestGardenPlot(x,12)&&Math.abs(surfaceY(x)-y)<=12&&!window.MaxStageLayout.inRock(stageLayout(),x,surfaceY(x)-3))return x;
  }
  return null;
}
function plantObjective(control){
  if(overSoil()&&sowSpot(surfaceY(P.x))!=null)return {id:'plant',text:control+' TO PLANT',ink:'#a7c68c'};
  var x=dryX(P.x);return {id:'soil',text:'FIND SOIL TO PLANT',ink:'#a7c68c',target:nearestSoil()||{x:x,y:surfaceY(x)}};
}
function waterObjective(plant,control){
  if(plant.moisture>=.5&&plant.health>.12&&plant.growth<=.12)
    return {id:'sprout',text:'SPROUTING',ink:'#a7c68c',target:plant};
  var text='WATER YOUR PLANT';
  if(Math.abs(plant.x-P.x)<18&&overSoil()){
    text=control+' TO WATER';
    // One press sows one seed. A held press cannot also start the next pour.
    if(P.st==='task'&&task&&task.kind==='water')text='WATERING';
    else if(P.crouchGardenLatch&&(heldDown||heldSpace||swipeDown)){
      if(control==='DRAG DOWN'&&!swipeDown)control=heldSpace?'SPACE':'DOWN';
      text=swipeDown?'LIFT YOUR FINGER':'RELEASE '+control;
    }
  }
  return {id:'water',text:text,ink:'#91c9dc',target:plant};
}
// After the last wave: a living plant in the shrine's court, then the call.
function shrineObjective(control){
  var e=bossEvent,plant=gardenPlots.find(function(p){return guardianCourtPlant(p,e);});
  if(liveBoss())return {id:'raid',text:'BEAT THE GUARDIAN',ink:'#df9565',target:liveBoss()};
  if(!plant&&!gardenSeeds)return seedObjective();
  if(!plant)return {id:'plant',text:P.x>=e.courtLeft+8&&P.x<=e.courtRight-8&&Math.abs(P.y-e.courtY)<16?control+' TO PLANT':'PLANT BY THE SHRINE',ink:'#a7c68c',target:{x:e.courtX,y:e.courtY}};
  if(!guardianGardenPlant())return waterObjective(plant,control);
  return {id:'summon',text:Math.abs(P.x-e.x)<=16&&Math.abs(P.y-e.y)<=6?control+' / BOSS':'GO TO THE SHRINE',ink:'#dfba73',target:{x:e.x,y:e.y}};
}
// SWARM 1/3 before it comes, SCARE 9 BIRDS while it is here; an ordinary wave is WAVE 2/3 and WAVE 2/3 - 5 LEFT.
function waveName(n,left){
  var s=WAVES[waveStyle(n)],name=(s&&(s.verb||left==null)?s.name:'WAVE')+' '+n+'/'+FINAL_WAVE;
  return left==null?name:s&&s.verb?s.verb+(left===1?' THE LAST':' '+left+' '+s.noun):name+' - '+left+' LEFT';
}
// In the quiet between two groups the arrow waits where the next one will come from.
function waveNext(){
  var s=WAVES[waveStyle(gardenWave)];
  return s&&s.verb&&rogueRun.raidRemaining?{x:waveFrom(gardenWave,waveGroup(s,rogueRun.raidTotal-rogueRun.raidRemaining).n),y:P.y}:null;
}
// A brief rehearsal before the last three beats. The ordinary count and
// the warning still belong to the shared wave clock.
function waveLesson(control,time){
  if(time<4||time>6)return '';
  switch(waveStyle(gardenWave+1)){
    case 'swarm':return control==='DRAG DOWN'?'DRAG INTO BIRDS':'RUN INTO BIRDS';
    case 'thieves':return 'JUMP AT THIEVES';
    case 'roost':return 'HIT THE SLEEPERS';
    case 'divers':return 'STEP ASIDE';
  }
  return '';
}
// Read the same locks as movement and jumping without creating a kit or
// consuming a held action. A step or jump wakes a resting gardener.
function waveReady(action){
  if(!P.grounded||P.wet||P.st==='ladder'||P.st==='burrow'||P.st==='float'||
    P.dodgeT>0||P.tun>0||P.pounce||seedDown()||warp||climb)return false;
  if(placesBombs()){
    var e=(mechMember()||rogueRun).engineer;
    if(P.mechWindup>0||e&&e.overloadWorld===worldLevel()&&e.overloadWindup>0)return false;
    if(action==='hit'&&(P.mechFanT>0||e&&e.fanWorld===worldLevel()&&e.fanT>0))return false;
  }
  var id=ownClass().id,policy=id==='runner'?rattusPolicy():id==='bulwark'?cairnPolicy():mycelPolicy();
  if(action==='jump')return !policy.blockJump;
  if(action==='hit'){
    if(bombCool>0||charge||policy.blockPrimary)return false;
    if(!nativeAttackClass())return sligoCanThrow()&&ownBombs().length<2;
    // A host snapshot can still have a kit timer after the local bar clears.
    if(id==='bulwark'){
      var c=cairnPeek()||{};
      return cairnCanAct(false)&&!cairnRemaining(c,'primaryCool')&&
        (c.combo!==2||!cairnRemaining(c,'comboT')||cairnDryGround(P,cairnMember()));
    }
    if(id==='herbalist')return mycelCanAct(mycelMember(),'primary')&&!mycelRemaining(mycelPeek()||{},'primaryCool');
    return id!=='polge'||!classFighters.some(function(f){return f.owner===skillOwner()&&f.world===worldLevel()&&f.flurry>0;});
  }
  return !policy.lockSteer||policy.releaseOnMove;
}
// Only suggest a run where a thumb can follow through on dry, connected
// ground. The floor map already accounts for ledges, steps and solid walls.
function waveRunTo(x){
  if(guideMap.layout!==stageLayout())return null;
  var f=guideMap.floors[guideMap.here];if(!f)return null;
  var at=guideSpot(f,P.x),to=guideSpot(f,x),step=x<P.x?-1:1;
  var end=guideSpot(f,P.x+step*Math.max(26,Math.abs(x-P.x)));
  var a=f.path[at],b=f.path[end];
  if(Math.abs(a.x-P.x)>3||Math.abs(a.y-P.y)>6||Math.abs(b.x-P.x)<24||Math.abs(f.path[to].x-x)>3)return null;
  for(var i=at;i!==end;i+=step)if(f.path[i].wet)return null;
  return b.wet?null:f.path[to];
}
function wavePathBlocked(to,side){
  return !to||runHazards.some(function(h){
    if(h.tell<=0||h.absorbed)return false;
    return runHazardTouches(h,to.x,to.y)||(h.x-P.x)*side>0&&(h.x-to.x)*side<0&&
      !runHazardTouches(h,P.x,P.y)&&runHazardTouches(h,h.x,P.y);
  });
}
function waveDirection(q,action,control,detail,short){
  var touch=control==='DRAG DOWN';
  var verb=action==='jump'?(touch?'SWIPE UP':'JUMP NOW'):(touch?'DRAG ':short?'STEP ':'RUN ')+action.toUpperCase();
  var line=short?verb+(touch?' A BIT':''):verb+' / '+detail;
  q.action=action;q.verb=verb;q.help=line.length*6+16<=IW?line:verb;
  q.ink='#f5d25a';
}
function markPest(q,k){
  // Native 32px roles start 26px above the target (foot +5, anchor 31).
  // Leave space for the five arrow rows, their outline and the bob.
  var tall=k.kind===9||k.kind===10||k.kind===11;
  q.target=k;q.mark=tall?34:coveredTarget(k)?29:k.elite?19:18;
}
// Follow the actual warning under this gardener. A dive at a friend, or
// one already stepped clear of, is no reason to move. Check both sides.
function guideDive(q,birds,control,count){
  var hit=runHazards.find(function(h){
    return h.type==='gust'&&h.tell>0&&!h.absorbed&&runHazardTouches(h,P.x,P.y)&&birds.some(function(k){
      return k.diveHazard===h.id&&(k.divePhase===1||k.divePhase===2);
    });
  });
  if(!hit){guideMap.dive=null;return false;}
  if(!waveReady('run'))return false;
  // Keep a gardener already escaping on their side of the strike. At
  // rest, turn back towards the plant between groups instead of leading
  // a fast runner further away with every dive.
  var home=nearestGardenPlot(P.x),away=P.x-hit.x;
  var side=Math.abs(away)>2?Math.sign(away):Math.abs(P.vx)>10?Math.sign(P.vx):0;
  // A fresh snapshot can replace both objects while the same gust is
  // falling. Don't reverse a cue mid-step when an older warning expires.
  var last=guideMap.dive,keep=last&&last.id===hit.id&&last.x===hit.x&&last.y===hit.y;
  if(keep){
    side=last.side;
    if(away*side<-3)return false;
  }else if(!side){
    side=home&&Math.abs(home.x-P.x)>16?Math.sign(home.x-P.x):P.face||1;
    // At the start of a group, leave room for two more steps before
    // the next fall. A gardener can be right beside a ledge here.
    if(!waveRunTo(hit.x+side*100)&&waveRunTo(hit.x-side*100))side=-side;
  }
  for(var i=0;i<(keep?1:2);i++,side=-side){
    var to=waveRunTo(hit.x+side*22);
    if(wavePathBlocked(to,side))continue;
    if(!keep)guideMap.dive={id:hit.id,x:hit.x,y:hit.y,side:side};
    q.target={x:P.x,y:P.y-12};q.mark=23;
    var detail=waveStyle(gardenWave)==='divers'?count+(count===1?' BIRD':' BIRDS'):count+' TO GO';
    waveDirection(q,side<0?'left':'right',control,detail);return true;
  }
  return false;
}
// A caster can stop well outside bite distance. A thorn caster holds at
// 58px, a spore caster at 34px and a leech can drain on its way in.
function waveRanged(k){
  if(k.flee>0||k.leaving||k.divePhase||!(k.kind===4||k.kind===9||k.kind===10&&k.draining))return false;
  var p=nearestGardenPlot(k.x,k.kind===4?42:66);
  return p&&p.health>0&&Math.abs(surfaceY(p.x)-20-k.y)<22;
}
function nearPlant(k){
  if(k.flee>0||k.leaving||k.stolen>0||k.divePhase)return false;
  var p=nearestGardenPlot(k.x,30);
  return p&&p.health>0&&Math.hypot(p.x-k.x,surfaceY(p.x)-10-k.y)<30;
}
// Patrols keep moving during the countdown. A scout looking for a player
// or a thief carrying a seed is not attacking the plant.
function guidePatrol(q,control){
  var ranged;
  for(var i=0;i<floatKrek.length;i++){
    var k=floatKrek[i];
    if(!k.patrol||k.raid||k.scout||k.hp<=0||k.healing||k.stolen>0)continue;
    if(nearPlant(k))return guideDefence(q,k,control);
    if(!ranged&&waveRanged(k))ranged=k;
  }
  if(ranged)return guideDefence(q,ranged,control,ranged.kind===10?'LEECH':'CASTER');
}
// The advancing count can include an entire group still to come. A pest
// already eating the plant is more useful to see in that interval.
function guideDefence(q,k,control,role){
  markPest(q,k);
  // Use the unboosted blast and the same body allowance as the impact.
  // A caster hovering 26px above the soil is within reach from below.
  function reaches(x,y){return enemyDistance(k,x,y)<BLAST_R+(isRat(k)?0:7);}
  var dx=k.x-P.x,mech=placesBombs(),id=ownClass().id;
  if(mech&&bombs.some(function(b){return b.st==='planted'&&reaches(b.x,b.y);}))return q;
  // A shield blocks three quarters of a frontal hit. Step past its edge
  // on a clear floor, except where contact itself can start a strike.
  if(k.kind===5&&k.face&&!sleeps(k)&&!campaignDamageMode()){
    // Sligo's throw travels before impact. Leave a little more room
    // behind the beetle so the first hit lands on the unguarded side.
    var back=dx*k.face,space=id==='sligo'?7:1;
    if(back>space&&id==='sligo')role='SHIELD';
    if(back<=space&&Math.abs(dx)<50&&waveReady('run')&&sligoCanThrow()){
      var side=-k.face,behind=waveRunTo(k.x+side*13);
      if(!wavePathBlocked(behind,side)&&Math.abs(behind.y-12-k.y)<18){
        waveDirection(q,side<0?'left':'right',control,'SHIELD',back+11>space);
        return q;
      }
    }
  }
  // Use a clear, visible shot instead of running past a hovering target.
  // Leave room to aim a throw and only count the boxer's first jab.
  var reach=!role||id==='polge'?18:id==='herbalist'?60:id==='sligo'?48:30;
  var inReach=mech?Math.abs(dx)<BLAST_R&&reaches(P.x,P.y-2):
    (role||Math.abs(dx)<16)&&enemyDistance(k,P.x,P.y-12)<=reach&&combatLineClear(P.x,P.y-12,k.x,k.y)&&
    (control!=='DRAG DOWN'||k.x-camX>=7&&k.x-camX<=IW-7);
  if(!inReach){
    if(sleeps(k))return q;
    q.help=role?'STOP THE '+role:'DEFEND THE PLANT';
    var to=Math.abs(dx)>(role?6:12)&&Math.abs(dx)<=180&&waveReady('run')&&waveRunTo(k.x);
    if(!wavePathBlocked(to,Math.sign(dx))&&Math.abs(to.y-12-k.y)<18){
      // A full stride to get back into jab range can cross the shield again.
      var short=(role||id==='polge')&&Math.abs(dx)<26;
      waveDirection(q,dx<0?'left':'right',control,role||'PLANT',short);
    }
    return q;
  }
  if(!waveReady('hit'))return q;
  q.verb=q.help=control==='DRAG DOWN'?(mech?'TAP TO BOMB':'TAP THE PEST'):mech?'PLANT A BOMB':'ATTACK NOW';
  q.ink='#f5d25a';return q;
}
// A thief can cross the screen in the time it takes to read one line.
// Follow the next incoming seed, not the back of one that has gone past.
function guideFlock(q,birds,control,count,danger){
  var kind=waveStyle(gardenWave);
  if(kind!=='swarm'&&kind!=='thieves')return;
  var thieves=kind==='thieves';
  function incoming(k){
    if(k.leaving||k.flee>0||k.divePhase)return false;
    if(!thieves)return k.swarm&&!k.startle;
    return k.stolen&&k.hop&&(P.x-k.x)*k.escape>0&&Math.abs(P.x-k.stoleAt)<260;
  }
  var target=danger&&incoming(danger)?danger:birds.find(incoming);
  if(!target){
    if(thieves)q.target=waveNext();
    return;
  }
  markPest(q,target);
  if(!waveReady(thieves?'jump':'run'))return;
  var dx=target.x-P.x,dy=P.y-target.y;
  if(thieves){
    var closing=(target.vx-P.vx)*target.escape;
    if(Math.abs(dx)<=closing*.8&&dy>28&&dy<=50&&
      !ladderAt(P.x,P.y,null,-1)&&jumpRoom(P.x,P.y,16))waveDirection(q,'jump',control,count+' LEFT');
  }else if(Math.abs(dx)<=(target===danger?180:52)&&Math.abs(dx)>2){
    var floor=waveRunTo(target.x);
    if(floor&&Math.abs(floor.y-12-target.y)<21)waveDirection(q,dx<0?'left':'right',control,count+(count===1?' BIRD':' BIRDS'));
  }
}
// A player can stand directly over a small target. In that case the arrow
// belongs above their head, including over a teammate on the same ledge.
function coveredTarget(target){
  return shownGardeners().some(function(a){
    return Math.abs(a.p.x-target.x)<12&&a.p.y-target.y>=-4&&a.p.y-target.y<27;
  });
}
function trialObjective(e,control){
  var target={x:e.x,y:encounterFloor(e)},text='DEFEND THE ALTAR',mark=0;
  if(e.type==='echo'){
    target.x+=(e.note-1)*23;target.y-=8;
    text='HIT THE LIT EGG';mark=coveredTarget(target)?28:15;
  }else if(e.type==='loom'){
    // Stay with the bed underfoot until it is full enough to survive the walk.
    var a=e.chargeA||0,b=e.chargeB||0,here=loomBed(e,P),side=a<=b?-8:8;
    if(here&&(here<0?a:b)<2)side=here;
    if(coop){
      var partner=runPlayers().find(function(q){
        return q.p!==P&&q.p.gardenTend&&!seedDown(q.member)&&loomBed(e,q.p);
      });
      if(partner)side=-loomBed(e,partner.p);
    }
    target.x+=side;
    mark=41;
    if(side===here)text=control==='DRAG DOWN'?'DRAG DOWN + HOLD':'HOLD '+control;
    else text=a>=LOOM_READY||b>=LOOM_READY?'SWITCH BEDS':'STAND ON A BED';
  }else if(e.type==='relay'){
    var carrier=e.carrier&&carrierPlayer(e.carrier);
    if(!carrier){target={x:e.goalX,y:e.goalY};text='FETCH THE DEW';mark=29;}
    else if(e.carrier===(coop?coop.me:'solo')){text='BRING DEW BACK';mark=35;}
    else{target=carrier.p;text='GUARD THE CARRIER';mark=42;}
  }
  return {id:'trial',text:text,target:target,mark:mark,ink:'#a0c9c5'};
}
function gardenObjective(){
  var plant=nearestGardenPlot(P.x),near=plant&&Math.abs(plant.x-P.x)<18,control=gardenControl();
  var shrine=bossEvent&&bossEvent.status==='ready',last=shrine&&gardenWave>=FINAL_WAVE;
  if(gardenRaidActive){
    var raid=floatKrek.filter(function(k){return k.raid&&k.hp>0;}).sort(function(a,b){return Math.abs(a.x-P.x)-Math.abs(b.x-P.x);});
    var nests=raid.filter(sleeps),up=raid.filter(function(k){return !sleeps(k);}),loose=raid.filter(function(k){return k.diver&&!k.divePhase&&k.diveCool>9;});
    // A gardener following a retreating pest can be several screens away by
    // the first bite. Point back to the nearest attacker at a living plant.
    var danger=up.find(nearPlant);
    if(nests.length&&!danger){
      var wake=Math.ceil(Math.min.apply(null,nests.map(function(k){return k.roost;})));
      // One of each nest is enough to find the nearest.
      var nest=nearestLight(nests.filter(function(k){return !nests.some(function(q){return q.x<k.x&&Math.hypot(k.x-q.x,k.perch-q.perch)<13;});}));
      var roost={id:'roost',text:up.length?'HIT '+nests.length+' ASLEEP':wake>3&&wake%4<2?'HIT THEM ASLEEP':'THEY WAKE IN '+wake,ink:wake>3?'#a7c68c':'#ffae71',target:nest};
      return wake>3&&Math.abs(nest.x-P.x)<22&&Math.abs(nest.y-P.y)<21?guideDefence(roost,nest,control):roost;
    }
    // The last bird may have fled after this frame's raid update.
    var left=(rogueRun.raidRemaining||0)+raid.length;
    var q={id:'raid',text:left?waveName(gardenWave,left):'',ink:'#df9565',target:danger||up[0]||waveNext()};
    // A diver that hit somebody does not fall again. It eats now.
    if(loose.length&&(!danger||loose.includes(danger))){
      q.text=loose.length>1?'HIT '+loose.length+' BIRDS':'HIT THE BIRD';q.ink='#ffae71';q.target=danger||loose[0];
    }
    if(!left||guideDive(q,up,control,left))return q;
    if(danger&&!danger.swarm)return guideDefence(q,danger,control);
    if(!danger&&!waveStyle(gardenWave)){
      var ranged=up.find(waveRanged);
      if(ranged)return guideDefence(q,ranged,control,ranged.kind===10?'LEECH':'CASTER');
    }
    guideFlock(q,up,control,left,danger);
    if(!danger&&!q.action&&(!q.mark||Math.abs(q.target.x-P.x)>60))return guidePatrol(q,control)||q;
    return q;
  }
  var time=Math.ceil(gardenRaidT);
  var trial=runEncounters.find(function(e){return e.active&&!e.done&&!e.locked;});
  if(!plant&&!last&&!trial)return gardenSeeds?plantObjective(control):seedObjective();
  if(gardenWave&&bossEvent&&bossEvent.status==='calling')return {id:'calling',text:gardenBossSpec(worldLevel()).name,ink:'#f5d25a',target:bossEvent};
  var f=rogueRun.firefly;
  if(f){
    var open=openLights(f),light=open.length?nearestLight(open):f,last=f.count-f.step;
    return {id:'firefly',text:!f.step&&f.limit-f.left<2?'LIGHTS FOR A SHIELD':(last===1?'BRING IT HOME':(open.length||last===2)&&Math.abs(light.x-P.x)<24&&P.y>light.y&&P.y-light.y<50?'JUMP FOR IT':
      open.length?'CATCH THEM ALL':'CHASE THE LIGHT')+'  '+(f.swarm?f.step+'/'+(f.count-1):f.step+1+'/'+f.count),ink:f.left<(open.length?4:2)?'#ffae71':'#f5d25a',target:last===1?{x:f.x,y:f.y+14}:light};
  }
  var choice=rewardGuideObjective();
  if(choice&&(gardenWave===FINAL_WAVE||time>3)){
    var nearby=Math.abs(choice.target.x-P.x)<IW/2&&Math.abs(choice.target.y-P.y)<IH/2;
    if(choice.inspect||(nearby||choice.target.approach)&&Math.floor(tSec-giftsAt)%6<3)return choice;
  }
  if(trial&&(gardenWave>=FINAL_WAVE||!plant||plant.growth<=.12||time>3))return trialObjective(trial,control);
  if(last)return shrineObjective(control);
  if(gardenWave<FINAL_WAVE&&plant.growth>.12){
    var warning=time<=3?{id:'warning',text:waveName(gardenWave+1)+' IN '+time,ink:'#df9565',target:plant}:null;
    // Keep the clock running and a pour uninterrupted. A patrol can land
    // two bites in the final three seconds, so leave room for both cues.
    var patrol=!task&&guidePatrol({id:'patrol',text:'DEFEND THE PLANT',ink:'#df9565'},control);
    if(patrol&&patrol.verb){
      if(warning){
        patrol.id=warning.id;patrol.text=warning.text;
        var wave=WAVES[waveStyle(gardenWave+1)],clock=(wave?wave.name:'WAVE')+' '+time+'S';
        var line=patrol.verb+' / '+clock;
        patrol.help=line.length*6+16<=IW?line:patrol.verb+' / '+time+'S';
      }
      return patrol;
    }
    if(warning)return warning;
  }
  if(!shrine&&gardenWave&&(plant.growth>.12||gardenWave>=FINAL_WAVE)){
    var call=control==='DRAG DOWN'?'DRAG DOWN + HOLD':'HOLD '+control;
    return {id:'summon',text:near?call+' / BOSS':'BACK TO PLANT',help:waveLesson(control,time),ink:'#dfba73',target:plant};
  }
  if(plant.moisture<.5||plant.growth<=.12)return waterObjective(plant,control);
  return {id:'prepare',text:waveName(gardenWave+1)+' IN '+time,help:waveLesson(control,time),ink:'#a7c68c',target:plant};
}
// Use the same one line as the name. Every cue follows the shared fight,
// including a join in mid-attack; no private countdown can reopen a guard.
function guardianObjective(k){
  var target=k,text='',ink='#dfba73',open='#89c5cd';
  // A high shrine can be several floors above the fight. Point to the next
  // ladder or drop on the way to solid ground. The guardian paces underneath
  // and would keep turning the arrow around if we followed it through rock.
  var e=bossEvent,interrupt=k.windup>0&&(k.pattern==='echo'||k.healing);
  if(e.courtY-P.y>40&&e.courtY-camY>IH-20&&!interrupt){
    var way=guideWay(e.courtX,e.courtY);
    if(way&&way.first)return {id:'fight',text:(k.life||0)<1.5?k.bossName:'GO DOWN TO FIGHT',ink:ink,
      target:{x:e.courtX,y:e.courtY},step:way.first,label:'GUARDIAN'};
  }
  if(k.exposed>0){
    // Max's planted bomb takes two seconds. Never round a short opening up.
    text=rogueRun.classId==='mech'?'OPEN '+(k.exposed<.1?'<0.1':(Math.floor(k.exposed*10)/10).toFixed(1))+'S':'GUARD OPEN';
    ink=open;
  }else if(interrupt){
    text=k.healing?'STOP THE HEAL':'HIT TO INTERRUPT';
  }else if((k.life||0)<1.5&&k.bossName&&!k.attack&&!k.windup){
    text=k.bossName;
  }else{
    var nearest=null,dist=Infinity,carrying=false,left=0;
    (k.nodes||[]).forEach(function(n){
      if(n.hp<=0||n.kind==='orchard'&&!n.ripe)return;
      if(n.kind==='ferry'&&n.carrier){
        if(n.carrier===(coop?coop.me:'solo'))carrying=true;
        return;
      }
      left++;
      var d=Math.hypot(P.x-n.x,P.y-10-n.y);
      if(d<dist){nearest=n;dist=d;}
    });
    if(carrying){text='TAKE DEW TO BOSS';ink=open;}
    else if(nearest){
      target=nearest;
      // Count what still accepts a hit. A hushed singer can wake up again.
      if(nearest.kind==='wick')text=left===1?'SNUFF LAST WICK':'SNUFF '+left+' WICKS';
      if(nearest.kind==='spindle')text=left===1?'HIT LAST SPOOL':'HIT BOTH SPOOLS';
      if(nearest.kind==='choir')text=left===1?'HUSH LAST MUSHROOM':'HUSH '+left+' MUSHROOMS';
      if(nearest.kind==='engine')text=left===1?'BREAK LAST SEED':'BREAK '+left+' SEEDS';
      if(nearest.kind==='orchard'){text='HIT THE STAR FRUIT';ink=open;}
      if(nearest.kind==='ferry'){text='PICK UP DEW';ink=open;}
    }else if(k.pattern==='shell'&&!(k.shellHits>=2))text=k.shellHits?'HIT FRONT AGAIN':'HIT FRONT TWICE';
    else if(k.windup>0||k.attackT>0){
      if(k.pattern==='leap'||k.headMove==='jump')text='DODGE THE LEAP';
      else if(k.pattern==='dash'||k.pattern==='charge'||k.bossId==='mossback'||k.pattern==='head')text='DODGE THE CHARGE';
      else if(k.pattern==='spores'||k.pattern==='furnace'||k.bossId==='moon-moth')text='DODGE THE SPORES';
      else text='DODGE THE ROOTS';
    }else if(guardianHeld(k))text='WAIT FOR OPENING';
    else if(!k.attack&&k.life<2.6)text=k.bossName;
  }
  return {id:'fight',text:text,target:target,mark:target!==k&&coveredTarget(target)?28:0,ink:ink,label:'GUARDIAN'};
}
// The last plant fell: the count down to zero for planting another, or null.
function chanceSeconds(){var left=lastChance();return left>0&&!gardenPlots.some(function(p){return !p.dead;})?Math.max(0,Math.ceil(left-1)):null;}
function levelGuideObjective(){
  if(!runActive||rogueRun.ended||relicRunMode())return null;
  var world=worldLevel(),exit=exitStalk(),chance=chanceSeconds();
  if(chance!=null){
    var next=gardenSeeds?plantObjective(''):seedObjective();
    next.text=chance>CHANCE-2&&rogueRun.clearedWorld!==world?'LAST PLANT FELL':({plant:'PLANT AGAIN',soil:'FIND SOIL'}[next.id]||next.text)+' '+chance;
    next.ink='#ffae71';next.urgent=true;return next;
  }
  if(rogueRun.clearedWorld===world)return {id:'exit',text:'CLIMB',ink:'#ddd7a0',target:exit?{x:exit.x,y:surfaceY(exit.x)}:null,label:'EXIT'};
  var e=bossEvent;if(!e||e.stage!==world||e.status!=='active')return gardenObjective();
  var boss=floatKrek.find(function(k){return k.bossId==='hollow-crown'&&k.guardianStage===world&&k.hp>0;}),text='GUARDIAN',target={x:e.courtX,y:e.courtY},label='GUARDIAN';
  target=liveBoss()||target;
  if(!boss&&target.guardianStage===world&&guardianActs(target))return guardianObjective(target);
  if(boss){
    var phase=boss.crownStage||boss.phase||1,nodes=(boss.nodes||[]).filter(function(n){return n.hp>0;});
    text=phase===2?'BREAK SEALS':phase===3?'CROWN':phase===4&&nodes.length?'BREAK CORES':'CROWN';
    if(phase===2&&nodes.length){nodes.sort(function(a,b){return Math.abs(a.x-P.x)-Math.abs(b.x-P.x);});target={x:nodes[0].x,y:nodes[0].y};label='SEAL';}
    else target={x:boss.x,y:boss.y};
  }
  return {id:'fight',text:text,ink:'#dfba73',target:target,label:label};
}
// The floors of a garden and every hop, ladder and drop between them, mapped outward from the gardener a little each
// frame. A straight arrow ends at walls and gaps; this one points at the next step of a way that can be walked.
var guideMap={layout:null,floors:[]},GUIDE_RANGE=1400,GUIDE_RISE=24;
// Whether floors hold a spot: 2 on its own ledge or soil, 1 close beside it. Where ledges overlap on a stair, a floor runs along either.
function guideHolds(x,y){
  var ledge=window.MaxStageLayout.at(stageLayout(),x,y,1),id=ledge?ledge.id:0;
  return function(f){
    return f.path.slice(guideSpot(f,x-12),guideSpot(f,x+12)+1).reduce(function(best,q){
      var d=Math.abs(q.y-y)>6?99:Math.abs(q.x-x);return f.on[id]&&Math.abs(q.x-x)<=4||(q.on||0)===id&&d<=(id?12:4)?2:Math.max(best,d<=4?1:0);
    },0);
  };
}
function guideFloor(x,y){
  var holds=guideHolds(x,y),near=-1,own=guideMap.floors.findIndex(function(f,i){var q=holds(f);if(q&&near<0)near=i;return q===2;});
  return own<0?near:own;
}
function guideSpot(f,x){return Math.max(0,Math.min(f.path.length-1,Math.round((x-f.path[0].x)/2)));}
function guideWalk(f,x0,x1){return Math.abs(f.path[guideSpot(f,x0)].cost-f.path[guideSpot(f,x1)].cost);}
function addGuideFloor(x,y){
  var i=guideFloor(x,y),cost=0,on={};if(i>=0)return i;
  var path=walkFloor(Math.round(x),y,GUIDE_RANGE,true).sort(function(a,b){return a.x-b.x;});
  // Wading is half as fast as walking.
  path.forEach(function(q){if(q.on)on[q.on]=true;q.wet=playerWetAt(q.x,q.y);q.cost=cost+=q.wet?4:2;q.soil=Math.abs(q.y-surfaceY(q.x))<=4&&!waterAt(q.x)&&!window.MaxStageLayout.inRock(guideMap.layout,q.x,surfaceY(q.x)-3)&&!window.MaxStageLayout.landing(guideMap.layout,q.x,q.y-18,q.x,q.y-5);});
  return path.length?guideMap.floors.push({path:path,on:on,ways:[]})-1:-1;
}
function addGuideWay(q,x,y,ladder){
  var from=guideMap.floors[guideMap.done],to=addGuideFloor(x,y),dy=Math.abs(y-q.y);
  // In the time a gardener runs one px: a ladder is half as fast, and a high fall takes little longer than a low one.
  if(to>=0&&to!==guideMap.done)from.ways.push({fx:q.x,fy:q.y,x:x,y:y,to:to,ladder:!!ladder,cost:Math.abs(x-q.x)+(ladder?16+dy*1.7:y-q.y>6?8+6*Math.sqrt(dy):dy+(q.y-y>19?80:16))});
}
// A hop the slowest gardener makes, with nothing in its way. Walking off an edge needs no room above the head.
function guideHop(q,x,y){
  var S=window.MaxStageLayout,L=guideMap.layout,rise=q.y-y,off=rise<-6&&Math.abs(x-q.x)<=40*Math.sqrt(-rise/215),top=off?q.y:Math.min(q.y,y)-1,hit;
  if(x!==roomX(x)||S.solid(L,x,y,x,y)||Math.abs(x-L.origin)>GUIDE_RANGE||rise>GUIDE_RISE||Math.abs(x-q.x)>Math.min(28,S.reach(0,rise)-3))return false;
  for(var at=q.x,to;at!==x;at=to){to=at+Math.max(-6,Math.min(6,x-at));hit=S.solid(L,at,top,to,top);if(hit&&hit.wall)return false;}
  return off||jumpRoom(q.x,q.y,Math.max(0,rise));
}
function mapGuideLedge(f,p){
  var path=f.path,best=null;
  if(f.on[p.id]||p.x>path[path.length-1].x+28||p.x+p.w<path[0].x-28)return;
  for(var i=guideSpot(f,p.x-28),last=guideSpot(f,p.x+p.w+28);i<=last;i++){
    var q=path[i],x=Math.max(p.x+2,Math.min(p.x+p.w-2,q.x)),d=Math.abs(x-q.x),own=path[guideSpot(f,x)];
    if(q.y-p.y>GUIDE_RISE||p.y>q.y+6||best&&d>=best.d||p.solid&&d<6&&p.y<q.y||p.y>q.y&&own.y<p.y&&Math.abs(own.x-x)<=2||!guideHop(q,x,p.y))continue; // Nobody drops through the floor they stand on.
    best={q:q,x:x,d:d};
  }
  if(best)addGuideWay(best.q,best.x,p.y);
}
// Where a fall lands, or null through a slot no wider than the feet.
function guideFall(x,y){
  var S=window.MaxStageLayout,L=guideMap.layout,falls=[-2,0,2].map(function(d){var soil=bodyFloorY(x+d,y),ledge=S.landing(L,x+d,y-6,x+d,soil);return ledge?ledge.y:soil;});
  return Math.max.apply(null,falls)-Math.min.apply(null,falls)>12?null:falls[1];
}
function mapGuideEnds(f){
  // A ladder is got on and off at both ends, at every landing it passes and at every wall that ends right beside it.
  (guideMap.layout.ladders||[]).forEach(function(q){
    var stops=[{x:q.x,y:q.bottom},{x:q.x,y:q.top}];
    guideMap.layout.platforms.forEach(function(p){
      var x=p.solid?Math.max(p.x+2,Math.min(p.x+p.w-2,q.x)):q.x;
      if(p.y>q.top&&p.y<q.bottom&&x>=p.x&&x<=p.x+p.w&&Math.abs(x-q.x)<=10&&!window.MaxStageLayout.inRock(guideMap.layout,x,p.y-4))stops.push({x:x,y:p.y});
    });
    stops.forEach(function(a){if(guideFloor(a.x,a.y)===guideMap.done)stops.forEach(function(b){if(b.y!==a.y)addGuideWay({x:q.x,y:a.y},b.x,b.y,true);});});
  });
  [-1,1].forEach(function(side){
    var q=f.path[side<0?0:f.path.length-1],seen=[];
    // Right beside the edge comes last: it only adds a gap too narrow for the wider steps.
    [8,12,16,20,24,28,4].forEach(function(d){
      var x=q.x+side*d,y=bodyFloorY(x,q.y-GUIDE_RISE),ledge=null;if(window.MaxStageLayout.at(guideMap.layout,x,q.y,6))return;
      if(y>q.y-6||q.y-y>GUIDE_RISE){y=bodyFloorY(x,q.y);ledge=window.MaxStageLayout.landing(guideMap.layout,x,q.y+1,x,y);if(ledge&&(x<ledge.x+2||x>ledge.x+ledge.w-2)||guideFall(x,q.y)==null)return;if(ledge)y=ledge.y;}
      if(seen.indexOf(y)>=0||!guideHop(q,x,y))return;
      seen.push(y);addGuideWay(q,x,y);
    });
  });
}
function growGuideMap(){
  var m=guideMap,L=stageLayout(),end=performance.now()+2;
  if(m.layout!==L)m=guideMap={layout:L,floors:[],done:0,ledge:0,here:-1};
  // A ladder is got off at every landing it passes, so there the way goes on from the landing.
  if(P.grounded||P.st==='ladder'&&window.MaxStageLayout.at(L,P.x,P.y,2))m.here=addGuideFloor(P.x,P.y);
  while(m.done<m.floors.length&&performance.now()<=end){
    var f=m.floors[m.done];
    if(m.ledge<L.platforms.length)mapGuideLedge(f,L.platforms[m.ledge++]);
    else{mapGuideEnds(f);m.done++;m.ledge=0;}
  }
}
// The cheapest ways from a spot on one floor to every other, on the guide's map or on one made from it. For each floor
// that is a list: a long one is entered in several places, unless walking along it from another is as quick.
function guideRoutes(at,x,floors){
  var routes=[],open=at>=0?[{at:at,x:x,cost:0,first:null}]:[];floors=floors||guideMap.floors;
  while(open.length){
    for(var next=0,i=1;i<open.length;i++)if(open[i].cost<open[next].cost)next=i;
    var n=open.splice(next,1)[0],f=floors[n.at];if(guideCost(routes,n.at,n.x)<=n.cost)continue;
    (routes[n.at]=routes[n.at]||[]).push(n);
    f.ways.forEach(function(w){
      var cost=n.cost+guideWalk(f,n.x,w.fx)+w.cost;
      if(cost<guideCost(routes,w.to,w.x))open.push({at:w.to,x:w.x,cost:cost,first:n.first||w});
    });
  }
  return routes;
}
// What a spot on that floor costs by those ways.
function guideCost(routes,at,x){
  var least=Infinity;
  (routes[at]||[]).forEach(function(n){least=Math.min(least,n.cost+guideWalk(guideMap.floors[at],n.x,x));});
  return least;
}
function currentRoutes(){
  var m=guideMap;
  if(!m.routes||m.from!==m.here||tSec-m.at>.2||tSec<m.at){m.routes=guideRoutes(m.here,P.x);m.at=tSec;m.from=m.here;}
  return m.routes;
}
// The nearest soil by the ways there are: straight below there may be none, or no way down.
function nearestSoil(){
  var best=null,least=Infinity;
  // A floor without a way to it has no entry in the list of ways.
  if(guideMap.layout===stageLayout())currentRoutes().forEach(function(ways){ways.forEach(function(n){
    var f=guideMap.floors[n.at],from=guideSpot(f,n.x);
    [-1,1].forEach(function(side){
      // With soil on both sides: right at an edge a Tend finds rock or water.
      for(var i=from,q;(q=f.path[i])&&n.cost+Math.abs(q.cost-f.path[from].cost)<least;i+=side)
        if([i-2,i,i+2].every(function(j){return f.path[j]&&f.path[j].soil;})){best=q;least=n.cost+Math.abs(q.cost-f.path[from].cost);return;}
    });
  });});
  return best;
}
function nearestLight(open){
  // The arrow keeps to its light unless another is three times nearer. Ways up and down differ, so it would turn back and forth.
  var kept=guideMap.light,best=open[0],least=Infinity;
  open.forEach(function(q){
    var way=guideWay(q.x,q.y),cost=way?way.cost:1e5+Math.hypot(q.x-P.x,q.y-P.y);if(kept&&kept.x===q.x&&kept.y===q.y)cost/=3;
    if(cost<least){least=cost;best=q;}
  });
  return guideMap.light=best;
}
// How far a spot is and the first step towards it, or null where no way is known.
function guideWay(x,y){
  var L=stageLayout();if(guideMap.layout!==L)return null;
  var soil=bodyFloorY(x,y),ledge=window.MaxStageLayout.landing(L,x,y-1,x,soil),holds=guideHolds(x,ledge?ledge.y:soil),routes=currentRoutes(),way=null;
  routes.forEach(function(list,i){
    var f=guideMap.floors[i];
    if((!way||guideCost(routes,i,x)<way.cost)&&holds(f))list.forEach(function(n){var cost=n.cost+guideWalk(f,n.x,x);if(!way||cost<way.cost)way={cost:cost,first:n.first};});
  });
  return way;
}
// The open boon cards in the picture's own pixels, or null, also where they hang beside it. Otherwise they hang at the
// bottom, or at the top of a low screen.
function boonCards(){
  if(!openChoice())return null;
  var q=perkMenu.getBoundingClientRect(),view=cv.getBoundingClientRect(),s=IW/view.width,left=Math.floor((q.left-view.left)*s);
  return left>=IW?null:{left:left,right:Math.ceil((q.left+q.width-view.left)*s),top:Math.floor((q.top-view.top)*s),bottom:Math.ceil((q.top+q.height-view.top)*s)};
}
// One arrow: on the next step of the way, or at the edge of the screen it lies beyond. Anything alive is pointed at directly,
// and so is the plant from above it while the lights carry the gardener.
function guideArrow(q,top){
  if(!q.target)return null;
  var x=q.target.x,y=q.target.y==null?surfaceY(x):q.target.y,way=q.id==='raid'||q.id==='fight'||q.id==='choice'||q.id==='firefly'&&lightsCarry()&&P.y<y?null:guideWay(x,y),step=q.step||way&&way.first,dir='down',sx,sy;
  var cards=boonCards(),above=cards&&cards.top<IH/2,low=Math.min(IH-20,cards&&!above?cards.top-4:IH);
  // The first row below cards that hang there, and below the label where that had to give way to them.
  function clear(){var at=Math.max(7,Math.min(IW-8,sx));return above&&at>cards.left-7&&at<cards.right+7?cards.bottom+((q.urgent||q.id==='firefly')&&cards.left<q.text.length*6+8?17:4):0;}
  function seen(){sx=Math.round(x-camX);sy=Math.round(y-camY);return sx>=7&&sx<=IW-7&&sy>=Math.max(top,clear())&&sy<=low;}
  if(seen()&&(!step||q.id!=='plant'&&q.id!=='soil'&&q.id!=='summon'&&q.id!=='choice')){
    if(q.mark)return {x:sx-2,y:Math.max(top+15,clear(),sy-q.mark),dir:q.action==='jump'?'up':q.action||'down'};
    // Soil looks much like stone. The shrine marks itself only up close; seen from further away it could be any altar.
    return q.id==='soil'||q.id==='summon'&&(Math.abs(P.x-x)>=44||Math.abs(P.y-y)>=32)?{x:sx-2,y:Math.max(top+15,sy-(q.id==='soil'?14:29)),dir:'down'}:null;
  }
  if(step){
    x=step.x;y=step.y;
    if(step.ladder){
      dir=P.st==='ladder'&&x!==step.fx&&P.y<=y&&P.y>y-12?x<step.fx?'left':'right':y<step.fy?'up':'down';
      x=step.fx;y=(P.st==='ladder'?P.y:step.fy)-14;
    }
  }
  if(!seen())dir=sx<7?'left':sx>IW-7?'right':sy<top?'up':'down';
  return {x:Math.max(5,Math.min(IW-10,sx-2)),y:Math.max(top+15+(worldBanner>0&&secretWord()?13:0),clear(),Math.min(low-8,sy-14)),dir:dir};
}
function outlinedArrow(x,y,dir,ink){
  var edge='#091015';
  drawArrow(x-1,y,dir,edge);drawArrow(x+1,y,dir,edge);
  drawArrow(x,y-1,dir,edge);drawArrow(x,y+1,dir,edge);
  drawArrow(x,y,dir,ink);
}
function defenceMarker(q){
  return q.mark&&(q.id==='raid'||q.id==='roost'||q.id==='patrol'||q.id==='warning');
}
function drawGuideTarget(q,top){
  var a=guideArrow(q,top);
  if(a)(defenceMarker(q)?outlinedArrow:drawArrow)(a.x,a.y+Math.round(Math.sin(tSec*5)*1.5),a.dir,q.ink);
  return a;
}
function drawRouteGuides(){
  if(!runActive||rogueRun.ended||relicRunMode())return;
  var L=stageLayout();
  (L.routes||[]).forEach(function(route){
    if(!route.role)return;
    var q=route.start,x=Math.round(q.x-camX),y=Math.round(q.y-camY);
    if(x<8||x>IW-8||y<18||y>IH+12)return;
    rect(x,y-12,1,12,'#566c60');rect(x-3,y-12,7,3,'#a0b594');
  });
  var E=L.expedition;if(!E)return;
  E.rooms.forEach(function(room,i){
    var q=room.branch;if(!q)return;
    var x=Math.round(q.x-camX),y=Math.round(q.y-camY);
    if(x<4||x>IW-8||y<10||y>IH+8)return;
    var taken=!!seedCollected['exp-cache:'+worldLevel()+':'+i];
    rect(x,y-9,1,9,'#526a61');drawArrow(x-2,y-13,room.secret.x>q.x?'right':'left',taken?'#647967':'#a9c996');
  });
}
// The first row of the label, below the boons.
function guideTop(boonRows){return safeTopArt()+15+Math.max(0,boonRows-1)*11;}
function drawGiftCue(q,top,routed){
  var sx=Math.round(q.target.x-camX),sy=Math.round(q.target.y-camY+Math.sin(tSec*2.5+(q.target.ph||0)));
  if(sx<8||sx>=IW-8||sy<top+14||sy>=IH-18)return;
  // A one-pixel edge keeps the arrow and stacks legible over leaves and snow.
  var x=sx-2,y=sy+7,edge='#091015';
  if(!routed)outlinedArrow(x,y,q.dir,q.ink);
  for(var i=0;i<3;i++){
    x=sx-4+i*3;y=sy-13;
    ctx.fillStyle=edge;ctx.fillRect(x,y-1,2,1);ctx.fillRect(x,y+2,2,1);
    ctx.fillRect(x-1,y,1,2);ctx.fillRect(x+2,y,1,2);
    ctx.fillStyle=i<q.count?q.ink:'#43504d';ctx.fillRect(x,y,2,2);
  }
}
function drawLevelGuide(boonRows){
  guideLabel=null;
  var q=levelGuideObjective();if(!q||warp)return;
  growGuideMap();
  var top=guideTop(boonRows),cards=boonCards();
  var routed=drawGuideTarget(q,top);
  // Keep an actionable defence cue beside the cards where it fits. A
  // narrow gap takes just the gesture, never another row over the fight.
  var text=q.help||q.text,above=cards&&cards.top<IH/2;
  if(above&&q.verb&&cards.left<text.length*6+8)text=q.id==='warning'?q.text:q.verb;
  var beside=above&&q.help&&defenceMarker(q)&&cards.left>=text.length*6+8;
  if(!q.urgent&&(above&&!beside&&q.id!=='firefly'&&q.id!=='choice'||kitTouch&&kitTouch.kit||seedDown()||seedReviveNearby())||climb&&climb.exit||P.st==='float')return;
  if(q.id==='choice'){
    drawGiftCue(q,top,routed);
    if(!q.inspect)return;
  }
  if(!text||q.id==='fight'&&text==='GUARDIAN')return;
  if(q.id==='exit')text=exitStalk()&&stalkInReach(exitStalk())?gardenControl()+' TO CLIMB':'REACH THE STALK';
  if(q.id==='summon'&&gardenWave<FINAL_WAVE&&Math.floor(gardenRaidT)%6<2)text=waveName(gardenWave+1)+' IN '+Math.ceil(gardenRaidT);
  if(q.id==='seed'&&q.target&&q.target.x-camX>=6&&q.target.x-camX<IW-6)drawArrow(Math.round(q.target.x-camX)-2,Math.round(q.target.y-camY)-14,'down',q.ink);
  var cx=IW/2,y=top+2;
  // Beside or below the boon cards where those hang from the top.
  if(cards&&cards.top<y+12){if(cards.left>=text.length*6+8)cx=cards.left/2;else y=cards.bottom+4;}
  var bounds=guideLabel=drawGuideLabel(text,cx,y,q.ink);
  if(worldBanner>0&&!openChoice()&&secretWord())drawGuideLabel(secretWord(),IW/2,bounds.y+bounds.h+5);
  if(q.id==='calling'||q.id==='firefly'){
    var fill=q.id==='calling'?bossEvent.hold:rogueRun.firefly.left/rogueRun.firefly.limit;
    ctx.fillStyle='#45504d';ctx.fillRect(bounds.x,bounds.y+bounds.h,bounds.w,2);
    ctx.fillStyle=q.ink;ctx.fillRect(bounds.x,bounds.y+bounds.h,Math.round(bounds.w*fill),2);
  }
}
