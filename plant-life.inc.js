// How a plant shows how it is doing: it turns brown as it sickens, bends when somebody brushes past or a blast goes off,
// and collapses when it dies. Only drawing: what grows, bites and climbs does not read any of this.
var plantSick=0,plantBend=0,plantTall=1,sickLeft=0,SICK_SHARE=[0,.36,.64,.9],SICK_BROWN=[142,112,68];
function sickLevel(health){return health>.85?0:health>.6?1:health>.35?2:3;}
// Towards the brown of the same brightness.
function sickColour(r,g,b,level){
  var light=r*.3+g*.59+b*.11-(SICK_BROWN[0]*.3+SICK_BROWN[1]*.59+SICK_BROWN[2]*.11),share=SICK_SHARE[level];
  return [r,g,b].map(function(v,i){return Math.round(v+(Math.max(0,Math.min(255,SICK_BROWN[i]+light))-v)*share);});
}
// A leaf in the colours of a sick plant. A few are made per picture, so a plant browns within a moment and nothing halts.
function plantPicture(img){
  if(!plantSick)return img;
  var made=img.sick||(img.sick=[]);if(made[plantSick])return made[plantSick];if(sickLeft<=0)return made[plantSick-1]||img;sickLeft--;
  var canvas=document.createElement('canvas'),g=canvas.getContext('2d',{willReadFrequently:true});canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;g.drawImage(img,0,0);
  var image=g.getImageData(0,0,canvas.width,canvas.height),px=image.data;
  for(var i=0;i<px.length;i+=4)if(px[i+3]){var c=sickColour(px[i],px[i+1],px[i+2],plantSick);px[i]=c[0];px[i+1]=c[1];px[i+2]=c[2];}
  g.putImageData(image,0,0);return made[plantSick]=canvas;
}
function stemColours(list){return plantSick?list.map(function(c){return 'rgb('+sickColour(parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16),plantSick)+')';}):list;}
// How far the top is pushed aside right now, in pixels: by gardeners and pests on the move, and by blasts.
function plantPush(p,gy,high){
  var push=0;
  function brush(x,y,vx){var near=1-Math.abs(x-p.x)/10;if(near>0&&y>gy-high&&y<gy+6)push+=Math.max(-1,Math.min(1,vx/60))*near*4;}
  runPlayers().forEach(function(a){brush(a.p.x,a.p.y,a.p.vx||0);});
  floatKrek.forEach(function(k){brush(k.x,k.y,k.vx||0);});
  booms.forEach(function(b){
    if(b.poof||b.ring||b.strike)return;
    var reach=(b.radius||BLAST_R)+46,near=1-Math.hypot(b.x-p.x,b.y-gy+high/2)/reach;
    if(near>0)push+=(p.x<b.x?-1:1)*near*9*Math.exp(-3.4*b.t)*Math.cos(b.t*11);
  });
  return Math.max(-7,Math.min(7,push))*Math.min(1,high/46);
}
