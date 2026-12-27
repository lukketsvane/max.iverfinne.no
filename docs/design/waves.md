# Waves with a character

Every garden has three waves. One is the mixed wave it always was, except that a touch now also catches a thief that has taken a seed there. The other two each ask for one plain thing, said in two or three words at the top of the screen. The rules live in `WAVES`, `waveStyle`, `waveKrek` and `seatSleepers` in `run-director.inc.js`.

| Wave | What comes | What to do |
| --- | --- | --- |
| SWARM | Groups of about five small birds. They start at most 60 px above their plant, and each pecks a quarter as hard as another. | Run through them. A bird that is scared flies off for good and counts as beaten. |
| THIEVES | Lines of about four with a stolen seed each, 36 px above the floor. They hurt nobody and are gone after 260 px. | Jump into them. A touch makes them drop the seed, and three from the leader of the last wave. |
| SLEEPERS | Nests of four on the floors around the plant, asleep for twelve seconds. A small z rises above them. | Climb and hit them before they wake. Asleep they fall to any hit, and whoever stands in the middle of a nest reaches all four. |
| DIVERS | Groups of about three sweep in 60 px up, just below the label on a phone held sideways, and fall where a gardener stands, one after the other. | Step aside. A diver that hits nobody crashes. One that hits goes on to the plant with .4 of a bite. One whose fall is broken off, by a lantern or a hit, comes back for it. A roll never stops the fall. |

## Which wave comes

- Each garden has one ordinary wave, one of SWARM and THIEVES, and one of SLEEPERS and DIVERS. The garden beside it (1 and 2, 3 and 4, and so on) has the other two.
- Garden 1 begins at the plant (SWARM or THIEVES), goes on with an ordinary wave and ends with the sleepers. From garden 2 on the seed decides the order.
- `waveStyle(n)` follows from the seed, the garden and the number of the wave alone. Friends, late joiners and a new host work it out for themselves, and a wave that starts over after the last plant fell is of the same kind again.
- The relic modes and the flat MASTER room have only their own waves.

## Rhythm

- SWARM, THIEVES and DIVERS come in two to four groups from alternating sides, so the groups grow with the waves of late gardens. The next group follows 3.5 seconds after the last bird is gone, or nine seconds after the last one came. That is the time to water, plant or move.
- With friends the groups go round the gardeners on their feet and the plants beside them.
- The sleepers' nearest nest wakes first, one bird after the other, about one and a half times as slowly as an ordinary wave comes in. A nest needs a dry, level floor within 300 px on foot, there and back, by the guide's map (`roundTrips`, `spreadSpots`, which also place the chase lights). There are three nests, and one more for each friend. Where none fits, an ordinary wave takes their place.
- Every wave brings one boon, whatever its kind. Every bird also pays the same experience, beaten or scared off, so a garden with THIEVES and SLEEPERS brings less of that than one with three ordinary waves (garden 15 on Medium: 36 % less). Experience adds only about eleven boons in a whole run, so this hardly shows.
- Helpers of a roaming guardian are not birds of the wave: no label counts them, and no wave waits for them.

## What is said

- Before: `SWARM 1/3 IN 9`. During: `SCARE 10 BIRDS`, `CATCH 6 THIEVES`, `DODGE 9 DIVERS`. While all sleepers sleep, `HIT THEM ASLEEP` and `THEY WAKE IN 9` take turns; then `HIT 8 ASLEEP`, until one that woke is at a plant. A diver that hit somebody cannot be dodged any more: `HIT THE BIRD`.
- The last three seconds before a wave tick, and amber sparks show the side it comes from: both for an ordinary wave, none for sleepers. Every kind has its own call.
- The arrow waits where the next group will come from, beside the plant or the friend it is meant for (`waveFrom`). To the nests it leads over the floors.
- `waveWarning` and `listenRun` read shared state on every device, so friends hear and see all of it.

## Defending a plant

When the guide has room, it previews the move with four to six seconds left. The final three ticks show the countdown. During the wave a short action can take the place of the count. If space beside the boon cards is tight, only the gesture or the arrow remains.

A patrol can attack an established plant before the next wave starts. The guide can show a move or an attack as soon as it is possible, leaving a pour uninterrupted. In the last three seconds it includes the time on the same line, such as `TAP TO BOMB / WAVE 2S`. The number counts seconds to the next wave. The ordinary countdown returns when a bomb covers the target or the pest leaves.

- Run towards the marked bird to break a swarm. The guide checks the connected dry floor and the bird's height before suggesting a direction.
- Jump for the next incoming thief. The cue uses the closing speed and leaves Up alone under a low ceiling or at a ladder.
- When a bird dives at you, follow the arrow above your head. Hold that direction until the arrow clears. A quick flick can leave you inside the gust. The guide checks for a dry way out, favours space for the next steps and keeps its direction through overlapping warnings. A friend outside the gust sees the ordinary wave objective.
- A pest at the plant can be more urgent than the next group still on its way. Move close before attacking. Max's bomb cue waits for a target within blast reach and clears when a planted bomb covers it. A nearby sleeper can prompt an attack while the nest has time left to sleep.
- In a mixed wave, a caster can hit the plant from outside biting distance. Follow the arrow to the caster or a draining leech. Mycel can take a clear shot from farther away. Pølge may need just a short step to land a jab. A direct bite or a dive at the gardener still takes priority.
- A shield beetle takes only a quarter of the damage from the front. On Easy and Medium, a clear path behind it can prompt a step before the attack. Sligo needs a little extra room for a throw. If Pølge falls just out of reach, a short step brings him back into jab range behind the shield. The guide checks the dry floor and warnings along the way. On Hard and Insane, getting close can trigger a strike, so the guide skips the step past the shield.

The attack cue waits for a free throw slot or a ready primary attack, including the recovery timers for Erasmus Berg and Mycel. The arrow clears the full native cell of the thorn caster, dew leech and rammer, even at the lowest point of its motion.

The guide only reads combat state. It adds no targeting, damage, movement, pause or network message. The phone test in `tests/wave-defence.test.cjs` follows the displayed words with delayed pointer gestures for all six gardeners.

## Shared state

Whether a diver hit a friend is for that friend's own device to say: their place reaches the host too late. It sends the number of the last strike that touched it with its place (`struck`), and the bird lies on the floor until that number comes, .4 seconds at most (`divePhase` 3).

Nothing else is new in the messages. A bird carries plain numbers: `swarm` and `diver` (the size of its bite), `hop` (the height a thief keeps), `roost` (seconds of sleep left) and `perch` (its seat). The group and its side follow from how many have come (`waveGroup`, `waveSide`).
