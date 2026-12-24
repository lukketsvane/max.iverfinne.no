'use strict';

const { loadGame } = require('./game-harness.cjs');

// A host and a guest in the same garden; sync() hands the guest what the host sends.
function pair(stage) {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const room = { id: 'lights', difficulty: 'medium', host: ids[0], members: ids.map((id, i) => ({ id, slot: i + 1, classId: ['mech', 'bulwark'][i] })) };
  const benches = ids.map(id => {
    const h = loadGame({ __pictures: true, __scenes: true, __randomSeed: 42 }), g = h.game;
    g.beginCoop({ room, user: { id }, host: id === ids[0], tick() {}, action() { return true; } });
    return h;
  });
  const [host, guest] = benches.map(h => h.game), sync = () => guest.coopState(JSON.parse(JSON.stringify(host.coopCapture())));
  Object.assign(host.rogueRun, { world: stage, clearedWorld: 0 });
  Object.assign(host, { activeStageLayout: null, gardenRaidActive: false, bossEvent: null });
  // Where the host sees the guest, with the feet 12 px below that spot.
  const place = q => {
    host.coopInput(ids[1], { avatar: JSON.parse(JSON.stringify(guest.coopAvatar())), actions: [] });
    Object.assign(host.coop.members[ids[1]].avatar, { x: q.x, y: q.y + 12, world: stage });
  };
  // One picture of the guest's own game, with everything the guest's device does by itself.
  const guestFrame = () => benches[1].tick(1000 / 60);
  return { ids, room, host, guest, sync, place, guestFrame };
}

module.exports = { pair };
