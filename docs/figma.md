# Figma: the source of runtime art

The runtime PNG masters live in one Figma file and are mirrored byte for byte
in this repository. This includes the three Hollow Crown Ascendant sheets,
whose actual native sources and authenticated comparison are recorded below.

- File: **max.iverfinne.no max fuglesprenger** (team cells.garden), <https://www.figma.com/file/TC0PHGMTCMR6im4hb3CSbF>, key `TC0PHGMTCMR6im4hb3CSbF`.
- Link: `assets/figma-manifest.json` (generated), `scripts/figma-sync.mjs` (the tool), `tests/figma-assets.test.cjs` (offline guard).

## The rule

MASTER section `1433:22060` on page `508:11825` was the only campaign map from the owner's 17 October reset until 23 December 2026. The twenty gardens are live again ([list and sources](design/campaign-gardens.md)); that room now serves review scenes and browser checks (`window.MaxMasterRoom`). The game engine renders its captured native artwork through `master-map-data.js` and `master-source.json`, with Max animated and controlled separately at the authored spawn, and the Cavern piece supplies ground support. New map artwork is still authored in MASTER: keep it loose, omit organizing frames and visible labels, then export and rebuild. See `assets/master-source-v1/README.md` and its authenticated source receipt.

The production page **10:2** contains six runtime sections, `451:2` through `451:7`, configured in `scripts/figma-mcp.mjs`. They replaced the removed frame `160:2`. Each runtime section contains native PNG source rectangles, often inside component sets. Source layers use exact repository paths and native dimensions; export them as PNG at 1×. Separate encounter workbenches are promoted explicitly when their runtime integration is ready.
A production layer is:

- a rectangle inside a configured runtime section, directly or as part of a reusable component,
- named with the exact repository path (`assets/native/rover.png`),
- whose only fill is the PNG itself at native 1×, so layer W×H = PNG W×H,
- on integer X / Y / W / H, with nothing drawn over it.

Figma names each stored image by the SHA-1 of its bytes, so the manifest records exactly what Figma holds. `npm test` then requires, offline:

- every production entry exists in the repo with the same SHA-1 and IHDR size;
- every PNG file the runtime loads (native-art atlases, companion sheets, the pixel font, literal and concatenated `assets/…png` paths in the shipped JS, HTML and CSS) is a production layer, and every PNG the build copies is a production or `unused` layer;
- every production PNG has binary alpha, RGB 0 under alpha 0, only its pack's palette (`atlas.json` / `<name>.json` `palette`), and is not an exact k× upscale;
- every production atlas `opaqueBounds` matches the pixels of its sheet.

The 15 PNGs inlined as `data:image/png` URIs in `index.html` are preserved byte for byte in frame **398:2 "LEGACY INLINE ART — native runtime sources"** on references section `452:4`. They predate the file-based production workflow and are pinned by hash in `tests/figma-assets.test.cjs`. New art goes into `assets/` and the configured runtime sections, never into a data URI.

## Map

The live file was captured through the authenticated connector on 3 October 2026 at 09:47:38 UTC. The unchanged `figma:manifest` and `figma:check` commands reported **665 production PNGs, 665 MATCH, zero problems**, with 17 unused source layers. The capture covers the actual configured runtime hierarchy, native dimensions, node IDs and image hashes. Comparison ran through a local capture replay, not a desktop session. [Capture](asset-review/crown-secondpass/figma-capture.json) and [comparison](asset-review/crown-secondpass/figma-comparison.json) preserve the evidence.

| Node | Role |
| --- | --- |
| 451:2 | Runtime environment |
| 451:3 | Runtime enemies |
| 451:4 | Runtime bosses |
| 451:5 | Runtime player characters |
| 451:6 | Runtime companions |
| 451:7 | Runtime UI, boons and results |
| 451:8 | Retired runtime archive |
| 452:4 | References and source contracts |
| 396:2 | Native workbench rules and examples |
| 398:2 | Legacy inline originals |
| 548:13527 | Rattus animation studio, 25 clips |
| 558:13527 | Rattus runtime strips |
| 619:13527 | Hollow Crown Ascendant native masters |

