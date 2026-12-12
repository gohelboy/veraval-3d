# Task

## Objective

Build Veraval Life, a browser third-person prototype where a character can walk the real 1 km × 1 km Veraval area.

## Understanding

- The walkable city is the Vite app at `veraval-life/`. The earlier Next.js map viewer was removed because the city does not use it.
- Geography comes from one Overpass extract, cached as `public/data/veraval-world.json`. The game must not call Overpass at runtime and must not invent missing geometry.
- Three.js renders the world. Rapier moves a kinematic capsule and collides with footprint meshes. React only draws the HUD.

## Relevant Files

- `veraval-life/scripts/extract-veraval-data.ts`
- `veraval-life/public/data/veraval-world.json`
- `veraval-life/src/game/*`
- `veraval-life/src/geography/*`
- `veraval-life/src/components/*`

## Root Cause / Requirements

Prove one character can explore one real square kilometre: mapped roads, extruded footprints, collision, third-person camera.

## Plan

- [x] Create the Vite app and install Three.js, Rapier, and lucide-react
- [x] Extract and cache real Veraval OSM geometry
- [x] Generate ground, roads, buildings, water, and parks in local metres
- [x] Add a procedural character, Rapier controller, and third-person camera
- [x] Add the HUD, loading, and error states
- [x] Run the game and verify movement, collision, camera, and geography
- [x] Fix road ribbons so separate OSM ways are not joined into one wedge
- [x] Fill the box with detected building footprints where OSM has none

## Verification

- [x] Dataset is from Overpass and coordinates match the bbox
- [x] World loads in the browser
- [x] WASD, run, jump, mouse look, and zoom work
- [x] The character spawns on a road and cannot pass through buildings or the ground

## V3

### Objective

Make the existing world look like a neighbourhood without inventing geography or adding gameplay.

### Understanding

- The large green surface is OSM way 559111355, Nagarpalika Garden, tagged `leisure=park`. Span about 251 m by 141 m, area about 25,058 m². It is a mapped park, not a broken land-use polygon.
- OpenStreetMap contributed 42 building footprints. The other footprints are Google Open Buildings and Microsoft ML Building Footprints via Overture. Heights stay at the recorded value.
- One world unit is already one metre. The character reads small because the camera sits 6.4 m back on a 58° field of view.

### Plan

- [x] Render the garden as a park and say so in the HUD
- [x] Drop overlapping footprints and report source, valid, rendered, invalid, and duplicate counts
- [x] Vary facades from building type without moving footprints or inventing heights
- [x] Keep sidewalks inside the road corridor
- [x] Set the character near 1.75 m and the camera near 4.6 m
- [x] Credit OSM, Overture, Google Open Buildings, and Microsoft
- [x] Verify in the browser, including the garden

## V4

### Objective

Add a deterministic low-poly environment on top of the existing Veraval geography. Do not add vehicles, NPCs, or missions.

### Baseline

Measured before the overhaul at the Satta Bazaar spawn: 60.9 FPS, 16.4 ms average frame, 57 draw calls, 78,466 triangles.

### Plan

- [x] Keep footprints, heights, roads, the park boundary, and the 18 garden trees
- [x] Classify streets from OSM tags and road names
- [x] Add instanced low-poly windows, doors, vegetation, and street props in 120 m chunks
- [x] Show nearby detail and hide small props past 100 m
- [x] Add a development debug panel with counts and frame stats
- [x] Measure FPS again and verify the park, a bazaar street, and collisions

### Review

### Changes
- Buildings keep their mapped footprints and heights. A shared low-poly kit adds windows, doors, parapets, and, where the tags or a named bazaar road support it, shutters, awnings, and signs. Unknown footprints stay restrained.
- Vegetation and street props are instanced, seeded from feature ids, and split into 120 m chunks. Windows and small props hide beyond about 110 m. Trees and lights hide beyond about 180 m.
- Nagarpalika Garden keeps way 559111355 and the original 18 trees. Inside the boundary it also has bushes, grass tufts, flower beds, benches, bins, short lamps, palms, and a short decorative path that stops at roads and buildings.
- Standing inside the garden shows "Nagarpalika Garden". A named road is shown only when one is within 35 m.

