# Light trails

After a wave, choosing a gift can start a short chase: catch each firefly before its time runs out, then bring the last one home to your plant. On the flat MASTER room the three lights stood on the floor. In the gardens they lead over the ledges and ladders, so each wave gives a reason to climb.

## Rules

- A chase starts when a gardener takes a wave's gift, the garden has no shield, and at least eight seconds remain before the next wave (always after the last wave). Each wave offers one.
- The trail starts at the plant. Every light is one hop, one ground step or one ladder from the last, and never further than the slowest gardener can jump without upgrades (`MaxStageLayout.hopable(0, …)`). The last light goes home to the plant.
- Later waves lead further. The climb goes on until it is 70, 140 or 210 px long, as far as the garden allows.
- Ledges and ladders come first. A step in the ground counts only where neither is within reach. With nothing to climb, the lights run along the plant's own floor and end in a jump.
- Every light has its own time: 3 seconds plus one second for each 30 px.
- The light after the next one glows dimly, so the route can be planned. After that comes the plant.
- The next wave, patrol pests and any roaming guardian wait until the chase ends. Waking the garden's guardian ends it.
- Any teammate can catch any light. The last one heals and waters every living plant and blocks the next hit to one of them.

## Shared state

`rogueRun.firefly` holds only numbers, so it travels in the ordinary snapshot: `world`, `wave`, `home`, `step`, `count`, `left`, `limit`, the light `x`, `y` and the next `nx`, `ny`. The trail is not stored. `fireflyTrail()` works it out again from the seed, garden, wave and plant whenever a light is lit, so a new host continues the same trail. Guests draw what the host sends and never plan a trail.

## Proof

- `tests/light-trail.test.cjs` walks real trails with real keys in every garden as the slowest gardener without upgrades. It also covers the waiting wave and guardian, a teammate finishing the climb after the host leaves, and damaged data from the network.
- `tests/master-map.test.cjs` and `tests/master-reward-choice.test.cjs` cover the reward, the time limit and one chase per wave, also when teammates choose at different times.
- `tests/whole-run.test.cjs` finishes one chase in each of the twenty gardens.
- A wider sweep before release walked 2,700 trails (three gardeners, several seeds, every garden). All of them could be finished.