Rattus retains the 256×256 main and interaction sources at `437:3` and `437:4` for tending, planting, climbing, menus and results. The new motion pack has its own documented cells and anchor in `assets/rattus-motion/README.md`. Production and drafts now share page `10:2`; the level-design page is `508:11825`. Older page/frame IDs remain in Git history.

The authenticated pre-import audit found 662 production masters; all retained
their source IDs, bytes, native dimensions and local registration. The Crown
adds exactly three masters. The outer boss section moved to a clear area at
`(13096,294)` and expanded to `840×2940`; its earlier three boss sheets retained
their native local coordinates. Seventeen unused source layers are recorded,
including ten existing staged Yeet images outside the production sections.

The [editable ascent board](https://www.figma.com/design/TC0PHGMTCMR6im4hb3CSbF?node-id=607-14028)
on page `508:11825` contains the same twenty seed-1 scene components and instances,
with stage 1 at the bottom and stage 20 at the top. Its refreshed `3428×10647`
composition shows the actual room architecture, native materials and stage landmarks.
Levels 1–17 remain underground; only 18–19 have small surface apertures, before
the complete radioactive sunrise and Crown court at 20.

All twenty actual Figma scene audits passed on 3 October 2026 at 13:22 UTC:
**68,453 ordered drawing commands in 173 batches**, using 17 authenticated existing
PNG hashes and 507 editable cached-material components containing 6,953 palette
vectors. Decorative grain and all 510 cached-canvas draws are retained. Disjoint
integer rectangle packing preserves native coverage and drawing order. Four cached
material exports and three palette-vector exports matched their native pixels at 1×.
The audit also checked all 665 production PNG pins and 1,862 unit transforms.

The 1,549 route-tag instances retain their IDs and local geometry; the ROUTE layers
contain 1,849 children in total. Their frames move together by `(62,90)` at stages
3–19 and `(62,0)` elsewhere, keeping the expanded roofs inside a `3044`-pixel scene
envelope with shared origin `1621`. All original WORLD, scene, row and card IDs
remain in place. Authored Seed Vault and Railway Ruins masters remain unchanged.
ROUTE is available as a geometry toggle. This review board adds no `designed`
markers and does not replace live collision geometry or the authoritative PNG masters.

The editable drawing sample uses accepted renderer `733345a8`, architecture
`0757edfb` and rooms `23fa6dca`. Current renderer `9ec63b38` has identical static
geometry, architecture operations and all PNG/cached-RGBA source identities.
Whole-panorama pixel equality is not claimed: its dynamic loot/glow/spark phase
differs at 926 of 16,390,242 pixels, and 239 additive-light operations use SCREEN
in Figma. Full current game captures remain available in `review/crown-ascent/`.
These captures are review evidence, separate from runtime art authority.
[Editable audit and native export proof](asset-review/reference-worlds/figma-editable-audit.json)
and [current-renderer equivalence](asset-review/reference-worlds/equivalence-audit.json)
record the actual bindings, source hashes and limits.

## Pixel-art rules

Verbatim from the Figma frame 396:3:

- 1 game pixel = 1 Figma pixel
- Work only on integer X / Y / W / H
- No rotation, blur or fractional scaling
- Use solid pixels or binary transparency
- Edit native sheets at high zoom; do not enlarge masters
- Export PNG at 1× with transparency
- Preserve the pack README, atlas anchors and palette

Export check, verbatim from 396:12:

- Verify native dimensions and integer anchors
- Export original PNG at 1×
- Name each source layer with its exact repository path
- Compare the source image hash with the repository
- Run figma:check, npm test and npm run build

The repository contracts are binding and win over anything in the Figma workbench:

- **Cell size and anchor** come from the pack README and its `atlas.json`. The master grids in 396:19 (16×16, 32×32, 48×32, 64×96 and 128×128) are size examples only and do not define anchors. Known mismatches: rats are 48×32 at anchor 28,28; role enemies 16×16 at 8,15; legacy bosses use 32×32 cells; the Ascendant Hollow Crown uses 128×96 at 64,95, its effects 48×48 at 24,46 and chimeras 64×48 at 32,47; the robot 48×40 at 24,36; the large rover 80×48 at 40,44; the starter rover 32×32 at 16,31.
- **Colours** come from the pack's own palette (`atlas.json` / `<name>.json` `palette`, pack README). The palette frame 396:25 (copied into the manifest as `rules.palette`) is a picking aid for new art, not a rule; none of the current sheets is limited to it.

Contracts to read: `README.md` → *Pixel-art contract*; `assets/max-skins-v1/README.md`, `assets/enemies-v1/README.md`, `assets/rat-enemies-v1/README.md`, `assets/boss-milestones-v1/README.md`, `assets/native/README.md`, `assets/companion/README.txt`, `assets/companion/large-README.md`, `assets/results-native/`, `assets/expansion/`; before touching the Mech companion, `docs/asset-review/watering-robot/selection.md`.

## Native authoring

The configured runtime sections are now the editable native masters for every runtime PNG, including packs originally produced by generators. Edit the source layer at native 1×, preserve the pack palette and atlas registration, then use `figma:pull` and `figma:manifest`. These packs use the same hash, dimension, palette, alpha and resize validation as all other assets.

The older one-time import, extraction, packing and preview generators were retired on 1 October 2026. Their source is retained in [Git history](https://github.com/lukketsvane/max.iverfinne.no/tree/050bc6ce0e31f0d37139297973822224d58a0be8/scripts). Original owner uploads, provenance, contact sheets, JSON atlases and every production PNG remain in the repository. The production build and Figma level compiler remain active. The explicitly requested Crown creation pipeline was added on 3 October; it reproduces candidates into a separate directory and refuses to overwrite synchronized Figma masters.

New runtime art enters the Figma production sections before it passes the
offline tests. The user's 3 October request authorized generating a complete
Hollow Crown. Its approved silver-king native sheets are now actual Figma
masters in `451:4`, frame `619:13527`: boss `619:13529`, effects `619:13530` and
chimeras `619:13531`. All three actual image hashes, PNG byte hashes and native
bounds match the repository. The temporary local source exception is closed.

`provenance.json` records `origin: figma-native-master` and
`figma.status: synchronized`. `scripts/generated-art-contract.mjs` verifies
the five unchanged generated originals, prior-pass archive, native export
SHA-1/SHA-256, atlas/recipe/source-map pins, all 192 frame rectangles, fixed
anchors, measured opaque bounds, 24-color palette, binary alpha and native scale.
It also parses the pinned authenticated capture and comparison, requiring the
three actual production rectangles and byte audits to match the ordinary
manifest and exports. It returns no local generated entries; all three sheets
use standard Figma production coverage.

The second-pass originals remain in `source/pass2/`; earlier originals and
native exports remain preserved in the Crown source review directory. The
unexecuted prior-pass import script contains older artwork and is historical
evidence only. Native edits now follow the ordinary Figma workflow; the creation
recipe reproduces a separate review candidate and never replaces synchronized
masters.

## Tools

### Tiara native vector master

The owner's October 14 Tiara sheet has one explicit native vector export binding:
`assets/tiara-head-v1/sprites.png`. Its master is a transparent 320×320 Figma
component with 65 disjoint solid path parts in 63 colors, at the original 40×40 registration.
This was authored in the configured production section after the PNG upload
endpoint failed, then exported by Figma's actual `exportAsync` at 1×. The game
uses that PNG export. The Figma source remains editable pixel geometry.

Its manifest entry has `sourceKind: vector-export` and names the pinned receipt
`assets/tiara-head-v1/figma-vector.json`. The `sha1` is the hash of the actual PNG
export; it is **not** a stored Figma `imageHash`. All other production entries
keep the ordinary one-image-fill contract and its original checks.

`scripts/figma-vector-source.mjs` checks the complete authenticated source
capture, actual exported PNG bytes, the lossless native geometry reconstruction,
approved downscaled pixels and the atlas palette. The pinned parser running in
Figma rejects curves, partial opacity, strokes, effects, transformed shapes and
overlapping colors. Offline validation rejects incomplete parser audits, missing
palette parts and changed evidence pins. `figma:check` also compares the current native
node hierarchy and complete captured geometry, fills and export bytes through the
`get_vector_export` replay capability. This capability must be served from an
actual authenticated `use_figma` capture and actual Figma export, never from
repository source pins. A server without that capability fails closed.

The compact source capture retains every actual vector ID, fill and native
bound, plus the lossless 102,400-cell palette-index geometry plane computed by
the pinned parser running on the actual Figma paths. The untouched tool capture
and executed parser remain pinned separately. Locally derived export hashes and
coverage totals are labelled as derived evidence; they add no source-read claim.
The decoded geometry plane must equal both the actual Figma PNG and the approved
native candidate at every RGBA coordinate.

For a future Tiara edit, capture the complete actual native master and its PNG
export again, update the receipt and reviewed export together, and run the same
authenticated comparison plus `npm test` and `npm run build`. An ordinary
metadata-only snapshot cannot prove a vector fill or path has stayed unchanged.
The capture timestamp describes the verification scope; it does not establish
an ongoing live desktop connection.

`scripts/figma-sync.mjs` talks to the Figma desktop app's local Dev Mode MCP server (`http://127.0.0.1:3845/mcp`; `FIGMA_MCP_URL` overrides it, for a local replay server only). It needs no token. Before running it:

1. open the Figma desktop app (the browser has no local server),
2. open the file and keep it as the active tab,
3. switch to Dev Mode (Shift+D),
4. enable the desktop MCP server.

If the local desktop server is unavailable, a local MCP replay server may serve a fresh capture from the authenticated Figma connector. Capture the actual current node hierarchy, image hashes and workbench text; label the capture time and run the unchanged comparison against it with `FIGMA_MCP_URL`. Never substitute repository pins for missing Figma evidence. A capture proves synchronization at its capture time; it does not start the desktop server.

CI never talks to Figma; `npm test` is offline.

| Command | What it does |
| --- | --- |
| `npm run figma:check` | Compares every path-named layer in the configured runtime sections with the repo file and the manifest; exits non-zero on any problem. |
| `npm run figma:pull` | Downloads DRIFT / NEW-IN-FIGMA / MISSING-IN-REPO layers, validates them, writes the PNGs and their manifest entries; records MANIFEST-STALE entries. `-- --dry-run` writes nothing; `-- --allow-resize` allows a new size. |
| `npm run figma:manifest` | Regenerates the whole manifest: production, unused, reference, rules, draft index. Refuses to write while a production layer breaks a rule or differs from its repo file. |
| `npm run figma:drafts` | Lists draft sections and their candidates with sizes, flagging off-grid nodes, labels that disagree with the size, and cells that do not tile. Read-only. |
| `npm run figma:levels` | Exports the live garden frames of the levels page into `levels-data.js` and prints a reach report (`docs/design/figma-levels.md`). |
| `npm run figma:scenes` | Exports section `03 · SCENE LEVELS` (`1284:22011`, page `508:11825`) into `scene-levels-data.js`: one bounded room per frame from its `Environment/Scene Levels` foreground/backdrop instances and COLLISION rectangles (`docs/design/scene-levels/README.md`). |

Figma caps MCP tool calls per day; once spent it answers "Rate limit exceeded, please try again tomorrow". Image downloads are not tool calls, and any other Figma MCP use during the day spends from the same budget. Every run prints the tool calls it spent.

`check` statuses:

| Status | Meaning | Fix |
| --- | --- | --- |
| MATCH | Figma = repo = manifest | none |
| DRIFT | Figma changed | `figma:pull` |
| NEW-IN-FIGMA | a path-named layer not in the manifest | `figma:pull` |
| MISSING-IN-REPO | the repo file is gone | `figma:pull` restores it, or move the layer out of the configured runtime sections |
| MANIFEST-STALE | bytes agree, manifest entry is old (moved, re-created) | `figma:pull` |
| REPO-CHANGED | the repo file changed, Figma did not | put the new PNG into the Figma layer, or restore the file |
| CONFLICT | both changed | decide, then make the other side match |
| REMOVED-FROM-FIGMA | the layer left a runtime section | remove the runtime use, then `figma:manifest` |
| REJECTED | the layer or its pixels break a rule; the listed problems say which, the status it would have had is in brackets | fix it; nothing is pulled |

A raster layer is REJECTED when it is off the integer grid, has not exactly one image fill, has anything drawn over or inside it, differs in size from its PNG, or has a name that is not a posix path inside `assets/`. The one Tiara vector master uses the stricter captured-path and actual-export proof above. A download is REJECTED when it is not a PNG, differs from the Figma hash or the layer size, differs from the current repo size (without `--allow-resize`), has partial alpha, colour under alpha 0 or colours outside the pack palette, or is an exact k× upscale.

## Draft → production

1. Choose the target first: the pack, its README and `atlas.json` (cell size, anchor, palette).
2. Draw or process the asset in a Draft section at native 1× in that pack's cell size, anchor and palette, following the rules and the export check above. A master grid in 396:19 is a starting frame only. Source JPEGs stay on the references section.
3. `npm run figma:drafts` to see the candidates and their flags.
4. Integrate it in the repo following the pack README: atlas JSON, loader, tests, the exact repository path.
5. In Figma, export the finished sheet as PNG at 1× and place it as the only image fill of a rectangle in the appropriate runtime section (dropping the PNG onto the canvas creates exactly that), at the PNG's size, on integer coordinates, named with the exact repository path. To replace an existing asset, replace the image fill of its layer. To revive an archived asset, integrate it against its pack contract, move its layer into the correct production group and preserve its exact repository path.
6. `npm run figma:pull -- --dry-run`, then `npm run figma:pull`.
7. `npm run figma:manifest`.
8. `npm test` and `npm run build`; `npm run figma:check` reports all MATCH. Commit the PNG, the manifest and the runtime change together: the runtime test fails if either side lands alone.

To retire an asset: `npm run figma:check` (all MATCH), move its layer from its runtime section to an archive frame outside the configured runtime sections, remove the runtime use, `npm run figma:manifest`, `npm test`.

Logo and PWA icon exports are outside the native runtime atlas sync workflow.

## Level authoring in MASTER

The current level source is [the twenty-row editor `941:450`](https://www.figma.com/design/TC0PHGMTCMR6im4hb3CSbF/max-fuglesprenger?node-id=941-450)
inside MASTER `863:15150` on page `508:11825`. Rows run from Level 20 at the top
to [Level 01, Hollow Tree Entrance](https://www.figma.com/design/TC0PHGMTCMR6im4hb3CSbF/max-fuglesprenger?node-id=941-2783)
at the bottom. Reusable ASSETS and archived references sit outside the source
editor. Historical editor `863:15149` remains an explicit offline replay binding,
never a fallback for live capture.

The [October 11 layout receipt](design/levels-overview/native-layouts-oct11.json)
records the three newly authored, inactive drafts for Levels 07, 19 and 20,
their native source captures and isolated desktop/phone checks. All twenty rows
now exist with visible titles and 96 px spacing. The previous 72 source planes
retain their selected local properties and ordered descendant fingerprints.
Existing unfinished rows still need validation before whole-editor export.
The [scene overview](design/levels-overview/README.md) holds twenty unique level
images and the separate Level 04 mossy turtle study. Reference images and guides
remain outside registered gameplay planes.

Import the [MAX Native Level Studio package](design/figma-level-studio/plugin/INSTALL.md)
once, run `npm run build` and `npm run figma:studio`, then edit the selected row
and click **Preview in game**. The panel captures the actual native artwork and
gameplay planes; the bridge compiles and serves an isolated copy of the real game.
A valid selected draft can preview while other unfinished rows are reported.
**Download all levels** requires the whole editor to validate and exports the
same source for checked runtime import.
See the [ART export contract](design/master-levels/art/README.md) for the normal
compiler/import command. Source activation and production publication remain
separate: compiler and gameplay checks precede activation; tests and build
precede a main push, and green CI plus exact production SHA verification
precede calling a release live. The new three drafts have no `designed` flag and
ordinary compilation excludes them. Their isolated previews do not establish
complete runtime visual equivalence or campaign balance.

The [fresh October 10 asset audit](design/master-levels/evidence/figma-assets/README.md)
reports 665 MATCH, zero problems. Sixty unused review PNGs were moved out of the
runtime sections with IDs, images and native registration preserved.
The October 11 continuation repeated the authenticated production-source audit
and `figma:check`: 665 MATCH, zero problems. Its scope and actual capture hashes
are recorded in the October 11 layout receipt; prior evidence remains preserved.