### Verification
- Typecheck and oxlint passed. The game reloaded at http://localhost:5173/ with no error overlay.
- HUD: buildings source 1,455, unique 1,455, valid 1,455, rendered 1,453, invalid 0, duplicates removed 2. Roads source 191, rendered 191. The park-trees group still has 18 children.
- Satta Bazaar shows sidewalks, windows, a door, a planter, and no tree in the carriageway. A residential verge shows a tree, a lamp, and windows. The garden shows lawn, the path, a bench, trees, and the location label Nagarpalika Garden at 20.90928, 70.36331.
- Walking into a long wall stopped the capsule 0.37 m from the footprint edge. The minimap stayed 168×168. F3 opened a 420 px debug panel. The footprint toggle showed the lines and hid them again.
- Before this pass, at the Satta Bazaar spawn: 60.9 FPS, 16.4 ms, 57 draw calls, 78,466 triangles. After, at the same spawn: 60.6 FPS, 16.51 ms, 112 draw calls, 110,114 triangles, 85 geometries, 41 textures. In the garden the debug panel read 60 FPS, 16.7 ms, 112 draws, 110,114 triangles.

### Remaining Limitations
- 1,413 footprints are detections, and almost all heights are still 7.5 m estimates. Road widths are class assumptions. The ground is flat.
- Only 17 buildings are classified commercial, from Satta Bazaar Road. Explicit residential, industrial, and balcony tags are absent, so those treatments are not invented. Compound walls, gates, and bus stops are omitted because the extract has no barrier or bus-stop features.
- Decorative props have no physics bodies. The character is still the existing low-poly figure. Small props pop at the chunk distance.

### Risks
- The shadow map covers about 160 m around the player. Faces outside it can darken.
- A decorative path is a straight clear run through the garden, not a surveyed footpath.

## V5

### Objective

Add a persistent player, a labelled geographical map, and a day-night cycle without rebuilding the world or adding gameplay systems.

### Understanding

- The playable figure is still a box person. Quaternius publishes two distinct CC0 rigged humans, Man and Woman Casual, with idle, walk, run, and jump clips.
- The extract has seven named roads and one named area, Nagarpalika Garden. Named POIs include hospitals, a station, a library, temples, and shops. There is no school and no neighbourhood polygon to name.
- Night lighting has to stay on the existing instanced props. Real point lights stay limited to a handful near the player.

### Plan

- [x] Save a boy or girl profile locally and use that rigged model in the world
- [x] Label the minimap and a larger map from OSM names only
- [x] Drive sun, sky, fog, and emissive windows and lamps from one clock
- [x] Verify both characters, the map, dawn through night, and frame rate in the browser

## V5 Review

### Changes
- A welcome screen saves a name and a boy or girl choice in localStorage. Returning visits offer Continue, Change character, Change name, and Reset profile. The name is shown in the HUD. The playable figure is the saved Quaternius model: Man (`BaseHuman`) or Woman Casual, both rigged, scaled to about 1.75 m, cached under `public/characters/`.
- The minimap and the click-to-open map draw named roads, Nagarpalika Garden, and named places from the existing extract. Filters cover roads, parks, hospitals, worship, civic, shops, and schools. The location line uses the garden polygon first, then a named road within 35 m, and keeps the last road until the player is 42 m away.
- One environment clock drives the sun, moon, sky, fog, exposure, and emissive windows, signs, and streetlight bulbs. Presets are Dawn 06:00, Day 12:00, Evening 17:00, Dusk 19:00, and Night 22:00. A slider sets any minute. Automatic time is optional and off by default; a preset or the slider returns to manual. At most four real point lights follow the nearest lamps. Distant lamps are emissive bulbs and ground pools. Window glow is deterministic from the building id.
- The clock label now republishes when the minute changes, so automatic time moves while the player stands still. The F3 panel sits on the right so it does not cover the clock.

