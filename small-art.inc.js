// Small things painted pixel by pixel, each with a dark edge so that it shows on snow and in the dark alike, and the
// soft glow around whatever shines. Every picture is made once and kept.
function bakeArt(w,h,inks,paint){
  var sheet=document.createElement('canvas'),g,cell=[],i,x,edge=inks.length;sheet.width=w;sheet.height=h;g=sheet.getContext('2d');
  paint(function(x,y,ink){if(x>=0&&x<w&&y>=0&&y<h)cell[y*w+x]=ink;});
  for(i=0;i<w*h;i++){x=i%w;if(cell[i]===undefined&&(x&&cell[i-1]<edge||x<w-1&&cell[i+1]<edge||cell[i-w]<edge||cell[i+w]<edge))cell[i]=edge;}
  for(i=0;i<w*h;i++)if(cell[i]!==undefined){g.fillStyle=inks[cell[i]]||'#14100f';g.fillRect(i%w,i/w|0,1,1);}
  return sheet;
}
var SMALL_ART={
  seed:[['#f8ecb4','#dcc463','#a98a3c','#6b5425'],['..0..','.01..','.011.','01112','01123','.123.','..3..']],
  feathers:[['#fbf8e6','#cdd2c6','#8da2a2','#b39a63'],['......00','.....001','....0011','...00112','...0112.','..00112.','..0112..','..012...','..3.....','.3......','3.......']],
  embers:[['#fff0b0','#ffb443','#f07a2c','#b23c26'],['...3...','..32...','..322..','.3212..','.21123.','3211023','3210012','.210012','..2112.','...22..']],
  dew:[['#ffffff','#bfe6ec','#7fc0cc','#3f7f98'],['...1...','...2...','..122..','..122..','.12223.','1022223','1022223','1222233','.22233.','..333..']]
};
// The middle of a thing lies at x,y.
function drawSmallArt(name,x,y,flip){
  var a=SMALL_ART[name],rows=a[1],w=rows[0].length+2,h=rows.length+2;
  if(!a[2])a[2]=bakeArt(w,h,a[0],function(put){rows.forEach(function(row,j){for(var i=0;i<row.length;i++)if(row[i]!=='.')put(i+1,j+1,+row[i]);});});
  if(flip){ctx.save();ctx.translate(x+1,0);ctx.scale(-1,1);ctx.drawImage(a[2],-(w>>1),y-(h>>1));ctx.restore();}
  else ctx.drawImage(a[2],x-(w>>1),y-(h>>1));
}
// Light that hangs in the air around a thing: strongest at the thing itself, thinning out in dots without a rim.
var smallGlows={};
function drawGlow(x,y,r,rgb,strength){
  var key=r+':'+rgb,sheet=smallGlows[key];
  if(!sheet){
    sheet=smallGlows[key]=document.createElement('canvas');sheet.width=sheet.height=2*r+1;var g=sheet.getContext('2d');
    for(var j=-r;j<=r;j++)for(var i=-r;i<=r;i++){
      var d=1-Math.hypot(i,j)/(r+.5),step=d>0?Math.floor(d*d*6+LIGHT_DITHER[(j&3)<<2|i&3]/16):0;
      if(step){g.fillStyle='rgba('+rgb+','+(step/6).toFixed(2)+')';g.fillRect(i+r,j+r,1,1);}
    }
  }
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha*=strength;ctx.drawImage(sheet,x-r,y-r);ctx.restore();
}
