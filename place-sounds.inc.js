// The quiet sounds of a place: steps by what lies underfoot, the rungs of a ladder, drips in the deep gardens and fires that
// crackle. They tell nothing the picture does not show, stay far below every other sound and give way when much is going on.
// Noise: loudness, length, from, to, filter. Tones: from, to, loudness, length, wave, delay.
var PLACE_CUES={
  earth:{noise:[.085,.06,950,340,'lowpass']},
  stone:{noise:[.046,.036,1700,900,'bandpass'],tones:[[240,170,.018,.034,'triangle']]},
  wood:{noise:[.02,.04,900,380,'lowpass'],tones:[[230,150,.02,.055,'triangle']]},
  metal:{noise:[.015,.026,2300,1500,'bandpass'],tones:[[640,610,.009,.09,'sine'],[985,960,.004,.07,'sine']]},
  snow:{noise:[.046,.085,1500,2300,'bandpass']},
  water:{noise:[.024,.12,750,1500,'bandpass'],tones:[[430,300,.008,.07,'sine',.02]]},
  drip:{tones:[[1250,820,.013,.05,'sine'],[1250,820,.0055,.05,'sine',.17],[1250,820,.0022,.05,'sine',.36]]},
  crackle:{noise:[.06,.016,2600,1700,'bandpass']},
  snap:{noise:[.06,.03,1500,800,'bandpass'],tones:[[520,240,.015,.02,'triangle']]}
};
// What the soil and the ledges of each garden are made of.
var FLOOR_STUFF=['earth wood','stone wood','snow metal','stone wood','earth stone','earth stone','earth earth','stone metal','earth earth','earth wood','snow snow','earth wood','stone wood','snow snow','earth wood','earth stone','snow wood','stone metal','earth earth','stone stone'];
function floorStuff(x,y){return isolatedRelicMode()||masterMapMode()?'earth':FLOOR_STUFF[worldLevel()-1].split(' ')[y<bodyFloorY(x,y)-3?1:0];}
function placeCue(kind,x,y,loud){
  try{
    var ac=socialTone.ac,cue=PLACE_CUES[kind];if(!ac||ac.state!=='running')return;
    var v=effectVoice('place:'+kind,.1,.03,-1,Math.hypot(x-P.x,y-P.y)),pitch,n=cue.noise;if(!v)return;
    pitch=1+v.variant*2;v.volume*=loud||1;
    if(n)effectNoise(v,n[0],n[1],n[2]*pitch,n[3]*pitch,n[4]);
    (cue.tones||[]).forEach(function(t){effectTone(v,t[0]*pitch,t[1]*pitch,t[2],t[3],t[4],t[5]||0);});
  }catch(e){}
}
var placeFeet={},placeRolls=0;
// A step every twenty pixels, every thirty at a run; a landing sounds the harder the longer the fall was.
function listenFeet(){
  var next={};
  shownGardeners().forEach(function(who){
    var p=who.p,was=placeFeet[who.id],ladder=p.st==='ladder',now=next[who.id]={x:p.x,y:p.y,vy:p.vy,ground:p.grounded,ladder:ladder,way:was?was.way:0},far;
    if(!was||Math.abs(p.x-was.x)>40||Math.abs(p.y-was.y)>60)return;
    if(ladder){now.way+=Math.abs(p.y-was.y);if(now.way>=14){now.way=0;placeCue(floorStuff(p.x,-1e6)==='metal'?'metal':'wood',p.x,p.y,.8);}return;}
    if(!p.grounded)return;
    var stuff=p.wet&&waterAt(p.x)?'water':floorStuff(p.x,p.y),runs=Math.abs(p.vx)>54;
    if(!was.ground&&!was.ladder){now.way=0;if(was.vy>60)placeCue(stuff,p.x,p.y,Math.min(2.4,.9+was.vy/170));return;}
    now.way+=Math.abs(p.x-was.x);far=runs?30:20;
    if(now.way>=far){now.way=0;placeCue(stuff,p.x,p.y,runs?1:.7);}
  });
  placeFeet=next;
}
function listenFires(dt){
  if(!isolatedRelicMode()&&!masterMapMode())lightsInView(function(l){
    if(l.kind!=='fire'||h1(++placeRolls*1.37)>dt*5)return;
    placeCue(placeRolls%9?'crackle':'snap',l.x,surfaceY(l.x),.4+.6*h1(placeRolls*.71));
  });
}