### Verification
- Typecheck and oxlint passed. The game ran at http://localhost:5173/ with no error overlay.
- Empty names were already rejected. "Gohel" with the girl loaded the world, and a reload showed Welcome back, Gohel. Saving the boy swapped the playable meshes to `BaseHuman` without rebuilding the city. Walk, jump, and a wall stop were exercised: nearest clearance settled at 0.37 m, matching the 0.35 m capsule plus skin.
- The large map shows the garden polygon, the seven named roads, the player wedge, north, and a scale bar. Wheel zoom changed the bar from 200 m to 100 m, and dragging panned the view.
- Night at 22:00 shows a dark blue sky, glowing street lamps, warm windows, and a readable street. Evening at 17:00 is orange and the lamps are off. Day at 12:00 is blue. Dawn and dusk change the sky colour through the same clock (`#8ea4c4` and `#6d7398`). Automatic time moved from 17:05 to 17:10 in 2.5 seconds, then Day froze the clock at 12:00. Standing in the garden at night read Nagarpalika Garden and showed a lit lamp among the trees.
- Unpaused day, F3: 60 FPS, 16.7 ms, 82 draws, 120,116 triangles. Unpaused bright night: 61 FPS, 16.4 ms. Lit windows 1,588 of 5,261. Streetlights 166. Named roads 7. Places 39. Dynamic lights 0 at noon. These samples are from this browser session, not a separate 1080p Chrome pass on Intel Arc.

### Remaining Limitations
- The extract has no school and no neighbourhood polygons. The only named area is Nagarpalika Garden. Unnamed features stay unlabeled. Hospitals, shops, and civic places use their mapped names.
- 1,428 buildings are still unknown detections, so their windows use the residential lighting chance rather than a surveyed house type. Shop signs are limited to the 17 buildings classified from Satta Bazaar Road. Heights are still mostly 7.5 m estimates.
- The Quaternius people are generic low-poly humans, not clothing specific to Veraval. Extra clips (punch, death, sword) are in the files and are not played. Props still have no physics. Automatic time is not written to storage on every minute, only when a control changes.
- Presets are visual choices. They are not Veraval sunrise or sunset times.

### Risks
- Four nearby point lights plus emissive bulbs can still cluster on a dense corner. The cap stays at four, and distant lamps do not cast real light.
- A paused frame while the character screen is open dropped the debug readout to 30 FPS. The unpaused street readings above are the ones to use.

## Review

### Changes
- The large green surface is Nagarpalika Garden, OSM way 559111355, tagged leisure=park, about 2.5 ha. It is drawn as grass. Eighteen trees inside it are decorative, and the HUD says so.
- Building sources are stored: 42 OpenStreetMap, 1,007 Microsoft ML Buildings, 406 Google Open Buildings. Two overlapping footprints are not drawn.
- Facades vary by building kind and id. Heights are unchanged. A 0.35 m parapet is a stylistic roof edge.
- Sidewalks sit inside the assumed road width. The camera starts 4.6 m back on a 50° field of view. The figure is scaled to about 1.75 m.

### Verification
- Typecheck and oxlint passed. The game reloaded at http://localhost:5173/ with no error overlay.
- HUD report: source 1,455, unique 1,455, valid 1,455, rendered 1,453, invalid 0, duplicates removed 2. Roads: source 191, rendered 191.
- Spawn remains 20.90750, 70.36781 on Satta Bazaar Road. Standing in the garden read 20.90942, 70.36386, inside the park polygon. The minimap shows that green polygon and stayed 168×168.
- Walking moved the character. Walking into a footprint stopped about 0.37 m from the wall, matching the capsule radius.

### Remaining Limitations
- 1,454 heights are still 7.5 m estimates. Road widths are still class assumptions. The tan ground is unmapped land, not a surveyed surface.
- Facade windows and the roof parapet are stylistic. Garden trees are decorative.
- Partial footprint overlaps remain when neither centroid falls inside the other.

