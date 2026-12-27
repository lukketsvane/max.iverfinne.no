# MAX — production placeholder-art inventory

The October 14 audit covered foundation `ce97f671` and main `19e5acc7`. The
December 27 checks cover the shipped enemy roles, altars and Tiara. MG stays
open for source review and inspection on physical phones.
Source function names are stable evidence; line numbers move during integration.

## Native enemies in production

At the audited baseline, `native-art.mjs:ENEMIES` mapped only ordinary kinds
3–6. `idFor` returned no atlas ID for kinds 9–11, and `load` never requested
their sheets, leaving permanent flat bodies and no native death artwork.
Current implementation includes all three role mappings and atlases, using the
original promoted Figma sheet below. Faster introductions exposed the old gap;
the cyan/teal dew leech was the likely screenshot defect.

| Kind / role | Former crude body | Implemented native source/state treatment | Status |
| --- | --- | --- | --- |
| 9 / thorn caster | Olive `#8fa66e` rectangle with dark/ochre accents | `assets/enemies-v1/thorn-caster/atlas.json`: original row 6 branch creature, native cast and recovery | Runtime verified. Source and phone review open |
| 10 / dew leech | Cyan/teal `#6fa6a1` rectangle, dark `#285b57` and pale `#b8e0d1` accents | `assets/enemies-v1/dew-leech/atlas.json`: original row 1 slug with native draining poses | Runtime verified. Source and phone review open |
| 11 / rammer | Brown `#9a745d` rectangle with dark/tan accents | `assets/enemies-v1/rammer/atlas.json`: original row 4 horned ram with native charge/recovery | Runtime verified. Source and phone review open |

The original `assets/enemies-v2/sprites.png` master is now in production:
Figma source `414:3` moved from archive frame `425:2` into enemy section
`451:3`, frame `1040:21976`. Its SHA-1 is unchanged
`dd8c215a6ed39ec1db6a4e197ab5eb1829c84e2e`, dimensions 256×288,
23 original colours and binary alpha. See
[the source contract](../../assets/enemies-v2/README.md) and
[authenticated promotion receipt](../../assets/enemies-v2/figma-promotion.json).
Local SHA-1/dimensions and role atlas row/cell/anchor/clip listings were checked
while reconciling this inventory.

Each role uses its eight visually reviewed original poses in **32×32 native
cells, anchor `(16,31)`**, at 1:1 pixels. Shared idle/move/windup/attack/recover/
hurt/death clips plus explicit cast/drain/charge bindings read accepted state;
the empty final-row cell ends death. Existing four ordinary roles retain their
16×16 cells and anchor `(8,15)`. Preserve transparent margins, each pack's own
native scale, the existing five-pixel runtime foot offset and unchanged hitboxes.
No rescaling, regenerated imitation or new enemy admission is part of this fix.

## Confirmed non-enemy flat-body inventory

Replace physical bodies while retaining exact interaction locations, accepted
combat state, warning extents, costs, progress and rewards. Do not change
gameplay to accommodate an illustration.

December 26 review against `3f074c9` and the garden signals changes. The small
drawings below use the procedural pixel masks already used for seeds and gifts
in `small-art.inc.js`. The strike pass was already present on this baseline.
These rows track runtime coverage. PNG masters, registration and Figma source
pins are unchanged. Source review and inspection on physical phones remain open.

| Production body | Exact rendering evidence | Replacement/source position | Status |
| --- | --- | --- | --- |
| Required guardian shrine | `run-director.inc.js:drawBossEvent`, former 19×24 rectangle stack | Existing native district altar, Figma `385:3`, 32px cell, anchor `(16,31)`; planting/Tend/wayfinding cues retained | Runtime verified. Source and phone review open |
| All six optional trial shrines | `run-director.inc.js:drawRunExploration`, former 18×16 stack | Same approved district altar; reward/cost/guard/progress cues retained | Runtime verified. Source and phone review open |
| Guardian objectives | `run-director.inc.js:drawGuardianNodes`, formerly a common 9×9 square core | Flame, spool, star fruit, singing and hushed mushroom, toothed seed and carried dew. Draw above plants and guardians. Crown seals stay separate. | Runtime implemented |
| Mycel spore | `polge.inc.js:drawClassShots`, formerly a 5×4 teal rectangle | Mint dart with a trail along its actual flight. The needle keeps its separate trail. | Runtime implemented |
| Hostile spore | `run-director.inc.js:drawRunHazards`, formerly 4×4 plus 2×2 | `strikes.inc.js:drawStrike` draws the hostile spore and its burst. | Present on baseline |
| Active root strike | `run-director.inc.js:drawRunHazards`, formerly three bars | `strikes.inc.js:drawStrike` draws thorny roots across the warned reach. | Present on baseline |
| Rain Loom | `run-director.inc.js:drawTrialTargets`, formerly two 7×4 pads | Two sprouting beds with independent charge meters above the gardeners. | Runtime implemented |
| Echo Nest | `run-director.inc.js:drawTrialTargets`, formerly three posts | Nest eggs with a luminous shell on the current note. | Runtime implemented |
| High Tide lower boons | `high-tide.inc.js:drawHighTideWorld`, formerly nested squares | Gold bud and blue drop at the one-time pickup points. | Runtime implemented |
| Night Relay lantern | `night-relay.inc.js:drawNightRelay`, formerly a stack of bars | Carried lantern with normal and hot light, same anchor and heat bar. | Runtime implemented |

