# Waves with a character

Every garden has three waves. One is the mixed wave it always was. The other two each ask for one plain thing, said in two or three words at the top of the screen. The rules live in `WAVES`, `waveStyle`, `waveKrek` and `seatSleepers` in `run-director.inc.js`.

| Wave | What comes | What to do |
| --- | --- | --- |
| SWARM | Groups of five small birds. Each pecks a quarter as hard as another. | Run through them. A bird that is scared flies off for good and counts as beaten. |
| THIEVES | Lines of four with a stolen seed each, 36 px above the floor. They hurt nobody and are gone after 260 px. | Jump into them. A touch makes them drop the seed, and three from the leader of the last wave. |
| SLEEPERS | Nests of four on the floors around the plant, asleep for twelve seconds. | Climb and hit them before they wake. Asleep they fall to any hit, and whoever stands in the middle of a nest reaches all four. |
| DIVERS | Groups of three sweep in 60 px up, just below the label on a phone held sideways, and fall where a gardener stands, one after the other. | Step aside. A diver that hits nobody crashes. One that hits goes on to the plant with .4 of a bite. |

## Which wave comes

- Each garden has one ordinary wave, one of SWARM and THIEVES, and one of SLEEPERS and DIVERS. The garden beside it (1 and 2, 3 and 4, and so on) has the other two.
- Garden 1 begins at the plant (SWARM or THIEVES), goes on with an ordinary wave and ends with the sleepers. From garden 2 on the seed decides the order.
- `waveStyle(n)` follows from the seed, the garden and the number of the wave alone. Friends, late joiners and a new host work it out for themselves, and a wave that starts over after the last plant fell is of the same kind again.
- The relic modes and the flat MASTER room have only their own waves.

## Rhythm

- SWARM, THIEVES and DIVERS come in two to four groups from alternating sides. The next group follows 3.5 seconds after the last bird is gone, or nine seconds after the last one came. That is the time to water, plant or move.
- With friends the groups go round the gardeners on their feet and the plants beside them.
- The sleepers' nearest nest wakes first, one bird after the other, at the pace of an ordinary wave. A nest needs a dry, level floor within 300 px on foot, there and back, by the guide's map (`roundTrips`, `spreadSpots`, which also place the chase lights). There are three nests, and one more for each friend. Where none fits, an ordinary wave takes their place.

## What is said

- Before: `SWARM 1/3 IN 9`. During: `SCARE 10 BIRDS`, `CATCH 6 THIEVES`, `DODGE 9 DIVERS`. While all sleepers sleep, `HIT THEM ASLEEP` and `THEY WAKE IN 9` take turns.
- The last three seconds before a wave tick, and amber sparks show the side it comes from: both for an ordinary wave, none for sleepers. Every kind has its own call.
- The arrow waits where the next group will come from. To the nests it leads over the floors.
- `waveWarning` and `listenRun` read shared state on every device, so friends hear and see all of it.

## Shared state

Nothing new in the snapshot. A bird carries plain numbers: `swarm` and `diver` (the size of its bite), `hop` (the height a thief keeps), `roost` (seconds of sleep left) and `perch` (its seat). The group and its side follow from how many have come (`waveGroup`, `waveSide`).
