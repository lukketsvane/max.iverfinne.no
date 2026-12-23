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
var guideLabelQueue=[],guideCollecting=false;
function beginGuideLabels(){guideLabelQueue=[];guideCollecting=true;}
function flushGuideLabels(){
  guideCollecting=false;
  var labels=guideLabelQueue;guideLabelQueue=[];
  labels.forEach(function(q){drawGuideLabel(q.text,q.cx,q.y,q.ink);});
}
function drawGuideLabel(text,cx,y,ink){
  var lines=guideLines(text,IW-8),width=lines.reduce(function(w,line){return Math.max(w,line.length*6-1);},0);
  cx=Math.round(Math.max(width/2+4,Math.min(IW-width/2-4,cx)));y=Math.round(y);
  var bounds={x:Math.round(cx-width/2)-3,y:y-2,w:width+6,h:lines.length*9+2};
  if(guideCollecting){guideLabelQueue.push({text:text,cx:cx,y:y,ink:ink});return bounds;}
  ctx.fillStyle='rgba(5,12,15,.86)';ctx.fillRect(Math.round(cx-width/2)-3,y-2,width+6,lines.length*9+2);
  lines.forEach(function(line,i){drawBossWord(line,cx,y+i*9,1);});
  if(ink){ctx.fillStyle=ink;ctx.fillRect(bounds.x,bounds.y+bounds.h-1,bounds.w,1);}
  return bounds;
}
function drawGuideStack(texts,cx,bottom){
  var total=texts.reduce(function(h,text){return h+guideLines(text,IW-8).length*9+4;},0),cursor=bottom-total;
  return texts.map(function(text){var bounds=drawGuideLabel(text,cx,cursor+2);cursor+=bounds.h+2;return bounds;});
}
function gardenControl(){
  if(lastPad&&performance.now()-padUsedAt<20000)return pad.single?'TEND':'DOWN';
  return window.navigator&&window.navigator.maxTouchPoints?'DRAG DOWN':'SPACE';
}
function rewardGuideObjective(){
  var mine=coop&&coop.members[coop.me],owner=coop?coop.me:'',traits=mine?mine.traits:rogueRun.traits;
  var choices=runLoot.filter(function(item){return item.choiceGroup&&!item.claiming&&item.choiceWorld===worldLevel()&&item.choiceWave>0&&item.choiceWave<=gardenWave&&(item.owner||'')===owner;});
  if(!choices.length)return null;
  var nearest=choices.reduce(function(best,item){return !best||Math.hypot(item.x-P.x,item.y-(P.y-12))<Math.hypot(best.x-P.x,best.y-(P.y-12))?item:best;},null);
  var count=Math.max(0,(traits&&traits[nearest.type])|0),ready=nearest.choiceArmed!==false;
  return {id:'choice',text:ready?'JUMP':'LAND',ready:ready,count:Math.min(3,count),ink:{feathers:'#ddd7a0',embers:'#df9565',dew:'#91c9dc'}[nearest.type],target:nearest};
}
function seedObjective(){
  var seed=seedPickups.reduce(function(best,q){return !best||Math.abs(q.x-P.x)<Math.abs(best.x-P.x)?q:best;},null);
  return {id:'seed',text:'PICK UP A SEED',ink:'#ddd7a0',target:seed};
}
function waterObjective(plant,control){
  return {id:'water',text:Math.abs(plant.x-P.x)<18?control+' TO WATER':'WATER YOUR PLANT',ink:'#91c9dc',target:plant};
}
// After the last wave: a living plant in the shrine's court, then the call.
function shrineObjective(control){
  var e=bossEvent,plant=gardenPlots.find(function(p){return guardianCourtPlant(p,e);});
  if(!plant&&!gardenSeeds)return seedObjective();
  if(!plant)return {id:'plant',text:P.x>=e.courtLeft+8&&P.x<=e.courtRight-8&&Math.abs(P.y-e.courtY)<16?control+' TO PLANT':'PLANT BY THE SHRINE',ink:'#a7c68c',target:{x:e.courtX,y:e.courtY}};
  if(!guardianGardenPlant())return waterObjective(plant,control);
  if(runEncounters.some(function(q){return q.active&&!q.done;}))return {id:'trial',text:'FINISH THE TRIAL',ink:'#a0c9c5',target:null};
  return {id:'summon',text:Math.abs(P.x-e.x)<=16&&Math.abs(P.y-e.y)<=6?control+' / BOSS':'GO TO THE SHRINE',ink:'#dfba73',target:{x:e.x,y:e.y}};
}
function gardenObjective(){
  var plant=nearestGardenPlot(P.x),near=plant&&Math.abs(plant.x-P.x)<18,control=gardenControl();
  var shrine=bossEvent&&bossEvent.status==='ready',last=shrine&&gardenWave>=FINAL_WAVE;
  if(gardenRaidActive){
    var raid=floatKrek.filter(function(k){return k.raid&&k.hp>0;}).sort(function(a,b){return Math.abs(a.x-P.x)-Math.abs(b.x-P.x);});
    return {id:'raid',text:'WAVE '+gardenWave+' / '+FINAL_WAVE+'   '+(rogueRun.raidRemaining+raid.length)+' LEFT',ink:'#df9565',target:raid[0]};
  }
  if(!plant&&!last)return gardenSeeds?{id:'plant',text:control+' TO PLANT',ink:'#a7c68c'}:seedObjective();
  var time=Math.ceil(gardenRaidT);
  if(gardenWave&&bossEvent&&bossEvent.status==='calling')return {id:'calling',text:gardenBossSpec(worldLevel()).name,ink:'#f5d25a',target:bossEvent};
  var f=rogueRun.firefly;
  if(f)return {id:'firefly',text:(f.step===f.count-1?'BRING IT HOME':f.step===f.count-2?'JUMP FOR IT':'CATCH THE LIGHT')+'  '+(f.step+1)+'/'+f.count,ink:f.left<2?'#ffae71':'#f5d25a',target:f};
  var choice=rewardGuideObjective();
  if(choice&&(gardenWave===FINAL_WAVE||time>3)&&Math.floor(tSec)%6<3)return choice;
  if(last)return shrineObjective(control);
  if(gardenWave<FINAL_WAVE&&time<=3&&plant.growth>.12)return {id:'warning',text:'WAVE '+(gardenWave+1)+' IN '+time,ink:'#df9565',target:plant};
  if(!shrine&&gardenWave&&(plant.growth>.12||gardenWave>=FINAL_WAVE)){
    var call=control==='DRAG DOWN'?'DRAG DOWN + HOLD':'HOLD '+control;
    return {id:'summon',text:near?call+' / BOSS':'BACK TO PLANT',ink:'#dfba73',target:plant};
  }
  if(plant.moisture<.5||plant.growth<=.12)return waterObjective(plant,control);
  return {id:'prepare',text:'WAVE '+(gardenWave+1)+' IN '+time,ink:'#a7c68c',target:plant};
}
function levelGuideObjective(){
  if(!runActive||rogueRun.ended||relicRunMode())return null;
  var world=worldLevel(),exit=exitStalk();
  if(rogueRun.clearedWorld===world)return {id:'exit',text:'CLIMB',ink:'#ddd7a0',target:exit?{x:exit.x,y:surfaceY(exit.x)}:null,label:'EXIT'};
  var e=bossEvent;if(!e||e.stage!==world||e.status!=='active')return gardenObjective();
  var boss=floatKrek.find(function(k){return k.bossId==='hollow-crown'&&k.guardianStage===world&&k.hp>0;}),text='GUARDIAN',target={x:e.courtX,y:e.courtY},label='GUARDIAN';
  if(e.plantId)target=liveBoss()||target;
  if(boss){
    var phase=boss.crownStage||boss.phase||1,nodes=(boss.nodes||[]).filter(function(n){return n.hp>0;});
    text=phase===2?'BREAK SEALS':phase===3?'CROWN':phase===4&&nodes.length?'BREAK CORES':'CROWN';
    if(phase===2&&nodes.length){nodes.sort(function(a,b){return Math.abs(a.x-P.x)-Math.abs(b.x-P.x);});target={x:nodes[0].x,y:nodes[0].y};label='SEAL';}
    else target={x:boss.x,y:boss.y};
  }
  return {id:'fight',text:text,ink:'#dfba73',target:target,label:label};
}
function drawGuideTarget(q,top){
  if(!q.target||q.id==='exit')return; // The existing exit arrow follows the physical stalk.
  var sx=q.target.x-camX,sy=q.target.y-camY;
  if(sx>=7&&sx<=IW-7&&sy>=top&&sy<=IH-20)return;
  var x=Math.round(Math.max(5,Math.min(IW-10,sx))),y=Math.round(Math.max(top+12,Math.min(IH-28,sy-12)));
  var dir=sx<7?'left':sx>IW-7?'right':sy<top?'up':'down';
  drawArrow(x,y,dir,q.ink);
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
function drawLevelGuide(boonCount){
  var q=levelGuideObjective();if(!q||warp)return;
  var rows=Math.ceil(boonCount/8),top=safeTopArt()+15+Math.max(0,rows-1)*11;
  if(q.id==='summon'&&stageLayout().master&&Math.floor(tSec)%6<2){
    var prize=runLoot.find(function(item){return !item.choiceGroup&&(!item.owner||coop&&item.owner===coop.me)&&offersFireflies(item);});
    if(prize)q={id:'prize',text:'3 LIGHTS FOR A SHIELD',target:prize,ink:'#f5d25a'};
  }
  drawGuideTarget(q,top);
  if(rogueRun.choice||kitTouch&&kitTouch.kit||climb&&climb.exit||P.st==='float'||seedDown()||seedReviveNearby())return;
  if(q.id==='choice'){
    var sx=Math.round(q.target.x-camX),sy=Math.round(q.target.y-camY+Math.sin(tSec*2.5+(q.target.ph||0)));
    if(sx>=8&&sx<IW-8&&sy>=top+12&&sy<IH-18){
      drawArrow(sx-2,sy+9,q.ready?'up':'down',q.ink);
      for(var pip=0;pip<3;pip++){ctx.fillStyle=pip<q.count?q.ink:'#43504d';ctx.fillRect(sx-4+pip*3,sy-9,2,2);}
    }
    return;
  }
  var text=q.text;
  if(q.id==='fight'){
    if(bossSeen.t<=0||!q.target.bossName)return;
    text=q.target.bossName;
  }
  if(q.id==='exit')text=stalkAt(P.x,P.y-4,9)?gardenControl()+' TO CLIMB':'REACH THE STALK';
  if(q.id==='summon'&&gardenWave<FINAL_WAVE&&Math.floor(gardenRaidT)%6<2)text='NEXT WAVE IN '+Math.ceil(gardenRaidT);
  if((q.id==='seed'||q.id==='prize'||q.id==='choice')&&q.target&&q.target.x-camX>=6&&q.target.x-camX<IW-6)drawArrow(Math.round(q.target.x-camX)-2,Math.round(q.target.y-camY)-14,'down',q.ink);
  var bounds=drawGuideLabel(text,IW/2,top+2,q.ink);
  if(worldBanner>0&&secretWord())drawGuideLabel(secretWord(),IW/2,bounds.y+bounds.h+5);
  if(q.id==='calling'||q.id==='firefly'){
    var fill=q.id==='calling'?bossEvent.hold:rogueRun.firefly.left/rogueRun.firefly.limit;
    ctx.fillStyle='#45504d';ctx.fillRect(bounds.x,bounds.y+bounds.h,bounds.w,2);
    ctx.fillStyle=q.ink;ctx.fillRect(bounds.x,bounds.y+bounds.h,Math.round(bounds.w*fill),2);
  }
}
