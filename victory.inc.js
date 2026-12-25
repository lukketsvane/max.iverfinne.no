// The climax of a garden: its guardian falls apart, what it took flows back into the exit plant, the plant shoots up
// through the galleries and every floor around it comes into bloom. Only drawing: the plant can be climbed at once.
// All of it follows from the moment the plant rose (p.risen), so friends see the same and latecomers find the garden in flower.
var RISE_WAIT=.7,risen={},fell=null,brokenBits=0,bloomBeds=new Map();
function stalkAge(p){return Number.isFinite(p.risen)?tSec-p.risen:99;}
// How much of the plant stands by now. It never shrinks and always reaches above whoever climbs it.
function stalkRise(p){
  var t=stalkAge(p)-RISE_WAIT,h=(p.rose||0)+(t>0?40*t+90*t*t:0);if(t>2.5)return Infinity;
  if(risen.id===p.id&&risen.at===p.risen)h=Math.max(h,risen.h);
  shownGardeners().forEach(function(who){var a=who.p;if(a.st==='climb'&&Math.abs(a.x-p.x)<14)h=Math.max(h,surfaceY(p.x)-a.y+26);});
  return h;
}
function risingTip(){var p=exitStalk(),h=p?stalkRise(p):Infinity;return h<Infinity&&stalkAge(p)>RISE_WAIT?{x:p.x,y:surfaceY(p.x)-h}:null;}
// The boon cards wait for that: on a low screen they would hang in front of it. A roaming guardian brings neither.
// New ones also let a gift go first that can start a chase, from the fall of a wave's last pest up to eight seconds before the
// next wave, and then the chase. Without a grown plant the pause stands still, so nothing presses and nobody waits.
var cardRound=0;
function openChoice(){var t=fell&&!fell.roaming?tSec-fell.at:9;return t>=0&&t<2.4||rogueRun.choiceRound!==cardRound&&giftsFirst()?null:rogueRun.choice;}
function giftsFirst(){
  if(rogueRun.firefly)return true;
  if(gardenWave>=FINAL_WAVE||!gardenPlots.some(function(p){return !p.dead&&p.growth>.12;}))return false;
  if(gardenRaidActive)return !gardenBossSpawned&&!rogueRun.raidRemaining&&!floatKrek.some(function(k){return k.raid&&k.hp>0;});
  return gardenRaidT>=8&&runLoot.some(function(q){return (q.owner||'')===(coop?coop.me:'')&&offersFireflies(q);});
}
// Cards that have been shown stay. A new run counts from the start.
function showCards(){
  var cards=openChoice()?'':'hidden';if(!cards||rogueRun.choiceRound<cardRound)cardRound=rogueRun.choiceRound;
  if(perkMenu.style.visibility!==cards){perkMenu.style.visibility=cards;cardsAt=performance.now();}
}
// Earth flies at its foot, every floor it breaks through crumbles, and petals drift down from its tip.
function updateRise(){
  showCards();
  var p=exitStalk();if(!p)return;
  var foot=surfaceY(p.x),h=stalkRise(p),old=risen.id===p.id&&risen.at===p.risen,was=old?risen.h:h<Infinity?p.rose||0:h;
  risen={id:p.id,at:p.risen,h:h};if(was>=h)return;
  if(was<=(p.rose||0)){breakGround(p.x,foot,14,70);chime([523,659,784,1047],.11,.05,'run:rise',Math.abs(p.x-P.x));}
  stageLayout().platforms.forEach(function(q){
    var up=foot-q.y;if(p.x>q.x&&p.x<q.x+q.w&&up>was&&up<=h&&q.y>camY-30)breakGround(p.x,q.y,8,30);
  });
  for(var y=foot-Math.floor(was/9)*9-9;foot-y<=h&&y>camY-12;y-=9)feathers.push({x:p.x+(h1(y)-.5)*12,y:y,vx:(h1(y+.4)-.5)*50,vy:-14,ph:h1(y+.7)*6,c:PETALS[gardenFigForm(p).fi][y&1],life:3+h1(y+.2)*3});
}
function breakGround(x,y,count,speed){
  for(var i=0;i<count;i++){
    var n=++brokenBits*.61,a=(h1(n)-.5)*2.2;
    feathers.push({x:x+a*5,y:y-2,vx:a*speed*.5,vy:-speed*(.5+h1(n+.3)),heavy:true,big:i%3===0,ph:0,c:groundInk()[i%3],life:4});
  }
  placeCue(floorStuff(x,y),x,y,2.4);
}
// Pieces of its body fly off from where they sat, and the heap that is left lies there for a moment and crumbles.
function guardianFalls(k){
  if(!k.boss||k.finalBoss!==false||relicRunMode()||masterMapMode())return;
  var art=window.MaxNativeArt,left=art&&art.remains?art.remains(k,30):{grains:[]},foot=k.y+(left.foot||0);
  k.floor=Math.max(foot,floorUnder(k.x,k.y));fell={x:k.x,y:foot,floor:k.floor,at:tSec,roaming:!!k.overstay,heap:left.heap,after:left.after,gone:0};
  left.grains.forEach(function(q,i){feathers.push({x:k.x+q.x,y:foot+q.y,vx:q.x*(4+h1(i*1.3)*7),vy:-30-h1(i*2.9)*90,heavy:true,big:i%2===0,ph:0,c:q.c,life:4});});
  if(Math.abs(k.x-P.x)<200)shake=Math.max(shake,3);
}
function drawHeap(){
  var q=fell&&fell.heap,t=q?tSec-fell.at:0,n;if(!q||t<fell.after||t>fell.after+1.6)return;
  for(;fell.gone<16&&fell.gone<(t-fell.after-.5)*16;fell.gone++)for(n=0;n<q.w*q.h;n++)if(LIGHT_DITHER[(n/q.w&3)*4+(n%q.w&3)]===fell.gone)q.g.clearRect(n%q.w,n/q.w|0,1,1);
  ctx.drawImage(q.canvas,Math.round(fell.x-camX)+q.x,Math.round(Math.min(fell.floor,fell.y+190*t*t)-camY)+q.y);
}
// What the guardian took from the garden streams back into the plant.
function drawReturn(){
  var p=exitStalk(),t=fell?tSec-fell.at:9;if(!p||t>1.3||Math.abs(p.risen-fell.at)>.5)return;
  for(var i=0;i<26;i++){
    var s=(t-.12-h1(i*3.7)*.35)/(.42+.2*h1(i*1.9));if(s<0||s>1)continue;
    for(var j=0;j<4;j++){
      var q=s-j*.035;if(q<0)break;
      var e=q*q*(3-2*q),x=fell.x+(p.x-fell.x)*e+Math.sin(i*2.4)*13*(1-q),y=fell.y-8+(surfaceY(p.x)-6-h1(i*5.1)*24-fell.y)*e-Math.sin(q*3.14)*(14+h1(i*2.3)*30)+Math.cos(i*2.4)*9*(1-q);
      ctx.fillStyle=j?'rgba(202,226,132,'+(.7-j*.18).toFixed(2)+')':'#fbffd8';ctx.fillRect(Math.round(x-camX),Math.round(y-camY),j?1:2,j?1:2);
    }
  }
}
// Petals in the colours of each family of plants, light and full.
var PETALS=[['#a9c8ff','#4f86e4'],['#9fd2e4','#5b79f0'],['#f6d6c6','#dfa58f'],['#e09ae4','#b34bb9'],['#ece4a0','#bdb254'],['#b2f4c8','#52ad82'],['#b4e8f2','#58b1cc'],['#e2f094','#a3bf59'],['#e4deff','#a99af0'],['#f6b0ab','#db7672'],['#fb9c90','#d2323f']];
var FLOWERS=[
  ['.0.','010','.0.','.3.','.4.','34.','.3.'],
  ['.00.','0110','.22.','..3.','.43.','..34','..3.'],
  ['0.0','121','.0.','.3.','.34'],
  ['1....','3..0.','3.33.','.343.','.434.'],
  ['..0..','.010.','.112.','..3..','.43..','..34.','.43..','..3..'],
  ['3..3.','.33.4','.434.'],
  ['.0.0.','00500','.151.','..3..','..3..','.43..','..34.','..3..','..3..'],
  ['.333.','3...0','3..00','3..01','34...','3....','34...','3....'],
  ['.0.0.','01.10','.3.3.','..3..','..3..','.434.']
];
function flowerArt(fi,kind){
  var key=fi*FLOWERS.length+kind,rows=FLOWERS[kind],sheet=flowerArt[key];if(sheet)return sheet;
  var ink=PETALS[fi].concat('#f7efc0','#4f8a45','#2f5f3a','#f2cf57'),g;
  sheet=flowerArt[key]=document.createElement('canvas');sheet.width=rows[0].length;sheet.height=rows.length;g=sheet.getContext('2d');
  rows.forEach(function(row,y){for(var x=0;x<row.length;x++)if(row[x]!=='.'){g.fillStyle=ink[+row[x]];g.fillRect(x,y,1,1);}});
  return sheet;
}
// Sixty-four pixels of one floor: where its flowers stand and how long after the plant each comes up.
function bloomBed(floor,strip,x0,x1,yAt,p,foot){
  var key=floor*4096+(strip&4095),bed=bloomBeds.get(key),L=stageLayout();if(bed)return bed;
  bed=[];bloomBeds.set(key,bed);
  for(var s=Math.floor(strip*64/7);s*7<strip*64+64;s++){
    var n=h1(s*1.7+floor*3.1),x=s*7+(h1(s*2.3+floor)*5|0);if(n>Math.max(.5,.95-Math.abs(x-p.x)/300)||x<strip*64||x>=strip*64+64||x<x0||x>x1)continue;
    var y=yAt(x),pool=waterAt(x);if(pool&&y>=pool.level||window.MaxStageLayout.inRock(L,x,y-3)||Math.abs(floorUnder(x,y-3)-y)>1)continue;
    bed.push({x:x,y:Math.round(y),kind:h1(s*4.9+floor*1.3)*FLOWERS.length|0,late:Math.hypot(x-p.x,y-foot)/170+h1(s*6.1)*.3});
  }
  return bed;
}
function drawBlooms(){
  var p=exitStalk();if(!p||masterMapMode())return;
  var age=stalkAge(p)-RISE_WAIT,L=stageLayout(),foot=surfaceY(p.x),fi=gardenFigForm(p).fi,left=Math.round(camX)-6,right=left+IW+12;if(age<=0)return;
  if(bloomBeds.of!==L.platforms||bloomBeds.by!==p.id){bloomBeds.clear();bloomBeds.of=L.platforms;bloomBeds.by=p.id;}
  function grow(floor,x0,x1,yAt){
    for(var strip=Math.floor(Math.max(x0,left)/64);strip*64<=Math.min(x1,right);strip++)bloomBed(floor,strip,x0,x1,yAt,p,foot).forEach(function(f){
      var open=(age-f.late)/.35,sx=f.x-Math.round(camX),sy=f.y-Math.round(camY);if(open<=0||sx<-4||sx>IW+4||sy<0||sy>IH+9)return;
      var art=flowerArt(fi,f.kind),rows=Math.min(art.height,Math.ceil(open*art.height));ctx.drawImage(art,0,0,art.width,rows,sx-(art.width>>1),sy-rows+1,art.width,rows);
    });
  }
  grow(0,-1e9,1e9,surfaceY);
  L.platforms.forEach(function(q,i){if(q.y>camY-2&&q.y<camY+IH+9)grow(i+1,q.x+3,q.x+q.w-3,function(){return q.y;});});
}
