// What a floor shows of those who use it: shadows, dust, flying earth, scorch marks and prints in the snow.
// Only drawing, each device its own. High Tide, Night Relay and the review room keep their plain ground.
function plainGround(){return isolatedRelicMode()||masterMapMode();}
// The first floor in a pixel column at or below y. A ledge ends where its picture ends; feet hold a little beyond.
var floorStrips={};
function columnFloor(x,y,foot){
  var s=floorStrips,all=stageLayout().platforms,floor=bodyFloorY(x,y);
  // The ledges over each strip of sixteen pixels, so that nobody asks all of them.
  if(s.of!==all){
    s=floorStrips={of:all};
    all.forEach(function(p){for(var i=p.x-3>>4;i<=p.x+p.w+3>>4;i++)(s[i]=s[i]||[]).push(p);});
  }
  (s[x>>4]||[]).forEach(function(p){if(p.y>=y&&p.y<floor&&x>=p.x-foot&&x<p.x+p.w+foot)floor=p.y;});
  return floor;
}
// The floor within reach below a point, or null in the air and over water.
function nearFloor(x,y,reach){
  if(plainGround())return null;
  var floor=columnFloor(x,y-4,3),pool=waterAt(x);
  return floor-y>reach||pool&&floor>=pool.level?null:floor;
}
// The floor under a mark, in runs of pixel columns of one height. Ledge ends, high steps and water cut the mark off.
// Floors never move, so the answer for a column is kept.
var floorsSeen=new Map();
function floorRuns(x,w,floor,paint){
  var L=stageLayout(),top=Math.floor(floor)-6,start=0,was=null;
  if(floorsSeen.of!==L.platforms||floorsSeen.size>5000){floorsSeen.clear();floorsSeen.of=L.platforms;}
  for(var i=0;i<=w;i++){
    var key=(x+i-L.origin)*4096+top,f=i<w?floorsSeen.get(key):null;
    if(f===undefined){
      var pool=waterAt(x+i);f=columnFloor(x+i,top,0);
      floorsSeen.set(key,f=f-top>12||pool&&f>=pool.level?null:Math.round(f));
    }
    if(f===was)continue;
    if(was!=null)paint(x+start,i-start,was);
    start=i;was=f;
  }
}

// Marks only darken what is painted there. They go three or four rows deep, because many painted floors begin a little below the line that carries the feet.
var SHADES=['rgba(5,10,26,.52)','rgba(5,10,26,.32)','rgba(5,10,26,.18)','rgba(5,10,26,.09)'];
var FEET={moss:17,'moss-pink':17,ember:19,moon:11,sligo:5};
// A body darkens the floor under it, as wide as its feet; the higher it is, the smaller and fainter. Its middle is shaded twice, its rim once.
function bodyShadow(x,y,w,faint){
  if(x<camX-w||x>camX+IW+w||y<camY-62||y>camY+IH)return;
  var floor=nearFloor(x,y,60);if(floor==null)return;
  var high=Math.max(0,floor-y),shade=SHADES[(high<8?1:high<30?2:3)+faint];if(!shade)return;
  w=Math.max(3,Math.round(w*(1-high/90)));x=Math.round(x)-(w>>1);ctx.fillStyle=shade;
  floorRuns(x,w,floor,function(at,n,y){ctx.fillRect(at-camX,y-camY,n,2);});
  floorRuns(x+1,w-2,floor,function(at,n,y){ctx.fillRect(at-camX,y-camY,n,3);});
}
function drawShadows(){
  gardenPlots.forEach(function(p){if(!p.tideVine&&!p.dead)bodyShadow(p.x,surfaceY(p.x),9+Math.min(8,plantHeight(p)>>3),1);});
  eachCompanion(function(bot){var s=bot.state;if(s.state!=='packed')bodyShadow(s.x,surfaceY(s.x),s.kind==='sentry'?13:[13,23,25,31][s.tier],0);});
  runLoot.forEach(function(q){if(!(q.owner&&coop&&q.owner!==coop.me)&&!(q.choiceGroup&&q.claiming))bodyShadow(q.x,q.y+8,9,1);});
  seedPickups.forEach(function(q){if(!q.sky&&pickupShown(q))bodyShadow(q.x,q.y+2,5,1);});
  bombs.forEach(function(b){bodyShadow(b.x,b.y+2,5,0);});
  floatKrek.forEach(function(k){
    if(isRat(k))bodyShadow(k.x-2.5*k.face,k.y+RAT_FOOT,15,0);
    else if(k.boss)bodyShadow(k.x,k.y+guardianBodyOffset(k.bossId),k.bossId==='hollow-crown'?34:24,0);
    else if(k.kind===11||k.crownGuardKind==='ground')bodyShadow(k.x,k.y+10,21,0);
    else bodyShadow(k.x,k.y+5,9,1);
  });
}

