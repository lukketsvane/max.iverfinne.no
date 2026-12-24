const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fakeAudio } = require('./game-harness.cjs');
const { enter } = require('./light-trail-walker.cjs');
const { pair } = require('./light-pair.cjs');

// A quiet garden with ears: heard() gives the pitch of every noise since the last call.
function garden(stage) {
  const { h, g } = enter(stage, { classId: 'mech' }), noises = [], tones = [];
  h.window.AudioContext = fakeAudio(tones, noises); g.runActive = true; h.key('keydown', 'ArrowLeft'); h.key('keyup', 'ArrowLeft');
  g.gardenRaidT = g.krekSpawnT = 99; g.floatKrek = []; g.listenFeet(); noises.length = 0;
  const heard = () => noises.splice(0).filter(pitch => pitch > 100), near = (pitch, middle) => Math.abs(pitch / middle - 1) < .12;
  // Along the ground without the physics, so that only the feet are heard.
  const go = (way, speed) => { for (let done = 0; done < way; done += speed / 60) { g.P.x += speed / 60; g.P.vx = speed; g.P.y = g.surfaceY(g.P.x); g.P.grounded = true; g.listenFeet(); } return heard(); };
  return { h, g, heard, near, go, tones };
}

test('steps sound by the pace and by what lies underfoot', () => {
  const cave = garden(5), snow = garden(3);
  const walked = cave.go(100, 48), ran = cave.go(100, 88); assert.equal(walked.length, 5); assert.equal(ran.length, 3);
  assert.ok([...walked, ...ran].every(pitch => cave.near(pitch, 950)), `earth: ${walked}`);
  assert.ok(snow.go(60, 48).every(pitch => snow.near(pitch, 1500)), 'snow');
  const { g } = cave; assert.equal(g.floorStuff(g.P.x, g.surfaceY(g.P.x)), 'earth'); assert.equal(g.floorStuff(g.P.x, g.surfaceY(g.P.x) - 40), 'stone');
  g.P.vx = 0; for (let i = 0; i < 60; i++) g.listenFeet(); assert.deepEqual(cave.heard(), [], 'nobody hears a gardener who stands');
});

test('a landing and the rungs of a ladder sound once each, being carried elsewhere does not', () => {
  const { g, heard } = garden(5), y = g.surfaceY(g.P.x);
  Object.assign(g.P, { y: y - 20, vy: 150, grounded: false }); g.listenFeet(); assert.deepEqual(heard(), []);
  Object.assign(g.P, { y, vy: 0, grounded: true }); g.listenFeet(); assert.equal(heard().length, 1); g.listenFeet(); assert.deepEqual(heard(), []);
  g.P.st = 'ladder'; g.P.grounded = false; for (let i = 0; i < 43; i++) { g.P.y--; g.listenFeet(); } assert.equal(heard().length, 3);
  Object.assign(g.P, { st: 'free', vy: 200 }); g.listenFeet(); Object.assign(g.P, { x: g.P.x + 300, vy: 0, grounded: true }); g.listenFeet(); assert.deepEqual(heard(), []);
});

test('the quiet sounds take no place from the others, give way in a fight and stay near', () => {
  const { g, heard } = garden(5), other = kind => !!g.effectVoice(kind, 1e6, 0, 0, 0), step = (dx = 0) => { g.placeCue('earth', g.P.x + dx, g.P.y); return heard().length; };
  assert.equal(step(149), 1); assert.equal(step(151), 0, 'too far to hear');
  for (let i = 0; i < 20; i++) g.effectVoice('place:' + i, 1e6, 0, -1, 0);
  for (let i = 1; i < 5; i++) assert.ok(other('x' + i)); assert.equal(step(), 1);
  assert.ok(other('x5')); assert.equal(step(), 0, 'five others are enough');
  for (let i = 6; i <= 9; i++) assert.ok(other('x' + i), 'every place is still free for them'); assert.ok(!other('x10'));
});

test('a fire crackles for those who stand near it', () => {
  const { g, heard } = garden(5); let fire = null; g.lightsInView(l => { if (l.kind === 'fire') fire = l; }); assert.ok(fire, 'garden 5 has a fire in view');
  g.P.x = fire.x; for (let i = 0; i < 600; i++) g.listenFires(1 / 60);
  const pops = heard().length; assert.ok(pops > 30 && pops < 75, `${pops} in ten seconds`);
  g.P.x += 400; for (let i = 0; i < 600; i++) g.listenFires(1 / 60); assert.deepEqual(heard(), []);
  const lamp = garden(3), posts = []; lamp.g.camX = lamp.g.P.x - 60; lamp.g.lightsInView(l => posts.push(l)); const [post] = posts; assert.deepEqual(posts.map(l => l.kind), ['lantern']);
  lamp.g.P.x = post.x; for (let i = 0; i < 600; i++) lamp.g.listenFires(1 / 60); assert.deepEqual(lamp.heard(), [], 'a lantern burns without a sound');
  assert.ok(!fs.readFileSync(path.join(__dirname, '../place-sounds.inc.js'), 'utf8').includes('Math.random'), 'the dice of the game stay untouched');
});

test('friends are heard walking beside you', () => {
  const { host, phone, ids } = pair(5), noises = [], guest = phone.game; phone.window.AudioContext = fakeAudio([], noises); phone.key('keydown', 'ArrowLeft'); phone.key('keyup', 'ArrowLeft');
  guest.runActive = true; guest.coopState(JSON.parse(JSON.stringify(host.coopCapture())));
  const friend = guest.coop.members[ids[0]].draw = Object.assign({}, guest.P, { x: guest.P.x + 20, vx: 48, grounded: true, st: 'free' });
  guest.listenFeet(); noises.length = 0; for (let i = 0; i < 75; i++) { friend.x += .8; guest.listenFeet(); }
  assert.equal(noises.filter(pitch => pitch > 100).length, 3);
});
