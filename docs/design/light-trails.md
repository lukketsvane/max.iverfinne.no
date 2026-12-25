# Light trails

After a wave, choosing a gift can start a short chase: catch each firefly before its time runs out, then bring the last one home to your plant. On the flat MASTER room the three lights stood on the floor. In the gardens they lead over the ledges and ladders, so each wave gives a reason to climb. The first and the third chase follow one light after another. The second scatters them all at once.

## Rules

- A chase starts when a gardener takes a wave's gift before the next wave comes and the garden has no shield. At least eight quiet seconds follow it. Each wave offers one.
- One thing at a time: new boon cards wait for the gift, up to eight seconds before the next wave, and for the chase. After the last wave nothing presses, so they come at once. A test player who reads each set of cards for eight seconds missed the first chase of a run without this (none of five) and catches it now (five of five).
- The trail starts at the plant. Every light is one hop, one ground step or one ladder from the last, and never further than the slowest gardener can jump without upgrades (`MaxStageLayout.hopable(0, …)`). The last light goes home to the plant.
- The highest light never hangs where rock closes the air for the throw. Such a ledge can still be a step on the way.
- Later waves lead further. The climb goes on until it is 70, 140 or 210 px long, as far as the garden allows.
- Ledges and ladders come first. A step in the ground counts only where neither is within reach. With nothing to climb, the lights run along the plant's own floor and end in a jump.
- Every light has its own time: 3 seconds plus one second for each 30 px.
- The light after the next one glows dimly, so the route can be planned. After that comes the plant.
- After the second wave three to five lights hang at once over the floors around the plant, and anyone may catch them in any order. See below.
- The next wave, patrol pests and any roaming guardian wait until the chase ends. Waking the garden's guardian ends it.
- Any teammate can catch the lights on the way up. The last one heals and waters every living plant and blocks the next hit to one of them.

## The scattered lights

- Nobody leads: the gardener plans the way, and friends can split up. One light glints at the edge of the screen for each that hangs beyond it or behind the label. The guide's arrow points to the nearest and keeps to it until another is three times nearer. Without that it turned back and forth at a ladder with one light at each end.
- `lightSwarm()` takes only spots the guide's map can reach from the plant, at most 400 px away on foot and 160 px to each side, on dry floor with room to jump, no ledge in between and no ladder that Up would take instead. Any of them may be the last one, so the slowest gardener must also be able to walk home from each within the time for that. The seed picks the first, then each next one hangs as far as possible from the plant and the others, with height counted double. By that measure no two are closer than 44 px.
- All of them share one clock: the way from where the gift hung to the nearest light, and from there to the next, at 30 px a second, and six seconds on top. In 822 chases with six seeds the slowest gardener, walking by the arrow alone, used half of it, at most three quarters, and had at least 6.9 seconds left.
- Whichever is caught last throws its gardener up and starts the ordinary flight home, with two seconds more than after a trail, because it may hang below the plant. When the time runs out the lights just go.
- The label with its count and clock also stays while boon cards are left open, and altars keep their word to themselves during a chase.
- Where fewer than three fit, or the way round would take longer than a minute, the second chase is a trail like the others.

## The flight home

- The highest light throws everyone within 40 px of it into the air like a bounce bloom (212 px/s, about 52 px). From there the lights carry them in one flight: they sink at 45 px/s at most and pass through one-way ledges, but not through rock. A ledge catches them at the height of the plant or below, and also where nothing but a pit follows further down. It ends where they land. Holding down lets go, and near a ladder it takes the ladder.
- During the flight the arrow points straight to the plant, and shows the way on foot where the plant is higher. The light belongs on the plant's own soil, also where a ledge hangs right above it.
- Sparks hang 26 px to the left and right of the straight line home, one for every 40 px of height. Flying straight catches about a quarter of them, steering nearly all. Each spark a teammate or the flying gardener catches adds .08 to the growth of the plant at home, once the last light arrives.
- Whoever caught the highest light brings it home, so a teammate waiting at the plant does not end the flight. If that gardener leaves or falls, anyone can bring it.
- What has been caught circles the gardener who brings it.

## Shared state

`rogueRun.firefly` holds only numbers, so it travels in the ordinary snapshot: `world`, `wave`, `home`, `step`, `count`, `left`, `limit`, the light `x`, `y` and the next `nx`, `ny`. `by` is the slot of whoever caught the last light and `got` one bit per caught spark. On the way home `nx`, `ny` is where the flight began, and `lightSparks()` places the sparks from that, the same for everyone. The trail is not sent. `fireflyTrail()` works it out from the seed, garden, wave and plant and keeps it for the lights that follow, so a new host continues the same trail. The scattered lights are sent: `swarm` is 1 and each light that still hangs has its own `x0`, `y0` to `x4`, `y4`, which go when it is caught. Guests draw what the host sends and never plan a trail. Each player sees the highest light being caught in that state and is thrown on their own device, a guest a moment later than the host; so `updateFirefly()` also runs in a guest's own loop.

## Proof

- `tests/light-trail.test.cjs` walks real trails with real keys in every garden as the slowest gardener without upgrades. It also covers the flight home, letting go, the sparks and their reward, who may bring the light home, the waiting wave and guardian, a teammate finishing the climb after the host leaves, and damaged data from the network.
- `tests/light-swarm.test.cjs` gathers the scattered lights in every garden as the slowest gardener who follows only the arrow. It walks home from every single light and starts from gifts far away. It also covers where they hang, the seed, friends who split up, a host who leaves halfway, the last light, the clock, the words, the sounds and the glints at the edge.
- `tests/master-map.test.cjs` and `tests/master-reward-choice.test.cjs` cover the reward, the time limit and one chase per wave, also when teammates choose at different times.
- `tests/whole-run.test.cjs` finishes one chase in each of the twenty gardens.
- A sweep flew home from 6,329 scattered lights, each as the last one, with plants every 48 px in every garden and four seeds, steered by the arrow alone. All arrived, with at least an eighth of the time to spare. Before the rule for ledges about 7 in 1,000 were lost.
- A wider sweep walked 3,921 trails with four gardeners in every garden. All of them could be finished, 98% by steering home in the air; at the rest rock lies above the plant and the way back is on foot.
