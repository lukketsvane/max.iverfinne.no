// Lanterns, fires, blasts and the lights of a chase brighten what stands around them. Floors and walls stop the light a
// few pixels in, bodies throw a shadow, and a 4x4 dither rounds it off. Only drawing: every device lights its own picture.
var LIGHT_MAX=60,LIGHT_SIDE=LIGHT_MAX*2+1,LIGHT_RAYS=200,LIGHT_DEEP=9,LIGHT_STEPS=7,lightTable=null,lightView=null;
var LIGHT_DITHER=new Uint8Array([0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]);
var LANTERN_LIGHT=[134,112,78],FIRE_LIGHT=[146,108,62],BLAST_LIGHT=[152,130,96],WATER_LIGHT=[80,106,128],CHASE_LIGHT=[120,114,70];
function lightTables(){
  if(lightTable)return lightTable;
  var far=new Uint8Array(LIGHT_SIDE*LIGHT_SIDE),ray=new Uint8Array(LIGHT_SIDE*LIGHT_SIDE),way=new Int32Array(LIGHT_RAYS*LIGHT_MAX),x,y,i,s;
  for(y=-LIGHT_MAX;y<=LIGHT_MAX;y++)for(x=-LIGHT_MAX;x<=LIGHT_MAX;x++){
    i=(y+LIGHT_MAX)*LIGHT_SIDE+x+LIGHT_MAX;far[i]=Math.min(255,Math.round(Math.hypot(x,y)));
    ray[i]=imod(Math.round(Math.atan2(y,x)/(2*Math.PI)*LIGHT_RAYS),LIGHT_RAYS);
  }
  for(i=0;i<LIGHT_RAYS;i++)for(s=1;s<=LIGHT_MAX;s++)way[i*LIGHT_MAX+s-1]=Math.round(Math.sin(i/LIGHT_RAYS*2*Math.PI)*s)*LIGHT_SIDE+Math.round(Math.cos(i/LIGHT_RAYS*2*Math.PI)*s);
  return lightTable={far:far,ray:ray,way:way,solid:new Uint8Array(LIGHT_SIDE*LIGHT_SIDE),end:new Uint8Array(LIGHT_RAYS),veil:new Uint8Array(LIGHT_RAYS),fall:new Int32Array(LIGHT_MAX+1),ink:new Uint8Array((LIGHT_STEPS*2+1)*3)};
}
// What a light at q meets: 1 for floors, walls and soil, 2 for a body.
function lightWalls(q,bodies){
  var T=lightTables(),solid=T.solid,r=q.r,x0=q.x-LIGHT_MAX,y0=q.y-LIGHT_MAX;solid.fill(0);
  function box(x,y,w,h,kind){
    var a=Math.max(-r,Math.round(x)-q.x),b=Math.min(r,Math.round(x+w)-q.x-1),c=Math.max(-r,Math.round(y)-q.y),d=Math.min(r,Math.round(y+h)-q.y-1);
    for(;c<=d&&a<=b;c++){var row=(c+LIGHT_MAX)*LIGHT_SIDE+LIGHT_MAX;solid.fill(kind,row+a,row+b+1);}
  }
  bodies.forEach(function(p){if(Math.abs(p.x-q.x)>5||Math.abs(p.y-p.h/2-q.y)>p.h/2+5)box(p.x-p.w/2,p.y-p.h,p.w,p.h,2);});
  stageLayout().platforms.forEach(function(p){box(p.x,p.y,p.w,p.solid?p.h:p.depth||6,1);});
  for(var dx=-r;dx<=r;dx++)for(var y=Math.max(-r,Math.round(surfaceY(q.x+dx))-q.y);y<=r;y++)solid[(y+LIGHT_MAX)*LIGHT_SIDE+dx+LIGHT_MAX]=1;
  return T;
}
// Adds the light q to the picture px, w by h pixels with its corner at ox, oy in the world.
function castLight(px,w,h,ox,oy,q,bodies){
  var T=lightWalls(q,bodies||[]),r=q.r,middle=LIGHT_MAX*LIGHT_SIDE+LIGHT_MAX,solid=T.solid,way=T.way,ends=T.end,veils=T.veil,x,y,s,k;
  for(var a=0;a<LIGHT_RAYS;a++){
    var end=r+1,veil=255,through=false,free=!solid[middle],at=a*LIGHT_MAX;
    for(s=1;s<=r;s++){
      k=solid[middle+way[at+s-1]];
      if(!k){free=true;if(through&&veil===255)veil=s;}
      else if(k===2)free=through=true;
      else if(free||s>6){end=s;break;}
    }
    ends[a]=end;veils[a]=veil;
  }
  // In sixteenths of a step, so that the dither needs whole numbers only.
  for(s=0;s<=r;s++)T.fall[s]=Math.min(LIGHT_STEPS*2,q.p*Math.pow(1-s/(r+1),1.35)*LIGHT_STEPS)*16;
  for(s=0;s<=LIGHT_STEPS*2;s++)for(k=0;k<3;k++)T.ink[s*3+k]=Math.min(255,q.c[k]*s/LIGHT_STEPS);
  var far=T.far,ray=T.ray,fall=T.fall,ink=T.ink;
  for(y=Math.max(-r,oy-q.y);y<=Math.min(r,oy+h-1-q.y);y++){
    var half=Math.floor(Math.sqrt(r*r-y*y)),x0=Math.max(-half,ox-q.x),x1=Math.min(half,ox+w-1-q.x),row=(y+LIGHT_MAX)*LIGHT_SIDE+LIGHT_MAX,line=((y+q.y)&3)*4,o=((y+q.y-oy)*w+x0+q.x-ox)*4;
    for(x=x0;x<=x1;x++,o+=4){
      var d=far[row+x],angle=ray[row+x],deep=d-ends[angle],v=fall[d];
      if(deep>0){if(deep>=LIGHT_DEEP)continue;v=v*(LIGHT_DEEP-deep)/LIGHT_DEEP|0;}
      if(d>=veils[angle])v=v*7>>4;
      v=(v+LIGHT_DITHER[line+((x+q.x)&3)])>>4;if(!v)continue;
      v*=3;px[o]+=ink[v];px[o+1]+=ink[v+1];px[o+2]+=ink[v+2];
    }
  }
}
function worldLights(t){
  var lights=[];
  function add(x,y,r,p,c){
    x=Math.round(x);y=Math.round(y);r=Math.min(LIGHT_MAX,Math.round(r));
    if(p>.03&&x>camX-r&&x<camX+IW+r&&y>camY-r&&y<camY+IH+r)lights.push({x:x,y:y,r:r,p:p,c:c});
  }
  shownGardeners().forEach(function(who){var p=who.p,L=lanternPos(p);add(L.x,L.y,46+Math.sin(t*2.3+p.x*.1),p.lampLit||0,LANTERN_LIGHT);});
  if(gardenReady&&!masterMapMode())lightsInView(function(l){
    var fire=l.kind==='fire',wave=fire?Math.sin(t*13+l.b)*.5+Math.sin(t*7.3)*.5:Math.sin(t*2.2+l.b)*.3;
    add(l.x+(fire?Math.round(Math.sin(t*9+l.b)):0),surfaceY(l.x)-(fire?8:13),(fire?52:38)+wave*2,Math.min(1.25,(fire?1:.85)*(1+(lightBoost(l)-1)*.3)+wave*.06),fire?FIRE_LIGHT:LANTERN_LIGHT);
  });
  booms.forEach(function(b){if(!b.poof&&!b.strike&&!b.ring&&!b.sligo&&b.t<.32)add(b.x,b.y-4,(b.radius||BLAST_R)+30,1.3*Math.pow(1-b.t/.32,1.4),b.wet?WATER_LIGHT:BLAST_LIGHT);});
  var tip=risingTip(),gone=fell?1-(tSec-fell.at)/.8:0;if(tip)add(tip.x,tip.y,48,1,CHASE_LIGHT);if(gone>0&&gone<=1)add(fell.x,fell.y-6,70,1.2*gone,BLAST_LIGHT);
  var f=rogueRun.firefly;if(f)(openLights(f).length?openLights(f):[f]).forEach(function(q){add(q.x,q.y,30,.7,CHASE_LIGHT);});
  return lights;
}
// The light is worked out every other picture and lies still in the world in between.
function drawWorldLight(t){
  // Where daylight comes in a lamp only lifts the shadows; anywhere else what it shines on grows much brighter.
  var V=lightView,ox=Math.round(camX),oy=Math.round(camY),day=[12,15,17,20].indexOf(worldLevel())>=0;if(typeof ImageData!=='function')return;
  if(!V||V.w!==IW||V.h!==IH){
    var canvas=document.createElement('canvas');canvas.width=IW;canvas.height=IH;
    V=lightView={w:IW,h:IH,canvas:canvas,g:canvas.getContext('2d'),image:new ImageData(IW,IH),x0:0,y0:0,x1:0,y1:0,fresh:false};
  }
  V.fresh=!V.fresh;
  if(V.fresh){
    var lights=worldLights(t),px=V.image.data,y,o,k;V.x=ox;V.y=oy;
    V.x0=Math.max(0,Math.min.apply(null,lights.map(function(q){return q.x-q.r-ox;})));V.x1=Math.min(IW,Math.max.apply(null,lights.map(function(q){return q.x+q.r+1-ox;})));
    V.y0=Math.max(0,Math.min.apply(null,lights.map(function(q){return q.y-q.r-oy;})));V.y1=Math.min(IH,Math.max.apply(null,lights.map(function(q){return q.y+q.r+1-oy;})));
    if(V.x1>V.x0&&V.y1>V.y0){
      var bodies=runPlayers().map(function(a){return {x:a.p.x,y:a.p.y,w:7,h:17};}).concat(floatKrek.map(function(k){return {x:k.x,y:k.y+4,w:9,h:8};}));
      for(y=V.y0;y<V.y1;y++)px.fill(0,(y*IW+V.x0)*4,(y*IW+V.x1)*4);
      lights.forEach(function(q){castLight(px,IW,IH,ox,oy,q,bodies);});
      // Two lamps side by side are brighter than one, but never glaring.
      for(y=V.y0;y<V.y1;y++)for(o=(y*IW+V.x0)*4;o<(y*IW+V.x1)*4;o+=4)if(px[o]||px[o+1]||px[o+2]){for(k=0;k<3;k++){var v=px[o+k];if(v>100)v=100+(v-100)*.35;px[o+k]=day?128+v*.8:v;}px[o+3]=255;}
      V.g.putImageData(V.image,0,0,V.x0,V.y0,V.x1-V.x0,V.y1-V.y0);
    }
  }
  var w=V.x1-V.x0,h=V.y1-V.y0,x=V.x+V.x0-ox;if(w<=0||h<=0)return;y=V.y+V.y0-oy;
  ctx.save();ctx.imageSmoothingEnabled=false;ctx.globalCompositeOperation=day?'soft-light':'color-dodge';ctx.drawImage(V.canvas,V.x0,V.y0,w,h,x,y,w,h);
  if(!day){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.16;ctx.drawImage(V.canvas,V.x0,V.y0,w,h,x,y,w,h);}
  ctx.restore();
}
