// What a strike looks like. Amber marks on the floor show how far it reaches and fill up until it lands. Then thorny roots
// break through the ground, a spore bursts into a cloud, or a gust drives the dust apart. Only drawing.
var THORN_W=24,THORN_H=24,THORN_INK=['#efdcaa','#b48a5a','#7c553a','#4a3226'],SPORE_CLOUD=['#e6d9f0','#ab94c4','#6f5a89'],thornSheet=null;
// Six roots of different height and bend, side by side, each with its foot in the middle of the lowest row.
function thornHeight(v){return 14+v%3*3;}
function bakeThorns(){
  return bakeArt(THORN_W*6,THORN_H,THORN_INK,function(put){
    for(var v=0;v<6;v++)for(var y=0,high=thornHeight(v),bend=(v%2?-1:1)*(2+h1(v*3.7)*3);y<high;y++){
      var up=y/high,mid=THORN_W*(v+.5)+bend*up*up*1.6+Math.sin(up*6+v)*1.2*up,half=2.4*(1-up)+.35,row=THORN_H-1-y;
      for(var x=Math.round(mid-half);x<=Math.round(mid+half);x++)put(x,row,y>high-3?0:x<mid-half*.45?1:x>mid+half*.35?3:2);
      if(y>2&&y<high-3&&(y+v)%4===0){
        var side=(y+v)%8?1:-1,edge=Math.round(mid+side*(half+.6));
        put(edge,row,1);put(edge+side,row,1);put(edge+side,row-1,0);
      }
    }
  });
}
// The floor under every column a strike reaches. Far above any floor, or in front of a wall, it lies in the air where it was aimed.
function strikeFloor(h){
  if(!h.floor){h.floor=[];for(var k=-h.r;k<h.r;k++){var y=floorUnder(h.x+k,h.y-10);h.floor.push(Math.abs(y-h.y)>20?h.y:y);}}
  return h.floor;
}
function drawStrike(h,t){
  // A friend hears of a strike ten times a second and draws what lies in between.
  if(h.seen==null&&coopGuest())h.seen=t;
  var ahead=h.seen==null?0:Math.min(.15,t-h.seen),tell=h.tell>0?Math.max(.001,h.tell-ahead):0,age=h.tell>0?0:.45-Math.max(0,h.life-ahead);
  var floor=strikeFloor(h),r=h.r,ox=Math.round(h.x-camX)-r,oy=camY,near=h.total?1-tell/h.total:1,ink=groundInk(),n,k,x,y;
  function ground(k){return Math.round(floor[Math.max(0,Math.min(2*r-1,Math.round(k)))]-oy);}
  if(tell>0){
    // Two pixels in four at first, a full line at the end, on a dark line that shows on snow too.
    var on=near>.8?4:near>.45?3:2;
    for(k=0;k<2*r;k++)if(k%4<on||k>2*r-3){
      y=ground(k);ctx.fillStyle='#0f1416';ctx.fillRect(ox+k,y-1,1,1);
      ctx.fillStyle=tell<.3?'#ffd98c':'#d5ad63';ctx.fillRect(ox+k,y-2,1,1);
    }
  }
  if(h.type==='spore'){
    if(tell>0){
      // The spore trails dust along its way.
      for(n=4;n>=0;n--){
        var q=hazardPosition({tell:tell,total:h.total,x:h.x,y:h.y,sx:h.sx,sy:h.sy},-n*.045);x=Math.round(q.x-camX);y=Math.round(q.y-camY);
        if(n){ctx.fillStyle=SPORE_CLOUD[n>2?2:1];ctx.fillRect(x+(n%2),y+(n>>1),n<3?2:1,1);continue;}
        ctx.fillStyle='#2a2038';ctx.fillRect(x-2,y-3,5,7);ctx.fillRect(x-3,y-2,7,5);
        ctx.fillStyle='#8a72a6';ctx.fillRect(x-1,y-2,3,5);ctx.fillRect(x-2,y-1,5,3);
        ctx.fillStyle='#e6d9f0';ctx.fillRect(x-1,y-2,2,1);ctx.fillRect(x-2,y-1,1,2);ctx.fillStyle='#f2c46a';ctx.fillRect(x+1,y,1,1);ctx.fillRect(x,y+1,1,1);
      }
    }else drawBlast({x:h.x,y:h.y,t:age,poof:true,cloud:SPORE_CLOUD,wide:r,seed:h.id},ox+r,Math.round(h.y-camY));
  }else if(h.type==='gust'){
    if(tell<=0){
      // Air that beats down on the ground: dust flies up, and two waves part to either side.
      drawBlast({x:h.x,y:h.y,t:age,poof:true,wide:r,seed:h.id},ox+r,Math.round(h.y-camY));
      for(n=0;n<4;n++)for(k=0;k<13;k++){
        var side=n%2?1:-1,out=(n>>1)*6+age*75+Math.sin((k+2)/14*Math.PI)*4;if(out>r+7||(k+n)%13<age*26)continue;
        ctx.fillStyle=n<2?'#e3f0ee':'#9fc0c6';ctx.fillRect(ox+r+Math.round(side*out),ground(r+side*out)-2-k,1,1);
      }
    }
  }else{
    if(!thornSheet)thornSheet=bakeThorns();
    // The tips push up through the cracks, duck just before the strike, shoot out and sink back into the ground.
    var stems=Math.max(3,Math.round(r/2.8)),out=tell>.12?1+near*near*5:tell>0?1:h.absorbed?5*(1-age/.45):age<.28?THORN_H*Math.min(1,(age+.02)/.07):THORN_H*(1-Math.pow((age-.28)/.17,2));
    for(n=0;n<stems;n++){
      k=3+(2*r-7)*n/(stems-1);var v=(h.id*5+n*(n%2?1:4))%6,shake=tell>0&&tell<h.total*.6?Math.round(Math.sin(t*46+n*2)*.7):0;
      if(n&&n<stems-1)k+=Math.round(h1(h.id+n*3.3)*3-1.5);
      var high=thornHeight(v),show=Math.round(Math.min(high,out*(tell>0?.6+.5*h1(n+h.id):1)));
      if(show>0)ctx.drawImage(thornSheet,v*THORN_W,THORN_H-high,THORN_W,show,ox+Math.round(k)-THORN_W/2+shake,ground(k)-show,THORN_W,show);
    }
  }
  if(h.type==='root'&&(tell<=0||near>.3))for(n=0;n<10;n++){
    // Crumbs of the floor hop while it cracks and fly when it breaks.
    var wait=tell>0?(t*2.6+h1(n*3.1+h.id))%1*.16:age,fly=tell>0?18+near*14:58+50*h1(n*7.7+h.id);
    y=fly*wait-210*wait*wait;if(y<0)continue;
    k=r+(h1(n*5.9+h.id)*2-1)*r*.85+(tell>0?0:(h1(n*2.3+h.id)-.5)*70*wait);if(k<-6||k>2*r+6)continue;
    ctx.fillStyle=ink[n%3];ctx.fillRect(ox+Math.round(k),ground(k)-1-Math.round(y),n%4?1:2,1);
  }
}
