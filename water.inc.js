// Ponds and painted pools mirror what stands above them and ring where something moves in them. Whoever climbs out drips
// and leaves wet prints. Only drawing: every device works it out from the bodies it already shows.
var WATER_DEEP=26,waterFaces=new WeakMap(),waterSheets=[],waterSlots=[],waterRest=false,waterBody=null;
var waterRings=[],waterDrops=[],wetPrints=[],waders=[],waterBombs=[],waterSelf={},waterSeed=0,waterWorld=0,waterCount=0;
// Painted rooms show their water themselves: its colours from deep to light, a lit colour of the same picture, and how far
// from the level of each pool its mirror begins.
var WATER_PAINT={
  5:[['#0c1f23','#23373e','#1e2c2d'],'#48a85f',-2],9:[['#01324c','#184b5b','#257075'],'#48c2b8',0,0],
  10:[['#171e1d','#202629','#312d28','#48443a','#433c2f'],'#677fb4',0,11],13:[['#052332','#083e51','#275564','#143135','#0a1919'],'#56af81',-5],
  17:[['#4d6b91','#5e7695','#698eb9','#4c5773'],'#f3efe8',-4],18:[['#263034','#263034'],'#c3c179',0],19:[['#1b273c','#263b4e','#385d50'],'#8186af',-2]};
