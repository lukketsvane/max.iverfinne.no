# Light trails

After a wave, choosing a gift can start a short chase: catch each firefly before its time runs out, then bring the last one home to your plant. On the flat MASTER room the three lights stood on the floor. In the gardens they lead over the ledges and ladders, so each wave gives a reason to climb.

## Rules

- A chase starts when a gardener takes a wave's gift, the garden has no shield, and at least eight seconds remain before the next wave (always after the last wave). Each wave offers one.
- The trail starts at the plant. Every light is one hop, one ground step or one ladder from the last, and never further than the slowest gardener can jump without upgrades (`MaxStageLayout.hopable(0, …)`). The last light goes home to the plant.
- The highest light never hangs where rock closes the air for the throw. Such a ledge can still be a step on the way.
- Later waves lead further. The climb goes on until it is 70, 140 or 210 px long, as far as the garden allows.
- Ledges and ladders come first. A step in the ground counts only where neither is within reach. With nothing to climb, the lights run along the plant's own floor and end in a jump.
- Every light has its own time: 3 seconds plus one second for each 30 px.
- The light after the next one glows dimly, so the route can be planned. After that comes the plant.
- The next wave, patrol pests and any roaming guardian wait until the chase ends. Waking the garden's guardian ends it.
- Any teammate can catch the lights on the way up. The last one heals and waters every living plant and blocks the next hit to one of them.

## The flight home

- The highest light throws everyone within 40 px of it into the air like a bounce bloom (212 px/s, about 52 px). From there the lights carry them in one flight: they sink at 45 px/s at most and pass through one-way ledges, but not through rock. It ends where they land. Holding down lets go, and near a ladder it takes the ladder.
- Sparks hang 26 px to the left and right of the straight line home, one for every 40 px of height. Flying straight catches about a quarter of them, steering nearly all. Each spark a teammate or the flying gardener catches adds .08 to the growth of the plant at home, once the last light arrives.
- Whoever caught the highest light brings it home, so a teammate waiting at the plant does not end the flight. If that gardener leaves or falls, anyone can bring it.
- What has been caught circles the gardener who brings it.

## Shared state

`rogueRun.firefly` holds only numbers, so it travels in the ordinary snapshot: `world`, `wave`, `home`, `step`, `count`, `left`, `limit`, the light `x`, `y` and the next `nx`, `ny`. `by` is the slot of whoever caught the last light and `got` one bit per caught spark. On the way home `nx`, `ny` is where the flight began, and `lightSparks()` places the sparks from that, the same for everyone. The trail is not stored. `fireflyTrail()` works it out again from the seed, garden, wave and plant whenever a light is lit, so a new host continues the same trail. Guests draw what the host sends and never plan a trail. Each player sees the highest light being caught in that state and is thrown on their own device, a guest a moment later than the host.

## Proof

- `tests/light-trail.test.cjs` walks real trails with real keys in every garden as the slowest gardener without upgrades. It also covers the flight home, letting go, the sparks and their reward, who may bring the light home, the waiting wave and guardian, a teammate finishing the climb after the host leaves, and damaged data from the network.
- `tests/master-map.test.cjs` and `tests/master-reward-choice.test.cjs` cover the reward, the time limit and one chase per wave, also when teammates choose at different times.
- `tests/whole-run.test.cjs` finishes one chase in each of the twenty gardens.
- A wider sweep walked 3,921 trails with four gardeners in every garden. All of them could be finished, 98% by steering home in the air; at the rest rock lies above the plant and the way back is on foot.