### Risks
- A tight shadow map previously turned distant walls black. The sun now covers about 160 m around the player. Faces farther than that can still darken.

### Changes
- Road ribbons are clipped to the 1 km box, mitered, and rejected when a quad is larger than a straight segment of that width. Kerbs and a center marking sit inside the assumed road width.
- OpenStreetMap has 42 building footprints here. Google Open Buildings and Microsoft ML Buildings, via Overture, add 1,413 detected footprints after dropping low-confidence and bad rings. The world renders 1,455 buildings and 191 roads.
- Facades and roofs use footprint shapes and a shared low-poly texture. Heights without a mapped value stay 7.5 m estimates.
- Ground, lighting, and the camera sit closer to street scale. The minimap stays 168×168.

### Verification
- Typecheck passed. The game loaded at http://localhost:5173/ with 1,455 buildings and 191 roads, spawn 20.90750, 70.36781 on Satta Bazaar Road.
- Walk, run, and jump moved the character. Walking into a footprint stopped the capsule at the wall.
- The largest non-ground triangle is the mapped garden (about 8,422 m²). Road triangles match long street segments, not a city-sized wedge.
- Minimap measured 168×168. No Vite error overlay.

### Remaining Limitations
- 1,454 of 1,455 heights are 7.5 m estimates. Road widths are class assumptions. Terrain is flat.
- Detected footprints are satellite detections, not surveyed buildings. Facade windows are stylistic.
- The character is still the procedural figure. Vehicles and NPCs were not added.

### Risks
- Overlapping detections can sit beside an OSM footprint when the detection centroid is outside the OSM ring.
- A few long road segments still produce large but plausible triangles where an OSM way is straight for more than 100 m.

## Cleanup

### Objective

Remove the unused Next.js map and leave the walkable city in `veraval-life`.

### Changes
- Removed the MapLibre viewer in `src/`, the Next.js config, and its install cache.
- The city app, its world data, and the extract scripts stayed in `veraval-life`.

### Verification
- `npm run lint` and `tsc -b` passed in `veraval-life`.
- The city screens were not reopened, because no city source changed.

### Remaining Limitations
- Run the city from `veraval-life`, not the repository root. The root no longer has a Next.js app.

## Deploy

### Objective

Deploy the Vite city in `veraval-life` to Vercel so it can be opened on a phone.

### Plan

- [ ] Pin the Vercel build to `veraval-life` with Node 22
- [ ] Deploy a production build
- [ ] Open the live URL and confirm the menu loads

## V6

### Objective

Rename the player-facing game to Veraval City and give the interface a sunset coastal poster treatment. The folder stays `veraval-life`.

### Changes
- Document title, menu, pause, character, about, loader, and the README title now say Veraval City. The title is italic condensed type: magenta fill, cyan offset, orange rule.
- Menu, HUD, minimap frame, joystick, and action buttons share ink, magenta, cyan, and sunset orange. Body text stays Segoe UI.
- The city loader is full screen while the world loads. It says mapped roads and footprints are loading, and a neon bar moves. There is no percentage. Errors stay in that frame.
- On touch, a small clock sits under the player name. Pause and Map sit beside the minimap with a gap. Jump is the large bottom-right button. The portrait hint sits under the clock.
- Removed unused Vite leftovers: `src/App.css`, `src/assets/` (hero.png, react.svg, vite.svg), and `public/icons.svg`.

### Verification
- `npx tsc -b` and `npx oxlint src` passed in `veraval-life`.
- Reloaded http://localhost:5173/. Menu, about, character, loader, pause, touch controls, and desktop key hints were checked in the browser.

### Kept
- World data, character GLBs, and the merge extract. No empty experiment folders were found.
- `vercel.json`, `dist/`, and `.vercel/` were left in place. They belong to the deploy notes above.
- The Next.js map removal is the Cleanup section above. This pass did not delete those files.