function waterRoll(){return h1(++waterCount*1.7);}
function inkOf(hex){return [1,3,5].map(function(i){return parseInt(hex.slice(i,i+2),16);});}
function inkMix(a,b,k,dim){return 'rgb('+a.map(function(v,i){return Math.round((v*(1-k)+b[i]*k)*(dim||1));}).join(',')+')';}
function waterCanvas(w,h,read){
  var canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  var g=canvas.getContext('2d',{willReadFrequently:!!read});g.imageSmoothingEnabled=false;return {canvas:canvas,g:g,w:w};
}
// Neighbours of the same value go in one piece: draw(first, how many, value).
function waterRuns(n,value,draw){for(var k=0,to,v;k<n;k=to){v=value(k);for(to=k+1;to<n&&value(to)===v;to++);draw(k,to-k,v);}}
// Flat dashes of uneven length in a tile: the farther down, the more of a mirror image gives way to plain water.
var waterDashes=(function(){
  var D=WATER_DEEP,tile=waterCanvas(128,D),k,x,o,from;
  for(k=0;k<D;k++)for(x=from=h1(k)*6|0;x<from+128;x+=o){
    o=Math.min(from+128-x,2+(h2(k*1.7,x)*7|0));if(h2(x,k*2.3)<1.15-(k-3)/(D-5)){tile.g.fillRect(x,k,o,1);if(x+o>128)tile.g.fillRect(x-128,k,o,1);}
  }
  return tile.canvas;
})();
// Shape and colours of one water: a pond is a bowl in the soil, a pool is where the painting has the colours of water.
function waterFace(p){
  var f=waterFaces.get(p);if(f)return f;
  var L=stageLayout(),paint=p.scene&&WATER_PAINT[worldLevel()],D=WATER_DEEP,x0=Math.ceil(p.cx-p.hw)-(paint?8:0),w=Math.floor(p.cx+p.hw)-x0+(paint?9:1),x,k,o;
  if(paint&&!ready(L.art.img))return null;
  var line=Math.round(p.level)+(paint?paint[2+L.pools.indexOf(p)]:0),shape=waterCanvas(w,D,paint),fade=waterCanvas(w,D);
  f={x:x0,w:w,line:line,edge:Math.max(line,Math.round(p.level)),from:x0,to:x0+w-1,flat:paint&&p.depth<24,shape:shape.canvas,fade:fade.canvas,body:null};
  if(paint){
    f.deep=paint[0][0];f.tint=paint[0][1];f.shine=paint[1];f.top=inkMix(inkOf(f.tint),inkOf(f.shine),.5);
    shape.g.drawImage(L.art.img,L.art.x-x0,L.art.y-line-1);
    var px=shape.g.getImageData(0,0,w,D),q=new Int32Array(px.data.buffer),inks=paint[0].map(function(h){var c=inkOf(h);return 255<<24|c[2]<<16|c[1]<<8|c[0];});
    for(o=0;o<q.length;o++)if(inks.indexOf(q[o])<0)q[o]=0;
    shape.g.putImageData(px,0,0);
    if(f.flat){
      // A pool can reach a little under painted rocks, and in front of those nobody is in the water.
      k=Math.max(f.edge,Math.round(p.level+p.depth)-12)-line;
      var wet=function(x){for(var n=0,i=0;i<72;i++)if(q[(k+(i>>3))*w+x-x0-4+(i&7)])n++;return n>20;};
      f.from+=4;f.to-=4;while(f.from<f.to&&!wet(f.from))f.from++;while(f.from<f.to&&!wet(f.to))f.to--;
    }
  }else{
    var ink=groundInk().map(inkOf),night=[10,34,62],body=waterCanvas(w,Math.ceil(p.depth)+2);f.body=body.canvas;
    if(worldLevel()===RUN_STAGES){f.deep=WATER.deep;f.tint=WATER.body;f.shine=WATER.shine;f.top=WATER.top;}
    else{f.deep=inkMix(ink[2],night,.6,.44);f.tint=inkMix(ink[2],night,.6,.7);f.shine=inkMix(ink[0],[150,180,200],.6,.75);f.top=inkMix(ink[1],[70,96,120],.65,.85);}
    body.g.fillStyle=f.deep;
    waterRuns(w,function(x){return Math.round(surfaceY(x0+x))-line;},function(x,n,bed){body.g.fillRect(x,0,n,bed);shape.g.fillRect(x,0,n,bed-1);});
    body.g.globalCompositeOperation='source-atop';body.g.fillStyle=f.tint;
    for(x=0;x<w;x+=4)body.g.fillRect(x,0,4,3+(h2(x,line)*3|0));
  }
  // A pond is shallow: the image thins out sooner there and lets the dark below show.
  for(x=0;x<w;x+=128)fade.g.drawImage(waterDashes,x,paint?0:-6);
  fade.g.globalCompositeOperation='source-in';fade.g.fillStyle=f.tint;fade.g.fillRect(0,0,w,D);
  fade.g.globalCompositeOperation='destination-in';fade.g.drawImage(shape.canvas,0,0);
  waterFaces.set(p,f);return f;
}
// The row where a body with its feet at x, y meets the water of p, or null where it stands clear of it. The flat painted
// pools are seen from higher up and reach toward the viewer: whoever stands in them shows from the waist up.
function waterRow(p,x,y){
  var f=p&&waterFace(p);if(!f||y<=f.edge+1||x<f.from||x>f.to)return null;
  return f.flat?Math.max(f.edge,Math.round(y)-12):f.edge;
}
function watersInView(fn){
  function near(p){if(p.cx+p.hw>camX-40&&p.cx-p.hw<camX+IW+40)fn(p);}
  pondsInView(near);var L=stageLayout();if(L.scene)L.pools.forEach(near);
}
// What lies on each water in view: the mirror image, glints and rings. It is put together from every other finished picture,
// with lamps, bodies and blasts in it, and lies on the water in the next two.
function mirrorWater(t){
  var D=WATER_DEEP;if(waterRest=!waterRest)return;waterSlots=[];
  watersInView(function(p){
    var f=waterFace(p),at=waterSlots.length,left=f&&f.x-camX,line=f&&f.line-1-camY,rows=Math.min(D,line),rings,S,g,i,turn;if(!f||line>IH||line<-D||at>2)return;
    // As large as the game's own canvas: a browser may keep small ones in other memory, and copying across is slow.
    S=waterSheets[at];if(!S||S.w!==IW)S=waterSheets[at]=waterCanvas(IW,IH);
    g=S.g;g.clearRect(0,0,IW,D);rings=waterRings.filter(function(q){return q.p===p;});
    if(rows>0&&worldLevel()!==RUN_STAGES){
      g.drawImage(f.fade,0,0,f.w,rows,left,0,f.w,rows);g.globalCompositeOperation='source-atop';
      // Turned over, so that the row right above the crests comes first.
      g.setTransform(1,0,0,-1,0,line);
      waterRuns(rows,function(k){return Math.round((Math.sin(t*1.25+k*.6)+.5*Math.sin(t*.7-k*.9))*Math.min(1.5,k/7));},function(k,n,dx){
        g.globalAlpha=k<7?.55:k<14?.42:.3;g.drawImage(ctx.canvas,0,line-k-n,IW,n,dx,line-k-n,IW,n);
      });
      g.setTransform(1,0,0,1,0,0);
      // Here and there a wave catches the light for a moment.
      g.globalAlpha=1;g.fillStyle=f.shine;
      for(i=0;i<f.w/24;i++){turn=t*.5+h1(i*7.3);if(turn%1<.35)g.fillRect(left+Math.round(h2(i,Math.floor(turn))*f.w)-2,1+i%4,Math.round(Math.sin(turn%1*9)*4),1);}
      // Rings break the mirror.
      g.globalCompositeOperation='destination-out';rings.forEach(function(q){waterRing(g,q,f,1);});g.globalCompositeOperation='source-over';
    }
    if(rings.length){
      rings.forEach(function(q){g.fillStyle=q.r>10&&q.t<q.life*.4?f.shine:f.top;waterRing(g,q,f,0);});
      g.globalCompositeOperation='destination-in';g.drawImage(f.shape,left,0);g.globalCompositeOperation='source-over';
    }
    waterSlots.push({p:p,x:camX,canvas:S.canvas});
  });
}
function drawSurface(p,f){
  waterSlots.forEach(function(s){if(s.p===p)ctx.drawImage(s.canvas,0,0,IW,WATER_DEEP,s.x-camX,f.line+1-camY,IW,WATER_DEEP);});
  waders.forEach(function(b){
    if(b.p!==p||!b.bow)return;
    var x=Math.round(b.x)-camX,y=b.row-camY;ctx.fillStyle=f.shine;ctx.fillRect(x+(b.bow>0?4:-8),y,5,1);ctx.fillRect(x+(b.bow>0?4:-5),y-1,2,1);
  });
}
function drawWater(t){
  // Wet prints are dark, and gleam while they are fresh.
  wetPrints.forEach(function(q){
    ctx.fillStyle='rgba(6,10,16,'+(q.t<3?.75:q.t<5.5?.5:.25)+')';q.dots.forEach(function(d,i){ctx.fillRect(d[0]-camX,d[1]-camY,1,i%3?2:1);});
    if(q.dots.length>2&&q.t<1.5){ctx.fillStyle=q.ink;ctx.fillRect(q.dots[1][0]-camX,q.dots[1][1]-camY,1,1);}
  });
  if(worldLevel()===RUN_STAGES)return;
  watersInView(function(p){
    var f=waterFace(p),left=f&&f.x-camX,top=f&&f.line-camY;if(!f||top>IH||top+WATER_DEEP<0)return;
    if(f.body)ctx.drawImage(f.body,left,top);
    drawSurface(p,f);
    if(f.body)drawShore(f,left,top,t);
  });
}
// The top row of a pond: a lit line that laps at the shore, with small crests wandering along it.
function drawShore(f,left,top,t){
  var a=Math.round(1+Math.sin(t*1.1)),b=Math.round(1+Math.sin(t*1.1+2)),i;
  ctx.fillStyle=f.top;ctx.fillRect(left,top,f.w,1);ctx.fillRect(left-a,top-1,a+1,1);ctx.fillRect(left+f.w-1,top-1,b+1,1);
  for(i=0;i<f.w/16;i++)if(Math.sin(t*1.3+i*2.1)>0)ctx.fillRect(left+Math.round((h1(i*3.7)*f.w+t*(i&1?4:3))%(f.w-4)),top-1,2+i%2,1);
}
// A ring that spreads, loses its far side and opens in front. The painted pools are seen from higher up, so theirs are rounder.
function waterRing(g,q,f,more){
  if(q.t<0)return;
  var age=q.t/q.life,a=q.r*(1-(1-age)*(1-age)),b=f.body?a<3?0:a<15?1:2:Math.min(5,Math.round(a*.27)),mid=Math.max(b,q.y-f.line),x=Math.round(q.x)-camX,y,from,to;
  function wide(v){return b?a*Math.sqrt(Math.max(0,1-v*v/b/b)):v?0:a;}
  for(y=age>.5?0:-b;y<=b;y++){
    from=Math.round(Math.max(0,a*(age-.25),wide(Math.abs(y)+.5)))-more;to=Math.max(from+1,Math.round(wide(Math.max(0,Math.abs(y)-.5)))+more);
    g.fillRect(x+from,mid+y,to-from,1);g.fillRect(x-to,mid+y,to-from,1);
  }
}
function addRing(p,x,y,r,life,t){waterRings.push({p:p,x:x,y:y,r:r,t:t||0,life:life});if(waterRings.length>20)waterRings.shift();}
// The harder something hits the water, the wider the ring and the higher the crown of drops.
function splashWater(p,x,y,force){
  var f=waterFace(p),n=Math.min(18,6+Math.round(force/20)*2),i,side,k;
  addRing(p,x,y,8+Math.min(16,force/12),.7+Math.min(.6,force/300));
  if(force>120)addRing(p,x,y,5+force/20,1,-.3);
  for(i=0;i<n;i++){side=i&1?1:-1;k=(i>>1)/(n>>1);addDrop(x+side*(3+k*3),y-1,side*(12+k*(18+force*.12)+waterRoll()*6),-(56+force*.24)*(1-k*.6+waterRoll()*.25),k<.5||i%3?f.shine:f.top,p,y);}
}
function addDrop(x,y,vx,vy,ink,p,row){waterDrops.push({x:x,y:y,vx:vx,vy:vy,ink:ink,p:p,floor:row});if(waterDrops.length>60)waterDrops.shift();}
function stirWater(x,splash){
  var p=waterAt(x),f=p&&waterFace(p);if(!f)return;
  if(splash)splashWater(p,x,f.edge,110);else addRing(p,x,f.edge,9,.8);
}
// Swans, bombs and blasts call this. So do the gardener's own jumps, but those are watched in wade(), for friends as well.
function ripple(x,y,kind){if(x!==P.x||bombs.some(function(b){return b.x===x;}))stirWater(x,kind==='splash');}
// A bomb that comes to lie in the water. Only the host sets them off, so a guest's device sees that one is gone.
function watchBombs(){
  var now=bombs.filter(function(b){return b.st==='water';});
  function missing(a,b){return a.filter(function(q){return !b.some(function(o){return Math.abs(o.x-q.x)<12;});});}
  missing(now,waterBombs).forEach(function(b){stirWater(b.x);});
  if(coopGuest())missing(waterBombs,now).forEach(function(b){stirWater(b.x,true);stirWater(b.x-9);stirWater(b.x+9);});
  waterBombs=now;
}
// One body and its water. w remembers the last picture: where the body was and how wet it is still.
function wade(w,a,dt){
  var p=waterAt(a.x),row=waterRow(p,a.x,a.y),wet=row!==null,dx=a.x-w.x,rise=(w.y-a.y)/dt,dir=Math.sign(dx);
  w.bow=0;
  if(Math.abs(dx)<40&&Math.abs(w.y-a.y)<60){
    w.walk+=Math.abs(dx);
    if(wet&&!w.wet&&rise<-30)splashWater(p,a.x,row,Math.min(260,-rise));
    if(w.wet&&!wet){if(rise>30)splashWater(w.p,a.x,w.row,rise*.5);w.soak=2;w.prints=8;w.walk=w.drip=0;}
    if(wet&&a.y-row<24&&Math.abs(dx)>8*dt){w.bow=dir;if(w.walk>9){w.walk=0;addRing(p,a.x-dir*3,row,9,.9);}}
    if(!wet&&w.soak>0){
      w.soak-=dt;w.drip-=dt;if(w.drip<=0){w.drip=.07+(2-w.soak)*.14;addDrop(a.x+waterRoll()*7-3.5,a.y-3-waterRoll()*10,dx/dt*.3,0,w.ink);}
      if(a.grounded&&w.prints>0&&w.walk>7){w.walk=0;wetFloor(a.x-dir*2,a.y,w.prints>5?4:w.prints>2?3:2,w.ink);w.prints--;}
    }
  }else w.soak=w.walk=0;
  if(wet){w.p=p;w.row=row;w.ink=waterFace(p).shine;}
  w.wet=wet;w.x=a.x;w.y=a.y;
}
// A print follows the soil under it, and on a ledge it ends where the ledge does.
function wetFloor(x,y,w,ink){
  var ledge=window.MaxStageLayout.at(stageLayout(),x,y,4),dots=[],i,at,floor;
  for(i=0;i<w;i++){
    at=Math.round(x)-(w>>1)+i;floor=ledge?ledge.y:bodyFloorY(at,y);
    if(Math.abs(floor-y)<4&&(!ledge||at>=ledge.x&&at<ledge.x+ledge.w))dots.push([at,Math.round(floor)]);
  }
  wetPrints.push({dots:dots,ink:ink,t:0});if(wetPrints.length>40)wetPrints.shift();
}
function updateWater(dt){
  var i,q,p,f;if(!dt)return;
  if(waterSeed!==rogueRun.seed||waterWorld!==worldLevel()){waterSeed=rogueRun.seed;waterWorld=worldLevel();waterRings=[];waterDrops=[];wetPrints=[];waterSelf={};}
  waterRings=waterRings.filter(function(q){return (q.t+=dt)<q.life;});wetPrints=wetPrints.filter(function(q){return (q.t+=dt)<8;});
  for(i=waterDrops.length-1;i>=0;i--){
    q=waterDrops[i];q.vy+=300*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;if(q.vy<=0)continue;
    if(q.floor===undefined){q.floor=floorUnder(q.x,q.y);p=waterAt(q.x);f=p&&waterFace(p);if(f&&f.edge<q.floor){q.floor=f.edge;q.p=p;}}
    if(q.y<q.floor)continue;
    if(q.p)addRing(q.p,q.x,q.floor,3,.45);else if(waterRoll()<.4)wetFloor(q.x,q.floor,1);
    waterDrops.splice(i,1);
  }
  watchBombs();
  waders=[waterSelf];wade(waterSelf,P,dt);
  if(coop)coopMembers().forEach(function(m){if(m.id!==coop.me&&m.draw){m.wade=m.wade||{};waders.push(m.wade);wade(m.wade,m.draw,dt);}});
}
function drawWaterDrops(){
  waterDrops.forEach(function(q){ctx.fillStyle=q.ink;ctx.fillRect(Math.round(q.x-camX),Math.round(q.y-camY),1,Math.abs(q.vy)>70?2:1);});
}
// A body in water: dark and tinted below the line, every row pushed a little by the waves, and lit on both sides where the
// water meets it.
function drawInWater(p,px,py,sprite){
  var row=waterRow(p,px+camX,py+camY);if(row===null){sprite();return;}
  var f=waterFace(p),size=80,left=px-40,top=py-60,at=Math.max(0,row-camY-top),was=ctx,g,wave;
  if(!waterBody)waterBody=waterCanvas(size,size);
  g=waterBody.g;g.clearRect(0,0,size,size);
  // Once whole, and the row at the water line again at the foot of the sheet, where it turns into light. Copying the sheet
  // onto itself costs more than drawing the body twice.
  function put(row,h,y){ctx.save();ctx.beginPath();ctx.rect(0,row,size,h);ctx.clip();ctx.translate(-left,y-top);sprite();ctx.restore();}
  try{ctx=g;put(0,64,0);if(at)put(size-1,1,size-1-at);}finally{ctx=was;}
  g.globalCompositeOperation='source-atop';g.fillStyle=f.tint;g.globalAlpha=at?.5:.3;g.fillRect(0,at,size,64);if(at){g.fillStyle=f.deep;g.globalAlpha=.3;g.fillRect(0,at+7,size,64);}
  g.globalAlpha=1;g.fillStyle=f.shine;g.fillRect(0,size-1,size,1);g.globalCompositeOperation='source-over';
  if(at>0){
    ctx.drawImage(waterBody.canvas,0,0,size,at,left,top,size,at);
    wave=Math.sin(tSec*2.4)>0?1:2;
    ctx.drawImage(waterBody.canvas,0,size-1,size,1,left-wave,top+at,size,1);ctx.drawImage(waterBody.canvas,0,size-1,size,1,left+3-wave,top+at,size,1);
  }
  waterRuns(64-at,function(k){return Math.round(Math.sin(tSec*2.2+k*.5)*Math.min(1,k/4));},function(k,n,dx){ctx.drawImage(waterBody.canvas,0,at+k,size,n,left+dx,top+at+k,size,n);});
}
// The last court lies under an open sky and keeps its still water with the moon in it.
var WATER = { body: 'rgba(24,27,46,0.86)', deep: 'rgba(17,19,34,0.9)', top: '#3e4466', shine: '#5a6488' };
function drawCourtWater(t) {
  if (worldLevel() !== RUN_STAGES) return;
  var cyr = Math.round(camY);
  pondsInView(function (p) {
    var L = Math.round(p.level) - cyr;
    var x0 = Math.max(0, Math.floor(p.cx - p.hw - camX)), x1 = Math.min(IW, Math.ceil(p.cx + p.hw - camX) + 1);
    for (var sx = x0; sx < x1; sx++) {
      var g = Math.round(surf[sx + 5]) - cyr;
      if (g <= L) continue;
      ctx.fillStyle = WATER.body; ctx.fillRect(sx, L, 1, g - L);
      if (g - L > 5) { ctx.fillStyle = WATER.deep; ctx.fillRect(sx, L + 3, 1, g - L - 3); }
      var wx = Math.round(camX) + sx;
      ctx.fillStyle = (Math.sin(t * 1.6 + wx * 0.45) > 0.72) ? WATER.shine : WATER.top;
      ctx.fillRect(sx, L, 1, 1);
    }
    var span = IW + 900, mx = (IW * 0.72 - camX * 0.012) % span; if (mx < -60) mx += span;
    if (mx > x0 + 3 && mx < x1 - 3) {
      for (var k = 0; k < 4; k++) {
        var w = 5 - k, off = Math.round(Math.sin(t * 2.1 + k * 1.9) * 1.2);
        ctx.fillStyle = 'rgba(223,230,234,' + (0.55 - k * 0.11).toFixed(2) + ')';
        ctx.fillRect(Math.round(mx - w / 2) + off, L + 1 + k * 2, w, 1);
      }
    }
    drawSurface(p,waterFace(p));
  });
}
