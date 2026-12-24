'use strict';

const DT = 1 / 60;

// The slowest gardener walks to the foot of each step the guide names, then hops, climbs or drops, and knows nothing else.
// A function names the spot anew in every frame and none once they are there; at a spot to jump at they jump.
function follow(g, target, top = 48) {
  const P = g.P; let step = null, spot = target;
  const toward = x => Math.abs(x - P.x) < 1.5 ? 0 : Math.sign(x - P.x);
  for (let t = 0; t < 90; t += DT) {
    g.tSec += DT; g.growGuideMap();
    if (typeof target === 'function') { const next = target(); if (P.grounded && !next) return t; spot = next || spot; }
    else if (P.grounded && Math.abs(P.x - spot.x) <= 10 && Math.abs(P.y - spot.y) <= 6) return t;
    let axis = 0, climb = 0;
    if (P.st === 'ladder') { climb = step && step.y < step.fy ? -1 : 1; if (step && step.y < step.fy ? P.y < step.y - 1 : P.y > step.y - 5) { axis = step && Math.sign(step.x - step.fx) || 1; climb = 1; } }
    else if (!P.grounded) axis = step ? toward(step.x) : spot.jump ? toward(spot.x) : 0;
    else {
      const way = g.guideWay(spot.x, spot.y);
      if (!way) return 'no known way';
      step = way.first;
      if (!step) { axis = toward(spot.x); if (spot.jump && Math.abs(P.x - spot.x) < 3) { g.heldUp = true; g.doJump(false); } }
      else if (Math.abs(P.x - step.fx) >= (step.ladder && Math.abs(P.y - step.fy) < 4 ? 6 : 2)) axis = toward(step.fx); // A ladder is in reach a little before.
      else if (step.ladder) climb = step.y < step.fy ? -1 : 1;
      else {
        const fall = step.y - step.fy;
        axis = Math.sign(step.x - P.x);
        if (fall <= 6 || Math.abs(step.x - step.fx) > 40 * Math.sqrt(2 * fall / 430) + 2) { g.heldUp = true; g.doJump(false); }
      }
    }
    g.heldL = axis < 0; g.heldR = axis > 0; g.heldDown = climb > 0;
    if (climb) g.heldUp = climb < 0; else if (P.vy > 0 || P.grounded && !step) g.heldUp = false;
    // Whoever runs slows down in front of the edge they step or jump off.
    g.updatePlayer(DT, { axis, top: P.grounded && Math.abs(P.x - (step ? step.fx : spot.x)) > 12 ? top : 48 });
  }
  return 'out of time';
}

module.exports = { follow, DT };
