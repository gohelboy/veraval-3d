# Veraval City

Browser prototype of a 1 km × 1 km section of Veraval. The world is built from cached OpenStreetMap geometry: mapped roads, building footprints, and a third-person character.

## Run

```bash
cd veraval-life
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

A production build can be installed: the browser shows Install on the menu when it offers an app, and iPhone uses Share, then Add to Home Screen. Full screen is on the menu and the pause menu. The service worker is registered only in a production build, not while `npm run dev` is running.

The menu continues a saved character or starts a new one. Hold the right mouse button to look around. WASD moves relative to the camera, Shift runs, and Space jumps. Escape pauses. On a phone the left stick moves, a drag on the right side looks, and the buttons jump and run. A touchscreen laptop keeps the keyboard until Settings chooses Touch.

## Data

`public/data/veraval-world.json` is the local extract the game loads. The game does not call Overpass at runtime. The Overture building download used to build that extract lives in `data/` and is not shipped with the site.

Refresh it with:

```bash
npm run extract
```

That runs `scripts/extract-veraval-data.ts` against the Overpass API for the box centred on 20.9077, 70.3679.

## Search

The title, description, share card, and structured data are in `index.html`. The text inside `#root` is what a browser shows before the game starts, and what a crawler sees if it does not run JavaScript. Canonical URLs, the share image, `robots.txt`, and `sitemap.xml` use https://veravalcity.vercel.app. Preview deployments are `noindex`.

© OpenStreetMap contributors, https://www.openstreetmap.org/copyright

© Overture Maps Foundation. Building footprints in this box also include Google Open Buildings (CC BY 4.0) and Microsoft Global ML Building Footprints, as published in the Overture buildings theme: https://docs.overturemaps.org/attribution/

OpenStreetMap maps 42 building footprints in this box. `scripts/merge-detected-buildings.mjs` adds the Overture detections. Those detections are not surveyed architecture. Nagarpalika Garden is OSM way 559111355, tagged leisure=park. Trees inside it are decorative.

Most building heights are 7.5 m estimates because neither OSM nor the detected footprints include a measured height. Road widths are class assumptions unless a width tag exists. Terrain is flat. Missing footprints are not invented as boxes.

Low-poly windows, doors, trees, and street props are original procedural geometry. They are decorative approximations driven by building IDs and OSM road tags, not surveyed architecture.

The playable boy and girl are two distinct rigged characters by Quaternius, public domain (CC0): Man and Woman Casual. The files are cached in `public/characters/` and are not downloaded at runtime. See `public/characters/LICENSE.txt`. Press F3 in a development build for placement counts, the clock, and frame stats. The time controls are visual presets, not surveyed sunrise times for Veraval.
