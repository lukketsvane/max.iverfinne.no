// A beaten pest drops out of the air, tumbles to the floor below it, lies there a moment and crumbles. Only drawing: it is
// a last picture of the pest, and every device lets its own fall.
var fallenPests=[],FALLEN_TURNS=[[1,0,0,1],[0,1,-1,0],[-1,0,0,-1],[0,-1,1,0]];
function dropPest(k){
  if(k.boss||k.leaving||k.crownGuard||isRat(k)||isolatedRelicMode()||masterMapMode()||Math.abs(k.x-camX-IW/2)>IW||Math.abs(k.y-camY-IH/2)>IH)return;
  var canvas=document.createElement('canvas'),g=canvas.getContext('2d'),was=ctx,push=0;canvas.width=canvas.height=40;
  try{ctx=g;ctx.imageSmoothingEnabled=false;var last=Object.assign({},k,{flash:0,windup:0,elite:false,guard:0,healing:false,target:null});drawRoleEnemy(last,20,20,tSec)||drawBirdPest(last,20,20,tSec);}finally{ctx=was;}
  booms.forEach(function(b){if(b.t<.15&&!b.poof&&!b.ring&&Math.hypot(b.x-k.x,b.y-k.y)<70)push=k.x<b.x?-1:1;});
  fallenPests.push({img:canvas,g:g,x:k.x,y:k.y,vx:push?push*(26+h1(k.ph||0)*26):Math.max(-60,Math.min(60,k.vx||0)),vy:push?-95:-45,t:0,turn:0,lies:false,gone:0,world:worldLevel()});
  if(fallenPests.length>8)fallenPests.shift();
}
function updateFallenPests(dt){
  function rock(x,y){return window.MaxStageLayout.inRock(stageLayout(),x,y);}
  for(var i=fallenPests.length-1;i>=0;i--){
    var q=fallenPests[i],from=q.y;q.t+=dt;
    if(q.lies&&q.t>2||q.world!==worldLevel()){fallenPests.splice(i,1);continue;}
    if(q.lies){
      // It falls apart grain by grain in the last moments.
      for(;q.gone<(q.t-1.2)*10;q.gone++)for(var n=0;n<1600;n++)if(LIGHT_DITHER[(n/40&3)*4+(n&3)]>>1===q.gone)q.g.clearRect(n%40,n/40|0,1,1);
      continue;
    }
    if(rock(q.x+q.vx*dt,q.y)&&!rock(q.x,q.y))q.vx*=-.4;
    q.vy+=380*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.turn+=dt*(8+Math.abs(q.vx)*.06);
    var pool=waterAt(q.x),floor=floorUnder(q.x,from+4)-5;
    if(pool&&q.y>pool.level){ripple(q.x,pool.level,'splash');fallenPests.splice(i,1);continue;}
    if(q.y<floor)continue;
    q.y=floor;placeCue(floorStuff(q.x,floor+5),q.x,q.y,1.2);
    if(q.vy>110){q.vy*=-.32;q.vx*=.45;}else{q.lies=true;q.t=0;q.turn=2;}
  }
}
function drawFallenPests(){
  fallenPests.forEach(function(q){
    var m=FALLEN_TURNS[Math.floor(q.turn)&3];
    ctx.save();ctx.translate(Math.round(q.x-camX),Math.round(q.y-camY));ctx.transform(m[0],m[1],m[2],m[3],0,0);ctx.drawImage(q.img,-20,-20);ctx.restore();
  });
}
