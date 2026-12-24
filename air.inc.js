// Weather hangs in the open air. What drifts and falls is drawn between the distance and the painted rock, so that rock,
// floors and walls cover it by themselves. What lies on the floors, banks of fog and fallen snow, comes right after them
// and behind everybody. Only drawing: every device works out its own air from the time that all of them share.
var AIR_PAD=20,AIR_BANK=34,AIR_DITHER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
// The haze of each garden's distance, which gardens have a sky, and where nothing grows that has leaves.
var AIR_HAZE=['#5f8a88','#55627f','#6b8fb0','#54676a','#5b5776','#4c625f','#6b84a8','#9088c4','#5a80b8','#7d92bc','#56627e','#9fa2bd','#5369a0','#647c8a','#c2c0de','#66706a','#dcaab2','#87808f','#8d88b4','#c98f62'];
var AIR_SKY=[7,8,10,12,13,15,17,18,19],AIR_BARE=[3,9,11,14,17];
// Long soft shapes that repeat every 256 pixels sideways and every 64 upwards.
var AIR_NOISE=(function(){
  var N=new Uint8Array(256*64),sum=new Float32Array(256*64),x,y;
  [[32,16,3,.6],[16,8,7,.28],[8,4,11,.12]].forEach(function(o){
    var w=o[0],h=o[1],a=256/w,b=64/h,at=[];
    for(y=0;y<b;y++)for(x=0;x<a;x++)at.push(h2(x+o[2],y+o[2]*3)*o[3]);
    for(y=0;y<64;y++){
      var j=Math.floor(y/h),g=y/h-j,r=j*a,s=(j+1)%b*a;g=g*g*(3-2*g);
      for(x=0;x<256;x++){var i=Math.floor(x/w),f=x/w-i,k=(i+1)%a;f=f*f*(3-2*f);sum[y*256+x]+=(at[r+i]*(1-f)+at[r+k]*f)*(1-g)+(at[s+i]*(1-f)+at[s+k]*f)*g;}
    }
  });
  for(x=0;x<N.length;x++)N[x]=255*clamp01((sum[x]-.5)*1.7+.5);
  return N;
})();
var airSheets={},airLayout=null,airLoaded=false,airFloors,airColumns,airSquares,airDrawn,airTips,airTreads,airLeaves,airShow;
var airTime=0,airStep=0,airAge=0,airWay=0,airGust=0,airCount=0,airNext=0,airBusy=false,airWork=null,airMissing=null;
function airHaze(){return AIR_HAZE[(worldLevel()-1)%20];}
function airOpen(){return AIR_SKY.indexOf(worldLevel())>=0;}
// Every garden starts with clear air and bare floors, and its weather comes in. Whoever joins later finds the snow of the
// time before. At Christmas it does not rain where snow falls from the sky. One large piece of work is enough for one picture.
function updateAir(t){
  var L=stageLayout(),loaded=(!TILES||ready(TILES.img))&&(!L.art||ready(L.art.img)),dt=airStep=Math.max(0,Math.min(.05,t-airTime)),q=worldWeather;
  airTime=t;airAge+=dt;airBusy=false;
  if(L!==airLayout||loaded!==airLoaded){
    airLayout=L;airLoaded=loaded;airAge=+rogueRun.worldElapsed||0;airSheets={};airFloors=new Map();airColumns=new Map();airSquares=new Map();airTips=null;airTreads=[];airLeaves=[];
    airShow={mist:0,rain:0,wind:0,spore:0,frost:0,ember:0};
    airDrawn=window.MaxLevelScenes?window.MaxLevelScenes.presentation(L,surfaceY):L;if(window.MaxTurtleArt)airDrawn=window.MaxTurtleArt.presentation(airDrawn);
  }
  airGust=clamp01(.4+Math.sin(t*.8)*.8+Math.sin(t*2.1)*.4);airWay+=q.wind*dt*(q.type==='wind'?.3+airGust*1.2:1);
  for(var kind in airShow){
    var want=q.type===kind&&q.intensity>.1?q.intensity:0;
    if(kind==='mist'&&secretEvent()==='fog')want=1;
    if(kind==='rain'&&secretEvent()==='drizzle')want=Math.max(want,.3);
    if(kind==='rain'&&secretToday==='christmas'&&airOpen())want=0;
    airShow[kind]+=(want-airShow[kind])*(1-Math.pow(kind==='mist'?.8:.45,dt));
  }
  // While fog comes in, the floors that it will lie on are worked out, a few columns at a time.
  if(airShow.mist>.001)for(var n=0;n<12;n++)airColumn(camX-AIR_PAD+(airNext=(airNext+1)%(IW+AIR_PAD*2)));
}
// The floors of one column from top to bottom. Two steps of a stair less than 12 pixels apart count as the upper one, and a
// pond reaches over its rim, which is neither bank nor water.
function airFloorsAt(x){
  var ys=airFloors.get(x);if(ys)return ys;
  var w=waterAt(x)||waterAt(x-1)||waterAt(x+1),soil=Math.round(w?Math.min(w.level,surfaceY(x)):surfaceY(x)),here=airLayout.platforms.filter(function(p){return x>=p.x&&x<p.x+p.w;});
  ys=here.map(function(p){return Math.round(p.y);}).concat(soil).filter(function(y){return y<=soil&&!here.some(function(p){return p.solid&&y>p.y&&y<p.y+p.h;});}).sort(function(a,b){return a-b;});
  ys=ys.filter(function(y,i){return !i||y-ys[i-1]>=12;});airFloors.set(x,ys);return ys;
}
// For each floor of a column: its height, how far its nearest end is, the evened height that a bank lies on, the room above
// and how tall a bank gets there: low on a short ledge, under a low ceiling and close to one.
function airColumn(x){
  var c=airColumns.get(x);if(c)return c;
  c=airFloorsAt(x).map(function(y,i,ys){
    var left=32,right=32,sum=y,n=1,room=i?y-ys[i-1]:999;
    [-2,2].forEach(function(way){
      for(var s=1,at=y;s<=16;s++){
        var next=airFloorsAt(x+way*s),k=next.reduce(function(a,v,j){return Math.abs(v-at)<=9&&(a<0||Math.abs(v-at)<Math.abs(next[a]-at))?j:a;},-1);
        if(k<0){if(way<0)left=s*2-1;else right=s*2-1;break;}
        at=next[k];if(k)room=Math.min(room,at-next[k-1]+s*2);if(s<=4){sum+=at;n++;}
      }
    });
    return {y:y,end:Math.min(16,left,right),base:sum/n,room:room,tall:Math.max(4,Math.min(AIR_BANK,(left+right)*.75-14,room-6))};
  });
  airColumns.set(x,c);return c;
}
function airInk(hex,alpha){var n=parseInt(hex.slice(1),16);return (alpha<<24|(n&255)<<16|(n&65280)|n>>16)>>>0;}
function airPane(w,h){var canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return {w:w,h:h,canvas:canvas,g:canvas.getContext('2d')};}
// A small canvas that reaches AIR_PAD beyond the view.
function airSheet(name){
  var S=airSheets[name],w=IW+AIR_PAD*2,h=IH+AIR_PAD*2;if(S&&S.w===w&&S.h===h)return S;
  S=airSheets[name]=airPane(w,h);S.image=new ImageData(w,h);S.px=new Uint32Array(S.image.data.buffer);S.x=S.y=0;S.key='';return S;
}
// True when a sheet has to be worked out anew: something on it changed, or the view is about to leave it.
function airStale(S,key,x,y){
  var away=Math.max(Math.abs(x-S.x),Math.abs(y-S.y));
  if(S.key===key&&away<AIR_PAD-3||airBusy&&S.key&&away<=AIR_PAD)return false;
  S.key=key;S.x=x;S.y=y;return airBusy=true;
}
function layAir(S,x,y){ctx.drawImage(S.canvas,S.x-AIR_PAD-x,S.y-AIR_PAD-y);}
function drawFarFog(t,amount){
  var S=airSheet('far'),x=Math.round(camX*.6),y=Math.round(camY*.6),a=Math.floor(t*3),b=a>>1,base=Math.round(amount*18)-34,hex=airHaze();
  if(airStale(S,a+'/'+base+hex,x,y)){
    var N=AIR_NOISE,D=AIR_DITHER,ink=[0,airInk(hex,32),airInk(hex,64),airInk(hex,96)],px=S.px,o=0;
    for(var j=y-AIR_PAD;j<y-AIR_PAD+S.h;j++){
      var r1=(j&63)*256,r2=(j*2+19&63)*256,line=(j&3)*4;
      for(var i=x-AIR_PAD,end=i+S.w;i<end;i++){
        var v=(N[r1+(i-a&255)]+N[r2+(i+b&255)]>>3)+base+(D[line+(i-a&3)]*3>>3)>>4;
        px[o++]=v>0?ink[v>3?3:v]:0;
      }
    }
    S.g.putImageData(S.image,0,0);
  }
  layAir(S,x,y);
}
// Banks lie on the evened floors, so that they climb a stair as a slope, and thin out upwards.
function drawFogBanks(t,amount){
  var S=airSheet('near'),a=Math.floor(t*4),b=a>>1,up=a>>2,gain=Math.round(56+16*amount),base=Math.round(22*amount)-12,hex=airHaze();
  if(airStale(S,a+'/'+gain+hex,camX,camY)){
    var N=AIR_NOISE,D=AIR_DITHER,ink=[0,airInk(hex,56),airInk(hex,104),airInk(hex,150)],px=S.px,w=S.w,x0=camX-AIR_PAD,y0=camY-AIR_PAD;px.fill(0);
    for(var i=0;i<w;i++){
      var x=x0+i,c=airColumn(x);
      for(var k=0;k<c.length;k++){
        var f=c[k],y=Math.round(f.base)-y0;if(y<-1||y>S.h+AIR_BANK+8)continue;
        var steep=Math.round(35*AIR_BANK/f.tall),least=base-((16-f.end)*(16-f.end)>>2);
        for(var d=Math.max(-6,y-S.h),top=Math.min(f.tall,y);d<top;d++){
          var j=y-1-d,v=((N[(d-up&63)*256+(x-a&255)]+N[(d*2+up+31&63)*256+(x+b&255)])*gain>>9)+least-(d<0?d*-8:d*steep>>4)+(D[(j+y0&3)*4+(x-a&3)]>>1)>>4;
          if(v>0)px[j*w+i]=ink[v>3?3:v];
        }
      }
    }
    S.g.putImageData(S.image,0,0);
  }
  layAir(S,camX,camY);
}
function airOver(S,how,from,x,y){S.g.globalCompositeOperation=how;S.g.drawImage(from.canvas,x,y);}
// The rock of the garden as the game draws it. The picture of the hollow tree is one sheet without gaps, so there the floors
// themselves stand in for it.
function airRock(g,x,y,w,h){
  var L=airLayout,a=L.art,i;
  if(!L.scene){
    if(!window.MaxPlaces.drawGround(g,L,x,y,w,h,surfaceY,waterAt))for(i=0;i<w;i++)g.fillRect(i,Math.round(surfaceY(x+i))-y,1,h);
    if(L.stage===1)L.platforms.forEach(function(p){if(airDrawn.platforms.indexOf(p)<0&&p.y<=surfaceY(p.x))g.fillRect(p.x-x,p.y-y,p.w,3);});
    if(window.MaxTurtleArt)window.MaxTurtleArt.draw(g,L,x,y,w,h,'after-soil');
    if(!window.MaxTurtleArt||!window.MaxTurtleArt.drawSupports(g,airDrawn,x,y,w,h,TILES))window.MaxStageLayout.draw(g,airDrawn,x,y,w,h,TILES);
    window.MaxPlaces.draw(g,L,x,y,w,h,0);
  }
  if(a&&ready(a.img)){var ax=Math.round(a.x)-x,ay=Math.round(a.y)-y;g.drawImage(a.img,ax,ay);if(L.scene&&ay>0)g.drawImage(a.img,0,0,a.img.naturalWidth,1,ax,0,a.img.naturalWidth,ay);}
}
// The garden is cut into squares of 64 pixels, each on a pane with a rim of three. A square keeps every flat upper edge of
// its rock that lies under open air, where snow settles and rain breaks: the rock less the same rock one pixel lower.
function airEdges(x,y){
  var E=airPane(70,70),R=airWork=airWork||airPane(70,70),i,pond;
  R.g.globalCompositeOperation='source-over';R.g.clearRect(0,0,70,70);airRock(R.g,x,y,70,70);airOver(E,'copy',R,0,0);airOver(E,'destination-out',R,0,1);E.g.clearRect(0,0,70,1);
  for(i=0;i<70;i++){pond=waterAt(x+i);if(pond)E.g.clearRect(i,Math.round(pond.level)-y,1,999);}
  // An edge one pixel wide is a slope, where nothing stays.
  airOver(R,'copy',E,-1,0);airOver(R,'source-over',E,1,0);airOver(E,'destination-in',R,0,0);
  return E;
}
// Lays one pane of every square in view and next to it on a sheet: all of them once the view has moved on, otherwise those
// that changed. The nearest square that is missing is worked out, those far away are dropped.
function airLay(name,change){
  var S=airSheet(name),next=null;
  if(!S.key||Math.max(Math.abs(camX-S.x),Math.abs(camY-S.y))>AIR_PAD/2){S.g.clearRect(0,0,S.w,S.h);S.x=camX;S.y=camY;S.key={};}
  for(var i=Math.floor(camX/64)-1;i*64<camX+IW+64;i++)for(var j=Math.floor((camY-24)/64);j*64<camY+IH+24;j++){
    var q=airSquares.get(i*4096+j),x=i*64-S.x+AIR_PAD,y=j*64-S.y+AIR_PAD;
    if(!q){var away=Math.max(Math.abs(i*64+32-camX-IW/2)-IW/2,Math.abs(j*64+32-camY-IH/2)-IH/2);if(!next||away<next.away)next={i:i,j:j,away:away};continue;}
    if(change)change(q);
    if(q[name].laid!==S.key){q[name].laid=S.key;S.g.clearRect(x,y,64,64);S.g.drawImage(q[name].canvas,3,3,64,64,x,y,64,64);}
  }
  if((airMissing=next)&&!airBusy){
    airBusy=true;airSquares.set(next.i*4096+next.j,{x:next.i*64,y:next.j*64,edges:airEdges(next.i*64-3,next.j*64-3),snow:airPane(70,70),key:'',at:-9});
    airSquares.forEach(function(o,k){if(Math.abs(o.x-camX)>IW+128||Math.abs(o.y-camY)>IH+128)airSquares.delete(k);});
  }
  return S;
}
// Where somebody stands or walked a short while ago. The snow gives way at once.
function markTreads(t){
  runPlayers().forEach(function(a){
    var p=a.p,q=airTreads.find(function(q){return Math.abs(q.x-p.x)<5&&Math.abs(q.y-p.y)<3;});
    if(!q){if(floorUnder(p.x,p.y-1)-p.y>=2)return;airTreads.push(q={x:Math.round(p.x),y:Math.round(p.y),t:-9});}
    if(t-q.t>.3)airSquares.forEach(function(o){if(airNear(q,o)){o.snow.laid=0;o.snow.g.clearRect(q.x-o.x-1,q.y-o.y-1,9,7);}});
    q.t=t;
  });
  if(airTreads.length>60)airTreads.shift();
}
function airNear(q,o){return Math.abs(q.x-o.x-32)<39&&Math.abs(q.y-o.y-32)<39;}
// Where snow lies first and where last: long soft patches with loose grains between them.
function airGrains(limit){
  if(airGrains.limit===limit)return airGrains.ink;
  var M=airPane(256,64),N=AIR_NOISE,image=new ImageData(256,64),px=new Uint32Array(image.data.buffer),x,y;
  for(y=0;y<64;y++)for(x=0;x<256;x++)px[y*256+x]=N[(y*3&63)*256+(x*3&255)]*.65+(Math.imul(x*37^y*91,2654435761)>>>24)*.35<limit?0xffffffff:0;
  M.g.putImageData(image,0,0);airGrains.limit=limit;return airGrains.ink=M.g.createPattern(M.canvas,'repeat');
}
function airFill(S,how,ink,x,y){S.g.globalCompositeOperation=how;S.g.fillStyle=ink;S.g.setTransform(1,0,0,1,-x,-y);S.g.fillRect(x,y,S.w,S.h);S.g.setTransform(1,0,0,1,0,0);}
// Snow gathers on the edges for a minute, thicker in the middle of a patch and thin where somebody has walked.
function drawFallenSnow(t){
  var limit=36+Math.round(clamp01(airAge/60)*9)*12;
  markTreads(t);if(limit<48)return;
  layAir(airLay('snow',function(q){
    var x=q.x-camX,y=q.y-camY,S=q.snow,R=airWork;
    if(airBusy||Math.abs(t-q.at)<=.5||q.key&&(airMissing||x<=-64||x>=IW||y<=-64||y>=IH))return;
    var trod=airTreads.filter(function(p){return airNear(p,q);}),key=limit+'/'+Math.floor(trod.reduce(function(a,p){return Math.max(a,Math.min(40,t-p.t));},0)/5);q.at=t;
    if(key===q.key)return;
    airBusy=true;q.key=key;S.laid=0;airOver(S,'copy',q.edges,0,0);airFill(S,'destination-in',airGrains(limit),q.x-3,q.y-3);
    trod.forEach(function(p){for(var x=p.x-4;x<=p.x+4;x++)if(h1(x)>(t-p.t)/40)S.g.clearRect(x-q.x+3,p.y-q.y-1,1,7);});
    airFill(S,'source-atop','#c3d3e2',0,0);
    airOver(R,'copy',S,-2,-1);airOver(R,'destination-in',S,2,-1);airFill(R,'source-atop','#f2f7fb',0,0);airOver(S,'source-over',R,0,0);
  }),camX,camY);
}
// One to four pixels in a hundred, in the colour of wet light.
function airDrops(amount){
  var n=Math.ceil(amount*4),key=n+airHaze();if(airDrops.key===key)return airDrops.ink;
  var D=airPane(256,64);D.g.fillStyle=mixHex(airHaze(),'#ffffff',.6);for(var i=0;i<n*164;i++)D.g.fillRect(Math.floor(h1(i)*256),Math.floor(h1(i+.5)*64),1,1);
  airDrops.key=key;return airDrops.ink=D.g.createPattern(D.canvas,'repeat');
}
// Rain breaks on the same edges: eight times a second other pixels light up, and what lit up before leaps off to both sides.
function drawRainSplashes(t,amount){
  var beat=Math.floor(t*8),S=airSheet('splash');
  if(S.key!==beat){
    var R=airLay('edges'),A=airSheet('drops'+(beat&1)),B=airSheet('drops'+(beat+1&1));
    A.key=S.key=beat;A.x=S.x=R.x;A.y=S.y=R.y;
    airFill(A,'copy',airDrops(amount),Math.floor(h1(beat)*256),Math.floor(h1(beat*.71)*64));airOver(A,'destination-in',R,0,0);
    airOver(S,'copy',B,B.x-S.x+1,B.y-S.y-1);airOver(S,'source-over',B,B.x-S.x-1,B.y-S.y-1);airOver(S,'source-over',A,0,0);
  }
  layAir(S,camX,camY);
}
// Where the closed gardens drip: the undersides of all drawn ledges and what hangs from the ceilings of the painted rooms, in
// pixels of the painting. The other gardens have a ceiling far above the view.
var AIR_TIPS={
  2:[66,174,125,130,205,144,262,144,343,131,396,132,435,174,444,159,458,172,479,135,492,93,520,137,581,134,601,148,630,137,667,155,770,163,887,122,910,68,944,175,945,111,960,111,971,176,988,116,988,169,1012,113],
  3:[81,96,95,80,121,53,139,62,155,50,156,389,181,419,228,419,249,419,283,420,296,271,322,419,336,423,355,419,749,386,851,281,873,79,878,266,887,393,895,266,905,405,912,208,912,271,937,266],
  5:[17,274,31,283,61,298,95,380,110,382,113,302,129,314,145,303,168,323,195,318,217,301,225,363,241,317,245,363,271,316,316,298,327,444,335,374,340,313,376,379,381,322,403,294,421,366,430,300,435,371,455,332,480,130,495,133,508,294,522,136,538,308,580,308,610,294,650,415,656,387,688,310,730,294,818,330,870,291,929,303,988,144,988,391,1032,392,1065,313],
  9:[44,56,84,66,84,223,114,321,124,191,138,357,156,43,162,365,165,164,187,374,200,13,225,212,230,21,262,68,269,221,293,49,295,223,317,88,324,226,324,439,357,21,387,428,390,28,417,53,435,100,449,443,474,420,508,458,534,443,561,441,610,196,624,416,661,464,670,203,701,59,711,177,729,20,745,68,778,199,781,63,804,196,805,433,851,45,860,180,897,207,912,108,935,231,950,54,963,429,1021,289,1041,430,1042,38]};
