const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, plot } = require('./game-harness.cjs');
const ids = [1, 2, 3].map(i => `${i}`.repeat(8) + '-' + `${i}`.repeat(4) + '-4' + `${i}`.repeat(3) + '-8' + `${i}`.repeat(3) + '-' + `${i}`.repeat(12));

// Someone new pressed Play while the host's phone was locked: the server made them host of a garden they have never seen.
function away(world, elapsed, classes = ['mech', 'herbalist', 'bulwark']) {
  const members = classes.map((classId, i) => ({ id: ids[i], slot: i + 1, ready: true, classId }));
  const peers = members.map((me, i) => {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 50 + i }), pending = [], back = [];
    // The first two were there from the start, the third is new.
    const network = { host: i !== 1, user: { id: me.id }, pending, room: { id: 'room', host: i === 2 ? me.id : ids[0], members: i === 2 ? members : members.slice(0, 2) }, action(type, data = {}) { pending.push({ id: pending.length + 1, type, ...data }); return true; }, handBack() { back.push(h.game.runElapsed); }, tick() {}, fail(reason) { throw Error(reason); } };
    h.game.beginCoop(network); return { ...h, g: h.game, network, pending, back };
  });
  const [old, mate, fresh] = peers, copy = value => JSON.parse(JSON.stringify(value));
  Object.assign(old.g.rogueRun, { world, level: 8 }); Object.assign(old.g, { activeStageLayout: null, runElapsed: elapsed, gardenPlots: [plot({ id: 1, x: 40, growth: .8 })] });
  for (let i = 0; i < 40; i++) old.g.coopCapture();
  mate.g.coopState(copy(old.g.coopCapture())); assert.equal(mate.g.rogueRun.world, world);
  const roster = { ...fresh.network.room, host: ids[2] }; old.network.host = false; for (const p of [old, mate]) p.g.coopRoster(roster);
  const show = p => p.g.coopState(copy(fresh.g.coopCapture())), answer = (i, p) => fresh.g.coopInput(ids[i], { avatar: copy(p.g.coopAvatar()), actions: copy(p.pending) });
  return { old, mate, fresh, roster, show, answer, copy };
}

test('a run stays when somebody new becomes host while its own host is away', () => {
  const { old, mate, fresh, roster, show, answer, copy } = away(9, 300);
  fresh.g.runElapsed = 12;
  for (const [i, p] of [[0, old], [1, mate]]) {
    show(p); show(p);
    assert.equal(p.g.rogueRun.world, 9, 'nobody is thrown back to the first garden'); assert.equal(p.g.gardenPlots.length, 1);
    assert.deepEqual(p.pending.map(a => a.type), ['run'], 'it asks once');
    answer(i, p); assert.equal(fresh.back.length, i + 1, 'and the new host hands the garden back');
  }
  // The server makes the teammate host; the newcomer comes back as a guest like any other.
  mate.network.host = true; mate.g.coopRoster({ ...roster, host: ids[1] }); assert.ok(mate.g.coop.host); mate.g.coopJoin(ids[2], { classId: 'bulwark' });
  fresh.network.host = false; fresh.g.coopRoster({ ...roster, host: ids[1] });
  fresh.g.coopState(copy(mate.g.coopCapture()));
  assert.equal(fresh.g.rogueRun.world, 9); assert.equal(fresh.g.rogueRun.level, 8); assert.equal(fresh.g.gardenPlots.length, 1);
  assert.ok(Math.abs(fresh.g.P.x - mate.g.P.x) < 60, 'beside the others');
});

test('a run of three minutes is not taken from its players, and whoever comes back later joins it at once', () => {
  const { old, fresh, show, answer } = away(9, 900);
  fresh.g.runElapsed = 181; show(old);
  assert.equal(old.pending.length, 0); assert.equal(old.g.rogueRun.world, 1, 'not left behind in a garden that stands still');
  old.pending.push({ id: 1, type: 'run', elapsed: 900 }); answer(0, old); assert.equal(fresh.back.length, 0);
});

test('of two short runs the longer one stays', () => {
  const { old, fresh, show, answer } = away(2, 20);
  fresh.g.runElapsed = 40; show(old); assert.equal(old.g.rogueRun.world, 1);
  old.pending.push({ id: 1, type: 'run', elapsed: 20 }); answer(0, old); assert.equal(fresh.back.length, 0);
});

test('a class with counted casts is not shut out by the counts of the run it gave up', () => {
  for (const classId of ['runner', 'bulwark', 'herbalist']) {
    const { old, fresh, roster, copy } = away(9, 300, ['mech', 'polge', classId]);
    const own = fresh.g.coop.members[ids[2]]; Object.assign(own, { attackTag: 7, secondaryTag: 3, utilityTag: 2, skillTag: 1 }); fresh.g.coopCapture();
    old.network.host = true; old.g.coopRoster({ ...roster, host: ids[0] }); old.g.coopJoin(ids[2], { classId });
    fresh.network.host = false; fresh.g.coopRoster({ ...roster, host: ids[0] });
    fresh.g.coopState(copy(old.g.coopCapture())); assert.equal(fresh.g.rogueRun.world, 9, classId);
  }
});

test('of two copies of one run the open garden counts, and nobody waits in a garden that stands still', () => {
  // Both phones were locked for long, this teammate's first. They come back first too and open the garden again.
  const { old, mate, copy } = away(9, 300);
  old.g.runElapsed = 900; for (let i = 0; i < 3000; i++) old.g.coop.snapshotRevision++; old.g.rogueRun.world = 12; old.g.activeStageLayout = null;
  const both = old.network.room.members, open = { id: 'next', host: ids[1], members: both };
  mate.network.host = true; mate.g.coopRoster({ ...open, members: both.slice(1) }); mate.g.coopRoster(open); mate.g.coopJoin(ids[0], { classId: 'mech' });
  old.g.coopRoster(open); old.g.coopState(copy(mate.g.coopCapture()));
  assert.equal(old.g.rogueRun.world, 9); assert.equal(old.g.gardenPlots.length, 1); assert.deepEqual(old.pending, []);
  // A frame that was only a moment late changes nothing.
  const late = copy(mate.g.coopCapture()); mate.g.gardenSeeds = 7; old.g.coopState(copy(mate.g.coopCapture())); assert.equal(old.g.gardenSeeds, 7);
  old.g.runElapsed = late.elapsed + 1; old.g.coopState(late); assert.equal(old.g.gardenSeeds, 7);
});