// Dust from a floor has that floor's colours, is thrown to both sides and settles again.
function floorDust(p,x,floor){
  var side=p.x<x?-1:1;
  p.floor=floor;p.ink=groundInk()[parts.length%3?0:1];p.big=parts.length&1;
  p.vx=p.vx*.6+side*(18+Math.abs(p.x-x)*10);p.x+=side*3;p.vy*=.6;
}
var dustN=0;
function kickDust(x,floor,vx,vy,life){
  var n=++dustN*.37;
  parts.push({x:x,y:floor,vx:vx*(.5+h1(n)),vy:vy*(.4+h1(n+.2)),l:life*(.6+h1(n+.4)*.6),m:life,floor:floor,ink:groundInk()[dustN%3?0:1],big:dustN&1});
}
// A puff is a small lump that shrinks to a grain.
function drawDust(p,a){
  var x=Math.round(p.x)-camX,y=Math.round(p.y)-camY-1,size=(p.big?4:3)*a;
  ctx.globalAlpha=a>.4?.8:.5;ctx.fillStyle=p.ink;
  if(size>2.4){ctx.fillRect(x-1,y,3,1);ctx.fillRect(x-(p.big?1:0),y-1,2,1);}
  else ctx.fillRect(x,y,size>1.3?2:1,1);
  ctx.globalAlpha=1;
}
var footing={},footingIn=null,prints=[],SNOWY=[3,11,14];
// What the feet themselves tell: how hard they land, a start, a sharp turn and, in the snow, every step.
function watchFeet(dt){
  if(plainGround())return;
  if(footingIn!==stageLayout()){footingIn=stageLayout();footing={};prints.length=scorches.length=0;}
  var who=[['',P]],snow=SNOWY.indexOf(worldLevel())>=0,next={};
  if(coop)coopMembers().forEach(function(m){if(m.id!==coop.me&&m.draw)who.push([m.id,m.draw]);});
  who.forEach(function(w){
    var p=w[1],was=footing[w[0]]||{},way=p.vx<0?-1:1,fast=Math.abs(p.vx),i,now=next[w[0]]={vy:p.vy,ground:p.grounded,still:fast<10?tSec:was.still,skid:was.skid};
    if(!p.grounded||nearFloor(p.x,p.y,5)==null)return;
    if(!was.ground){
      // The gardener's own landing already throws a little dust.
      for(i=p===P?2:0;i<Math.min(6,(was.vy-45)/45);i++){kickDust(p.x-5,p.y,-46-i*7,-10,.55);kickDust(p.x+5,p.y,46+i*7,-10,.55);}
      if(was.vy>230)shakeCrumbs(p.x,p.y);
      return;
    }
    if(fast>60&&tSec-was.still<.3){now.still=-1;for(i=0;i<3;i++)kickDust(p.x-way*3,p.y,-way*(22+i*8),-20,.4);}
    if(fast>50&&p.face===-way&&!(tSec<was.skid)){now.skid=tSec+.04;kickDust(p.x+way*4,p.y,way*30,-24,.4);}
    if(snow)leavePrint(p.x,p.y,p.vx*dt,6);
  });
  footing=next;
  if(snow)floatKrek.forEach(function(k){if(isRat(k)&&k.ratGrounded)leavePrint(k.x,k.y+RAT_FOOT,k.vx*dt,4);});
}
// One print where a stride ends. Whoever comes by again treads it fresh.
function leavePrint(x,y,moved,stride){
  var step=Math.floor(x/stride);if(step===Math.floor((x-moved)/stride))return;
  var at=step*stride+(h1(step)*2|0),floor=columnFloor(at,y-4,0),old=prints.find(function(q){return q.x===at&&q.y===floor;});
  if(old)old.life=10;else if(Math.abs(floor-y)<4)prints.push({x:at,y:floor,w:1+(step&1),life:10});
  if(prints.length>90)prints.shift();
}
// A hard landing shakes a few crumbs loose from under the ledge. They fall behind its picture, so they come out where its underside is.
function shakeCrumbs(x,y){
  if(y<bodyFloorY(x,y)-8)for(var i=0;i<4;i++){
    var n=++dustN*.53;
    feathers.push({x:x+(h1(n)-.5)*26,y:y+3,vx:(h1(n+.3)-.5)*8,vy:h1(n+.6)*40,heavy:true,earth:true,behind:true,ph:0,c:groundInk()[i%3?1:2],life:4});
  }
}
// Pieces of this floor, thrown up by a blast within an angle. The blast's own number decides them, so every device sees the same.
function throwEarth(b,count,angle){
  for(var i=0;i<count;i++){
    var n=b.id+angle+i*.17,a=-Math.PI*(.5+(h1(n)-.5)*angle),sp=60+h1(n+.05)*90;
    feathers.push({x:b.x,y:b.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,heavy:true,earth:true,big:i%3===0,ph:0,c:groundInk()[h1(n+.1)<.5?2:1],life:4});
  }
  if(feathers.length>260)feathers.splice(0,feathers.length-260);
}
// A blast close above any floor burns it, and what it tears out there rains back around the crater.
function burnFloor(b,w,seed){
  var floor=nearFloor(b.x,b.y,16),court=crownSceneCourt();if(floor==null)return;
  throwEarth(b,6,.3);
  // The king's court and its pillars keep their stone.
  if(court&&b.x>court.left-55&&b.x<court.right+55)return;
  scorches.push({x:Math.round(b.x),y:floor,w:Math.round(w),life:35,seed:seed});if(scorches.length>12)scorches.shift();
}
// The host's blasts bring no earth and no scorch mark with them, so a guest makes both.
var blastsSeen=[];
function guestBlasts(){
  if(coopGuest()&&!plainGround())booms.forEach(function(b){
    if(!b.radius||b.t>.4||b.sligo||b.wet||blastsSeen.indexOf(b.id)>=0)return;
    throwEarth(b,8+Math.round(b.charge*4),.8);burnFloor(b,8+h1(b.id)*4,h1(b.id+.5)*50);
  });
  blastsSeen=booms.map(function(b){return b.id;});
}
// Prints and scorch marks lie on the floors, under everybody.
function drawMarks(){
  if(plainGround())return;
  scorches.forEach(function(s){
    if(s.x+s.w<camX||s.x-s.w>camX+IW||s.y<camY-9||s.y>camY+IH+9)return;
    floorRuns(s.x-s.w,s.w*2+1,s.y,function(at,n,y){
      for(;n--;at++){
        var k=at-s.x,e=1-Math.abs(k)/(s.w+1);if(h1(s.seed+k*1.7)>e*2*Math.min(1,s.life/8))continue;
        ctx.fillStyle=e>.5?'rgba(10,9,8,.66)':'rgba(10,9,8,.42)';ctx.fillRect(at-camX,y-camY,1,1+(e>.2)+(e>.4)+(e>.7));
      }
    });
  });
  prints.forEach(function(q){
    if(q.x<camX-2||q.x>camX+IW)return;
    ctx.fillStyle=SHADES[q.life>6?0:q.life>3?1:2];ctx.fillRect(q.x-camX,Math.round(q.y)-camY-1,q.life>3?q.w:1,4);
  });
}
