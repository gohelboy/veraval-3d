/**
 * Adds open building footprints for the Veraval box.
 * OSM buildings already in veraval-world.json are kept.
 * Google Open Buildings and Microsoft ML Buildings come from Overture
 * and are not treated as surveyed architecture.
 *
 * Run after:
 *   python -m overturemaps download --bbox=70.36315,20.9032,70.37265,20.9122 -f geojson --type=building -o data/overture-buildings.geojson
 */

import { readFile, writeFile } from "node:fs/promises";

const BOUNDS = {
  south: 20.9032,
  west: 70.36315,
  north: 20.9122,
  east: 70.37265,
};
const WORLD = new URL("../public/data/veraval-world.json", import.meta.url);
const DETECTED = new URL("../data/overture-buildings.geojson", import.meta.url);

function round(value) {
  return Math.round(value * 1e7) / 1e7;
}

function ringArea(ring) {
  let area = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    const x = (current[0] - BOUNDS.west) * 104000;
    const z = (current[1] - BOUNDS.south) * 110574;
    const nx = (next[0] - BOUNDS.west) * 104000;
    const nz = (next[1] - BOUNDS.south) * 110574;
    area += x * nz - nx * z;
  }
  return Math.abs(area) / 2;
}

function centroid(ring) {
  let longitude = 0;
  let latitude = 0;
  for (const [lon, lat] of ring) {
    longitude += lon;
    latitude += lat;
  }
  return [longitude / ring.length, latitude / ring.length];
}

function insideRing(longitude, latitude, ring) {
  let inside = false;
  for (
    let index = 0, previous = ring.length - 1;
    index < ring.length;
    previous = index, index += 1
  ) {
    const current = ring[index];
    const prior = ring[previous];
    const crosses = current[1] > latitude !== prior[1] > latitude;
    if (!crosses) continue;
    const edge =
      ((prior[0] - current[0]) * (latitude - current[1])) /
        (prior[1] - current[1] + 1e-12) +
      current[0];
    if (longitude < edge) inside = !inside;
  }
  return inside;
}

function hashId(value) {
  let hash = 0;
  for (const char of value)
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  return -Math.abs(hash || 1);
}

function cleanRing(ring) {
  const cleaned = [];
  for (const point of ring) {
    const longitude = round(point[0]);
    const latitude = round(point[1]);
    if (latitude < 19.5 || latitude > 22.5 || longitude < 69 || longitude > 72)
      return null;
    const previous = cleaned[cleaned.length - 1];
    if (previous && previous[0] === longitude && previous[1] === latitude)
      continue;
    cleaned.push([longitude, latitude]);
  }
  if (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) cleaned.pop();
  }
  return cleaned.length >= 3 ? cleaned : null;
}

const world = JSON.parse(await readFile(WORLD, "utf8"));
const detected = JSON.parse(await readFile(DETECTED, "utf8"));
world.buildings = world.buildings.filter((building) => building.id > 0);
for (const building of world.buildings) building.source = "OpenStreetMap";
for (const area of world.areas ?? []) {
  if (area.id === 559111355) area.classification = "leisure=park";
}
const osmFootprints = world.buildings.map((building) => building.outer);
let added = 0;
let skippedOsm = 0;
let skippedConfidence = 0;
let skippedOverlap = 0;
let skippedGeometry = 0;
const seen = new Set();

for (const feature of detected.features) {
  const source = feature.properties?.sources?.[0];
  const dataset = source?.dataset ?? "";
  if (dataset === "OpenStreetMap") {
    skippedOsm += 1;
    continue;
  }
  if (dataset === "Google Open Buildings" && (source.confidence ?? 0) < 0.7) {
    skippedConfidence += 1;
    continue;
  }
  if (feature.properties?.is_underground) continue;
  const polygons =
    feature.geometry?.type === "Polygon"
      ? [feature.geometry.coordinates]
      : feature.geometry?.type === "MultiPolygon"
        ? feature.geometry.coordinates
        : [];
  for (const polygon of polygons) {
    const outer = cleanRing(polygon[0] ?? []);
    if (!outer) {
      skippedGeometry += 1;
      continue;
    }
    const [longitude, latitude] = centroid(outer);
    const insideBox =
      longitude >= BOUNDS.west &&
      longitude <= BOUNDS.east &&
      latitude >= BOUNDS.south &&
      latitude <= BOUNDS.north;
    if (!insideBox || ringArea(outer) < 8) {
      skippedGeometry += 1;
      continue;
    }
    if (
      osmFootprints.some((footprint) =>
        insideRing(longitude, latitude, footprint),
      )
    ) {
      skippedOverlap += 1;
      continue;
    }
    const id = hashId(`${feature.id}:${added}`);
    if (seen.has(id)) continue;
    seen.add(id);
    const height = Number(feature.properties?.height);
    const floors = Number(feature.properties?.num_floors);
    const hasHeight = Number.isFinite(height) && height > 2 && height < 80;
    const hasFloors = Number.isFinite(floors) && floors > 0 && floors < 40;
    world.buildings.push({
      id,
      name: null,
      kind: "yes",
      base: 0,
      top: hasHeight ? height : hasFloors ? floors * 3 : 7.5,
      heightSource: hasHeight ? "dataset" : hasFloors ? "levels" : "estimated",
      source: dataset,
      outer,
      holes: [],
    });
    added += 1;
  }
}

const heightSources = { mapped: 0, levels: 0, estimated: 0, dataset: 0 };
for (const building of world.buildings)
  heightSources[building.heightSource] =
    (heightSources[building.heightSource] ?? 0) + 1;
world.meta.counts.buildings = world.buildings.length;
world.meta.counts.heightSources = heightSources;
world.meta.counts.detectedBuildings = added;
world.meta.attribution =
  "© OpenStreetMap contributors. © Overture Maps Foundation. Google Open Buildings (CC BY 4.0). Microsoft Global ML Building Footprints via Overture.";
const notes = [
  "OpenStreetMap mapped 42 building footprints in this 1 km box. Additional footprints are satellite-detected buildings from Google Open Buildings and Microsoft ML Buildings, distributed by Overture Maps. Overture gives OpenStreetMap priority during conflation.",
  "Detected footprints have no surveyed height. They are drawn at 7.5 m unless the dataset included a height or floor count. Facade colours and windows are stylistic, not mapped architecture.",
  "Nagarpalika Garden is OSM way 559111355, tagged leisure=park. Trees placed inside it are decorative.",
];
for (const note of notes) {
  if (!world.meta.notes.includes(note)) world.meta.notes.push(note);
}
await writeFile(WORLD, JSON.stringify(world));
console.log(
  JSON.stringify(
    {
      osmBuildings: osmFootprints.length,
      overtureFeatures: detected.features.length,
      added,
      skippedOsm,
      skippedConfidence,
      skippedOverlap,
      skippedGeometry,
      totalBuildings: world.buildings.length,
      heightSources,
    },
    null,
    2,
  ),
);