function findTips(){
  if(airTips)return airTips;
  var L=airLayout,tips=AIR_TIPS[L.stage]||[],i,x;airTips=[];
  function add(x,y){airTips.push({x:Math.round(x),y:Math.round(y),h:h2(x,y)});}
  for(i=0;i<tips.length;i+=2)add(Math.round(L.art.x)+tips[i],Math.round(L.art.y)+tips[i+1]);
  if(!L.scene)for(x=L.origin-1400;x<L.origin+1400;x+=8+h1(x)*14)if(!tips.length||x<L.art.x||x>L.art.x+L.art.w)add(x,floorUnder(x,-900)-300);
  L.platforms.forEach(function(p){
    var under=L.stage>10?p.depth:{stone:12,ruin:8}[p.style]||5;
    if(!p.solid&&!p.art&&!p.place)for(x=p.x+4+h1(p.x+p.y)*9;x<p.x+p.w-3;x+=7+h2(x,p.y)*11)add(x,p.y+under);
  });
  return airTips;
}
// Some of those spots drip in a steady beat of their own: a drop swells, falls, and breaks on the floor or rings on water.
function drawDrips(t,amount){
  var light=mixHex(airHaze(),'#ffffff',.6),dim=mixHex(airHaze(),'#ffffff',.25);
  findTips().forEach(function(q){
    if(q.h>amount||q.x<camX-4||q.x>camX+IW+4)return;
    if(!q.fall){var pond=waterAt(q.x),floor=floorUnder(q.x,q.y+3);q.wet=!!pond&&pond.level<=floor;q.fall=Math.round(q.wet?pond.level:floor)-q.y;}
    if(q.fall<15)return;
    var beat=1.2+h1(q.h*99)*1.8+q.fall/200,s=(t+q.h*50)%beat-.7,x=q.x-camX,y=q.y-camY,end=y+q.fall,fell=s<.6?170*s*s:61+204*(s-.6),late=s-(q.fall<61?Math.sqrt(q.fall/170):.6+(q.fall-61)/204);
    if(s<0){rect(x,y,1,1,s<-.4?dim:light);if(s>-.3)rect(x,y+1,1,1,light);}
    else if(late<0)rect(x,Math.min(y+fell,end-3),1,s>.3?3:2,light);
    else if(q.wet){if(late<.6){var r=Math.floor(late*10),w=r>2?2:1;rect(x-r,end,w,1,late<.35?light:dim);rect(x+r-w+1,end,w,1,late<.35?light:dim);}}
    else if(late<.08)rect(x-1,end-1,3,1,light);
    else if(late<.18){rect(x-2,end-2,1,1,light);rect(x+2,end-2,1,1,light);}
    else if(late<.26){rect(x-3,end-1,1,1,dim);rect(x+3,end-1,1,1,dim);}
  });
}
// Calls draw(x,y,h) for specks that fill the view evenly: a grid of cells with one speck in each slides along as a whole.
function airSpecks(size,seed,some,ox,oy,draw){
  for(var i=Math.floor((-8-ox)/size);i*size+ox<IW+8;i++)for(var j=Math.floor((-8-oy)/size);j*size+oy<IH+8;j++){
    var h=h2(i+seed,j*1.7+seed);if(h<some)draw(ox+(i+h/some)*size,oy+(j+h2(j+seed*2,i*1.3))*size,h/some);
  }
}
function airDot(colour,x,y,w,h){ctx.fillStyle=colour;ctx.fillRect(Math.round(x),Math.round(y),w||1,h||1);}
// Spores rise and sway, frost sinks and glints, embers rise and flicker, dust flies with the wind. Indoors, where a painted
// back wall hides the distance, some of the near ones drift by no higher over a floor than a gardener is tall.
function drawMotes(t,near,indoors){
  var pace=near?.9:.5,dull=mixHex(airHaze(),'#ffffff',.3),ink=groundInk();
  [['spore',-4,8,'#7c6494','#b594c4','#d9b6e6'],['frost',5,8,dull,'#d7e3e6','#ffffff'],['ember',-9,9,'#8c3a28','#ff6f34','#ffb35a'],['wind',5,40,airHaze(),ink[1],ink[0]]].forEach(function(m,k){
    if(airShow[m[0]]>.05)airSpecks(near?37:23,k*9+near,airShow[m[0]],airWay*m[2]*(near?1.4:1)-camX*pace,t*m[1]*(near?1.5:1)-camY*pace,function(x,y,h){
      var glow=Math.sin(t*(k===2?7:2)+h*50);
      x=Math.round(x+Math.sin(t*.7+h*30)*5);y=Math.round(y+(k===3?Math.sin(x*.05+h*9)*6:0));
      if(k===1&&glow<-.5||indoors&&!airColumn(x+camX).some(function(f){var up=f.y-y-camY;return up>1&&up<Math.min(16+h*18,f.room-10);}))return;
      airDot(m[near?glow>.5?5:4:3],x,y,k===3&&h>.5?2:1);
    });
  });
}
// Leaves skip along the floors in gusts and lie still between them.
function blowLeaves(t){
  var wind=worldWeather.wind,ink=groundInk(),beat=Math.floor(t*5),x=wind>0?camX-4:camX+IW+4,ys;
  if(beat!==airCount&&airShow.wind>.1&&airGust>.4&&airLeaves.length<4+airShow.wind*12){
    ys=airFloorsAt(x).filter(function(y){return y>camY+8&&y<camY+IH-4;});airCount=beat;
    if(ys.length)airLeaves.push({x:x,y:ys[Math.floor(h1(beat)*ys.length)]-3-h1(beat+.5)*12,fall:0,h:h1(beat+.7)});
  }
  airLeaves=airLeaves.filter(function(q){
    var floor=floorUnder(q.x,q.y-8);q.fall=Math.min(22,q.fall+46*airStep);q.y+=q.fall*airStep;
    var low=q.y>=floor-1;if(low){q.y=floor-1;q.fall=airGust>.3?-14-24*h1(q.h+Math.floor(q.x/9)):0;}
    if(!low||airGust>.3)q.x+=wind*(22+22*q.h)*(.3+airGust)*airStep;
    var sx=Math.round(q.x)-camX,sy=Math.round(q.y)-camY,turn=low&&!q.fall?4:Math.floor(q.x/6+q.h*4)&3;
    if(turn===0)rect(sx-1,sy,3,1,ink[0]);else if(turn===2)rect(sx,sy-1,1,2,ink[1]);else if(turn===4)rect(sx,sy,2,1,ink[1]);
    else{rect(sx,sy,2,1,ink[0]);rect(sx+turn-2,sy-1,1,1,ink[1]);}
    return sx>-12&&sx<IW+12&&sy<IH+20&&!window.MaxStageLayout.inRock(stageLayout(),q.x,q.y-8);
  });
}
// Between the distance and the rock.
function drawFarAir(t,calm){
  if(isolatedRelicMode()||masterMapMode())return;
  updateAir(t);
  var haze=airHaze(),dull=mixHex(haze,'#ffffff',.3),light=mixHex(haze,'#ffffff',.6),lean=worldWeather.wind;
  if(airShow.mist>.08&&worldLevel()<20&&typeof ImageData==='function')drawFarFog(t,airShow.mist);
  if(secretToday==='christmas'){
    airSpecks(24,5,1,airWay*8-camX*.55,t*9-camY*.55,function(x,y,h){airDot(dull,x+Math.sin(t*.5+h*40)*3,y);});
    airSpecks(34,9,1,airWay*14-camX*.9,t*15-camY*.9,function(x,y,h){x=Math.round(x+Math.sin(t*.8+h*50)*4);y=Math.round(y);airDot('#e6eef6',x,y,h>.55?2:1);if(h>.85)airDot('#e6eef6',x,y+1,2);});
  }
  if(calm)return;
  if(airShow.rain>.05&&airOpen()){
    airSpecks(17,3,airShow.rain,airWay*30-camX*.5,t*130-camY*.5,function(x,y){airDot(dull,x,y,1,3);airDot(dull,x-lean,y-3,1,3);});
    airSpecks(31,8,airShow.rain*1.2,airWay*50-camX*.9,t*210-camY*.9,function(x,y){airDot(light,x,y,1,4);airDot(light,x-lean*1.6,y-4,1,4);});
  }
  drawMotes(t,0);drawMotes(t,1);
}
// On the floors and in the rooms, behind everybody.
function drawNearAir(t){
  if(typeof ImageData!=='function'||isolatedRelicMode()||masterMapMode()||worldLevel()===20)return;
  if(airShow.mist>.08)drawFogBanks(t,airShow.mist);
  if(airShow.rain>.05){if(airOpen())drawRainSplashes(t,airShow.rain);else drawDrips(t,airShow.rain);}
  if(secretToday==='christmas')drawFallenSnow(t);
  drawMotes(t,1,true);
  if(AIR_BARE.indexOf(worldLevel())<0)blowLeaves(t);
}