## Already native and deliberately simple elements

The coverage audit must distinguish missing bodies from intentional small
pixel motifs. These are not blanket replacement targets:

- Basic kinds 0–2 use approved biome bird PNGs through `drawBirdPest`, outside
  `MaxNativeArt`. Kinds 3–6 have native role packs; kind 8 has common/black/
  albino/plague rat packs. Kind 7's campaign/roaming bosses have native packs,
  including the separately integrated Tiara. Crown guards use their native
  ground/air chimera sheets. Trial, circuit, expedition and event guards reuse
  the same production mappings for kinds 9–11.
- Existing shaped bombs, beveled 6×6 Erasmus Berg Stone/grit, Sligo's native flesh,
  and `WONDER_ART`'s intentional native motifs are not crude placeholder bodies.
- HP/resource/progress bars, pips, reticles, warning brackets/lanes, impact
  extents, waterlines, particles and rings express exact state or danger.
  Preserve them. In particular keep the Crown's unbroken dangerous lane and
  approved seal/core sprites; do not scale Crown bolts into unrelated tiny art.
- Optional archival/expansion assets absent from the production manifest are
  not approved alternatives merely because a local filename or sheet exists.

## Loading and recovery

The October baseline cached a failed load until reload. At `296e0f7` each
atlas or required image has a 15-second deadline per attempt. Pressing Play
during warmup reuses the pending load and retries any missing atlases once.
Successful decodes survive a retry. The on-demand Sligo request adds its
result to a private copy so concurrent skin requests get independent reports.
The Play screen combines failed atlases, birds and district images in one
message. A list longer than three becomes a count.

The altar hooks still have a fallback while the district sheet is missing.
`tests/native-altar-rendering.test.cjs` covers the fallback and both native
hooks. Play waits for the sheet before entering the garden, as checked by
`tests/enemy-native-coverage.test.cjs`.

The December 27 checks used the local game menu with isolated player data.
In both Chromium and WebKit, blocking the dew leech atlas kept Play on
selection. A broken shared PNG identified the thorn caster, dew leech and
rammer together. Returning to the menu during a slow load cancelled entry.
After recovery all 38 common packs were ready. The unrelated albino rat
atlas was requested once in each case.

The portrait enemy review in both browsers covered seven roles at the same
camera and 45 distinct role and animation pairs. It included a cast, drain,
charge and recovery. The draw calls used integer source and destination
rectangles at native 16px and 32px sizes with smoothing off. The regression
suite also checked the bird and rat variants, guardians, Crown, death cells
and both altar hooks. See `gardenGifts` in the
[ledger](finished-game-progress.json) for the test, build and deployment
receipts. Browser emulation leaves physical phone review open.

## Keeping the target visible

On December 27 the first defence arrow overlapped the enemy in 18 of 156
staged frames. The revised arrow cleared the sprite in all 156. Allowing
34 pixels above the target leaves space for a 32px enemy, the existing foot
offset, the moving arrow and its outline. Small pests under a gardener get
extra clearance too. The native cells and draw anchors stayed fixed.

Chromium and WebKit covered six gardeners, 37 scenes and three screen sizes
(320×568, 390×844 and 844×390). In all 1,332 frames the arrow cleared the
tracked sprite, including 504 frames with a thorn caster, dew leech or
rammer. The checks compared opaque pixels and verified native-size drawing
with smoothing off. See `gardenDefence` in the [ledger](finished-game-progress.json)
for the scope and limits of the browser checks.

Closing each row requires an approved source/atlas/provenance entry, actual
native draw coverage for its supported states and same-camera phone evidence.
Renderers remain read-only; timings, damage, host attribution, hitboxes and
spawn limits stay unchanged. Catalogue-only tests are insufficient: exercise
real PNG readiness and all spawnable roles, plus slow/failed-load paths. Final
completion also requires full tests/build/native-source checks and exact-SHA
CI/production/custom-domain verification, recorded in the execution ledger.
