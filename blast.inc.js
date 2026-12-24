// A blast is a heap of burning balls that fly apart, cool from white to red and burn out, and a few puffs of smoke that
// rise from it. Floors and ceilings turn them aside. In water it throws up a column of spray instead. Only drawing.
var FIRE_INK=['#fff6d0','#ffe08a','#ffb443','#f07a2c','#c2432a','#7a2f24','#43292a'].map(blastInk);
var SPRAY_INK=['#eaf5f7','#a9cbd8','#6c9ab0','#46708a'].map(blastInk),SMOKE_INK=['#7d7873','#4d494d','#312e35'].map(blastInk);
var BLAST_W=96,BLAST_H=128,BLAST_X=48,BLAST_Y=92,blastView=null;
// A colour as one number, the way the picture's memory wants it.
function blastInk(c){return (255<<24|parseInt(c.slice(5,7),16)<<16|parseInt(c.slice(3,5),16)<<8|parseInt(c.slice(1,3),16))>>>0;}
function makeBlastView(){
  var canvas=document.createElement('canvas'),image=new ImageData(BLAST_W,BLAST_H),rough=new Float32Array(4096);
  canvas.width=BLAST_W;canvas.height=BLAST_H;
  // Soft lumps, 64 by 64 and seamless, that tear the fire, the smoke and the spray.
  [8,4].forEach(function(cell,o){
    var m=64/cell,grid=[];for(var k=0;k<m*m;k++)grid.push(h2(k%m+o*31,(k/m|0)+o*17));
    for(var i=0;i<4096;i++){
      var gx=(i&63)/cell,gy=(i>>6)/cell,ix=gx|0,iy=gy|0,fx=gx-ix,fy=gy-iy,jx=(ix+1)%m,jy=(iy+1)%m;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);
      rough[i]+=((grid[iy*m+ix]*(1-fx)+grid[iy*m+jx]*fx)*(1-fy)+(grid[jy*m+ix]*(1-fx)+grid[jy*m+jx]*fx)*fy)*(o?.35:.65);
    }
  });
  return {canvas:canvas,g:canvas.getContext('2d'),image:image,px:new Uint32Array(image.data.buffer),deep:new Float32Array(BLAST_W*BLAST_H),rough:rough};
}
// The nearest floor below and ceiling above a blast, looked up once.
function blastRoom(b){
  if(b.room)return b.room;
  var roof=-1e6,x=b.x,y=b.y-6;
  stageLayout().platforms.forEach(function(p){var under=p.y+(p.solid?p.h:p.depth||6);if(x>=p.x&&x<=p.x+p.w&&under<=y&&under>roof)roof=under;});
  return b.room={floor:floorUnder(x,y)-b.y,roof:roof-b.y};
}
function drawBlast(b,sx,sy){
  if(typeof ImageData!=='function')return;
  var V=blastView||(blastView=makeBlastView()),px=V.px,deep=V.deep,rough=V.rough,t=b.t,room=blastRoom(b),seed=b.seed||b.x*.37,reach=b.wide||(b.poof?(b.big?8:5):(b.radius||BLAST_R)*.6),i,j;
  px.fill(0);deep.fill(-1e6);
  function ball(j,x,y,r,near,ragged,shade){
    if(y+r*.7>room.floor){y=room.floor-r*.7;x*=1.2;}
    if(y-r<room.roof){x+=(x<0?-1:1)*(room.roof-y+r)*.9;y=room.roof+r;}
    var x0=Math.max(0,Math.ceil(x-r+BLAST_X)),x1=Math.min(BLAST_W-1,x+r+BLAST_X),y1=Math.min(BLAST_H-1,y+r+BLAST_Y),ox=j*37-Math.round(x)-BLAST_X,oy=j*23-Math.round(y)-BLAST_Y;
    for(var yy=Math.max(0,Math.ceil(y-r+BLAST_Y));yy<=y1;yy++)for(var xx=x0,v=(yy-BLAST_Y-y)/r;xx<=x1;xx++){
      var u=(xx-BLAST_X-x)/r,k=rough[((yy+oy)&63)<<6|(xx+ox)&63],q=1-u*u-v*v-k*ragged;if(q<=0)continue;
      var z=Math.sqrt(q),i=yy*BLAST_W+xx;if(near+z*r<=deep[i])continue;
      var c=shade(u,v,z,k,LIGHT_DITHER[(yy&3)<<2|xx&3]/16);if(c){deep[i]=near+z*r;px[i]=c;}
    }
  }
  function drop(x,y,c){if(y<room.roof)return;x=Math.round(x)+BLAST_X;y=Math.round(y)+BLAST_Y;if(x>=0&&x<BLAST_W&&y>=0&&y<BLAST_H)px[y*BLAST_W+x]=c;}
  if(b.wet){
    var high=reach*11*t*Math.max(0,1-t*1.6),wide=reach*(.5+t*.6);
    for(i=-Math.ceil(wide);i<=wide;i++){
      var side=Math.abs(i)/wide,top=high*(1-side*side)*(.35+1.1*rough[((i*2+90)&63)+(Math.floor(t*22)&63)*64]);
      for(j=0;j<top;j++){var part=j/top,torn=rough[((i*2+30)&63)+(Math.round(j*1.6-t*50)&63)*64]-part*.45-t*.35;if(torn>=0)drop(i,-j,SPRAY_INK[torn<.09?0:torn<.2?1:part<.3||torn>.4?3:2]);}
    }
    for(j=0;j<46;j++){
      var out=h1(seed+j*1.7)*2-1,vy=-(50+reach*8*h1(seed+j*2.9)*(1-Math.abs(out)*.45)),s0=t-h1(seed+j*4.3)*.09,dx=out*reach*4.2*s0,dy=vy*s0+190*s0*s0;if(s0<=0||dy>0)continue;
      drop(dx,dy,SPRAY_INK[j%3]);if(j%2&&Math.abs(vy+380*s0)>60)drop(dx,dy-1,SPRAY_INK[1+j%3]);
    }
  }
  for(j=0;j<(b.wet||b.poof?0:12);j++){
    var a=seed+j*2.39996,f=Math.sqrt((j+.5)/12),h=h1(seed+j*3.1),far=reach*f*(.75+.5*h)*(1-Math.exp(-16*t));
    var heat=1.15-t*(2.4+1.9*f+1.7*h),r=(3.2+reach*.3*(1.2-f*.5))*(1-Math.exp(-34*t))*Math.max(0,Math.min(1,(heat+.22)*4));if(r<1.2)continue;
    ball(j,Math.cos(a)*far*1.15,Math.sin(a)*far*.9-Math.max(0,t-.08)*(26+20*h),r,h*4-f*2,.25,function(u,v,z,k,dot){return FIRE_INK[Math.max(0,Math.min(6,(1.3-heat-z*.55+(k-.5)*.5+v*.12)*5.4+dot*.8|0))];});
  }
  // Every puff swells, rises at its own pace and thins out from its edge inwards.
  var ink=b.poof?(b.cloud||groundInk()).map(blastInk):SMOKE_INK;
  for(j=0;j<(b.wet?0:b.wide?9:b.poof?4:7);j++){
    var s=t-(b.poof?-.04:.1+j*.02),e=h1(seed+j*5.3),w=seed+j*2.39996,life=b.poof?.34+.1*e:.65+.5*e,age=s/life;if(s<=0||age>=1)continue;
    ball(j+40,Math.cos(w)*reach*(.25+.7*h1(seed+j*9.1))*(1-Math.exp((b.wide?-16:-6)*s))+worldWeather.wind*s*s*14,-Math.abs(Math.sin(w))*reach*.35-(b.poof?15:30+26*e)*(1-Math.exp(-1.5*s)),(b.wide?3+b.wide*.2*e:(b.poof?2:3.4)+(b.poof?3:2.4)*e)*(1-Math.exp(-12*s))*(1+age*.7),-30+e*4,.3,function(u,v,z,k,dot){
      if(z*1.5*(1-age*age)+(k-.5)*.7<dot*.85+age*.45)return 0;
      var lit=z*.4-v*.6-u*.25+(.5-k)*.8;
      return !b.poof&&t<.34&&v>-.1&&lit<.5?FIRE_INK[5]:ink[lit>.8?0:lit>.3||b.poof&&!b.wide?1:2];
    });
  }
  V.g.putImageData(V.image,0,0);ctx.drawImage(V.canvas,sx-BLAST_X,sy-BLAST_Y);
}
