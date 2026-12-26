// Small things painted pixel by pixel, each with a dark edge so that it shows on snow and in the dark alike, and the
// soft glow around whatever shines. Every picture is made once and kept.
function bakeArt(w,h,inks,paint){
  var sheet=document.createElement('canvas'),g,cell=[],i,x,edge=inks.length;sheet.width=w;sheet.height=h;g=sheet.getContext('2d');
  paint(function(x,y,ink){if(x>=0&&x<w&&y>=0&&y<h)cell[y*w+x]=ink;});
  for(i=0;i<w*h;i++){x=i%w;if(cell[i]===undefined&&(x&&cell[i-1]<edge||x<w-1&&cell[i+1]<edge||cell[i-w]<edge||cell[i+w]<edge))cell[i]=edge;}
  for(i=0;i<w*h;i++)if(cell[i]!==undefined){g.fillStyle=inks[cell[i]]||'#14100f';g.fillRect(i%w,i/w|0,1,1);}
  return sheet;
}
// The same outline and registration as the garden gifts. A ripe fruit and the
// live egg split open, so the next target is recognisable without colour too.
var BRASS_INK=['#fff0b0','#e7b456','#b27439','#704636','#e9dfc2','#a29d86','#515958','#91ac60','#435846'];
var WATER_INK=['#ffffff','#bfe6ec','#72d5d8','#367e91','#e9dfc2','#a29d86','#515958','#91ac60','#435846'];
var SMALL_ART={
  seed:[['#f8ecb4','#dcc463','#a98a3c','#6b5425'],['..0..','.01..','.011.','01112','01123','.123.','..3..']],
  feathers:[['#fbf8e6','#cdd2c6','#8da2a2','#b39a63'],['......00','.....001','....0011','...00112','...0112.','..00112.','..0112..','..012...','..3.....','.3......','3.......']],
  embers:[['#fff0b0','#ffb443','#f07a2c','#b23c26'],['...3...','..32...','..322..','.3212..','.21123.','3211023','3210012','.210012','..2112.','...22..']],
  dew:[['#ffffff','#bfe6ec','#7fc0cc','#3f7f98'],['...1...','...2...','..122..','..122..','.12223.','1022223','1022223','1222233','.22233.','..333..']],
  wick:[BRASS_INK,[
    '...1.','..11.','..012','.1012','10012','10012','.112.','..3..','.404.','.454.','.455.','.456.','45556'
  ]],
  spindle:[BRASS_INK,[
    '....1....','411101115','.6555556.','..54446..','..44554..','..54445..','..45554..','..54446..','.6333336.','112212221','....2....'
  ]],
  fruit:[BRASS_INK,[
    '.....777.','...3.78..','....38...','.011.112.','100111122','101111122','111111223','211112223','.2222233.','..33333..','.........'
  ]],
  ripe:[WATER_INK,[
    '.....777.','...3.78..','....38...','.011.112.','101222223','112.0.223','12.000.23','322.0.233','.3222233.','..33333..','.........'
  ]],
  voice:[BRASS_INK,[
    '...77....','....8....','..01112..','.0111112.','011111122','222222223','..04045..','..4...5..','..4...5..','..45556..','.8755688.'
  ]],
  hushed:[BRASS_INK,[
    '.........','.........','.........','...778...','....8....','..57778..','.5777788.','777778888','888888886','..55566..','.8755688.'
  ]],
  gearSeed:[BRASS_INK,[
    '.....4.....','..5.515.5..','...11.11...','..1..0..2..','.1..001..2.','412.011.215','.2..112..2.','..2..2..2..','...22.22...','..6.626.6..','.....6.....'
  ]],
  egg:[BRASS_INK,[
    '...5...','..455..','..455..','.45455.','.45556.','.55566.','.56666.','23.6.32','.32323.','..333..','.......'
  ]],
  liveEgg:[WATER_INK,[
    '...0...','..101..','..212..','.12021.','.2.0.2.','.21012.','.32123.','53.3.35','.65656.','..666..','.......'
  ]],
  bed:[BRASS_INK,['.77...77.','..87.78..','...787...','214151412','.6333336.']],
  bud:[BRASS_INK,[
    '...0...','..010..','.01112.','.11212.','7.212.7','77.2.78','.77888.','..787..','...8...'
  ]],
  lantern:[BRASS_INK,[
    '..545..','.5...6.','.41112.','2122223','.30403.','.30003.','.31013.','2133323','..121..'
  ]],
  hotLantern:[['#fff0b0','#ff954e','#e65436','#7c3428','#fffbe6','#b27439','#704636'],[
    '..545..','15.0.61','.41012.','2100023','1304031','.30003.','.31013.','2133323','..121..'
  ]],
  dart:[['#ffffff','#c8f3d9','#80d1b1','#48897d','#f5d895'],['..41.','.4112','10223','.223.','..3..']]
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
