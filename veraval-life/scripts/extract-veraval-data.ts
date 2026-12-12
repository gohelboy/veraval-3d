/**
 * One-time OpenStreetMap extract for the Veraval 1 km prototype.
 *
 * Run from veraval-life:
 *   node --experimental-strip-types scripts/extract-veraval-data.ts
 *
 * The game loads public/data/veraval-world.json and does not call Overpass.
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CENTER = { latitude: 20.9077, longitude: 70.3679 };
const BOUNDS = {
  south: 20.9032,
  west: 70.36315,
  north: 20.9122,
  east: 70.37265,
};
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const BBOX = `${BOUNDS.south},${BOUNDS.west},${BOUNDS.north},${BOUNDS.east}`;
const QUERY = `[out:json][timeout:180];
(
  way["building"](${BBOX});
  relation["type"="multipolygon"]["building"](${BBOX});
  way["highway"](${BBOX});
  way["natural"="water"](${BBOX});
  way["natural"="coastline"](${BBOX});
  way["waterway"](${BBOX});
  way["leisure"~"^(park|garden|pitch)$"](${BBOX});
  way["landuse"~"^(grass|forest|recreation_ground|meadow|village_green)$"](${BBOX});
  way["railway"](${BBOX});
  node["amenity"](${BBOX});
  node["tourism"](${BBOX});
  node["historic"](${BBOX});
  node["shop"](${BBOX});
  node["railway"~"^(station|halt)$"](${BBOX});
);
out geom;`;

type OsmPoint = { lat: number; lon: number };
type OsmTags = Record<string, string>;
type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  tags?: OsmTags;
  geometry?: OsmPoint[];
  members?: {
    type: string;
    ref: number;
    role: string;
    geometry?: OsmPoint[];
  }[];
};

type LonLat = [number, number];
type HeightSource = "mapped" | "levels" | "estimated";
type WidthSource = "mapped" | "assumed";

const ROAD_WIDTH: Record<string, number> = {
  motorway: 9,
  trunk: 9,
  primary: 9,
  primary_link: 5,
  secondary: 7,
  secondary_link: 4.5,
  tertiary: 5.5,
  tertiary_link: 4,
  unclassified: 5.5,
  residential: 4,
  living_street: 4,
  pedestrian: 4,
  service: 3,
  track: 3,
  footway: 1.5,
  path: 1.5,
  steps: 1.5,
  cycleway: 1.5,
  corridor: 1.5,
};

function round(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}

function parseMeters(value: string | undefined): number | null {
  if (!value) return null;
  const match = value
    .trim()
    .match(/^([0-9]+(?:\.[0-9]+)?)\s*(m|meter|meters|metre|metres)?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 250) return null;
  return amount;
}

function parseLevels(value: string | undefined): number | null {
  if (!value) return null;
  const amount = Number(value.trim());
  if (!Number.isFinite(amount) || amount <= 0 || amount > 80) return null;
  return amount;
}

function resolveVertical(tags: OsmTags): {
  base: number;
  top: number;
  heightSource: HeightSource;
} {
  const mappedTop = parseMeters(tags.height);
  const mappedBase = parseMeters(tags.min_height) ?? 0;
  const levels = parseLevels(tags["building:levels"]);
  const minLevels = parseLevels(tags["building:min_level"]);
  const base =
    mappedBase > 0 ? mappedBase : minLevels != null ? minLevels * 3 : 0;

  if (mappedTop != null && mappedTop > base + 0.4) {
    return { base, top: mappedTop, heightSource: "mapped" };
  }
  if (levels != null) {
    return { base, top: base + levels * 3, heightSource: "levels" };
  }
  return { base, top: base + 7.5, heightSource: "estimated" };
}

function resolveWidth(
  kind: string,
  tags: OsmTags,
): { width: number; widthSource: WidthSource } {
  const mapped = parseMeters(tags.width);
  if (mapped != null)
    return {
      width: Math.min(30, Math.max(0.6, mapped)),
      widthSource: "mapped",
    };
  return { width: ROAD_WIDTH[kind] ?? 4, widthSource: "assumed" };
}

function geometryOf(points: OsmPoint[] | undefined): LonLat[] | null {
  if (!points || points.length === 0) return null;
  const ring: LonLat[] = [];
  for (const point of points) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return null;
    if (
      point.lat < 19.5 ||
      point.lat > 22.5 ||
      point.lon < 69 ||
      point.lon > 72
    )
      return null;
    ring.push([round(point.lon), round(point.lat)]);
  }
  return ring;
}

function isClosed(ring: LonLat[]): boolean {
  if (ring.length < 4) return false;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last) return false;
  return (
    Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6
  );
}

function dedupeLine(ring: LonLat[]): LonLat[] {
  const line: LonLat[] = [];
  for (const point of ring) {
    const previous = line[line.length - 1];
    if (previous && previous[0] === point[0] && previous[1] === point[1])
      continue;
    line.push(point);
  }
  return line;
}

async function download(): Promise<{
  elements: OsmElement[];
  endpoint: string;
}> {
  let lastError = "Overpass did not respond";
  for (const endpoint of ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "VeravalLife/0.1 (local geographical prototype)",
        },
        body: `data=${encodeURIComponent(QUERY)}`,
      });
      if (!response.ok) {
        lastError = `${endpoint} returned HTTP ${response.status}`;
        continue;
      }
      const payload = (await response.json()) as {
        elements?: OsmElement[];
        remark?: string;
      };
      if (!payload.elements) {
        lastError = payload.remark ?? `${endpoint} returned no elements`;
        continue;
      }
      return { elements: payload.elements, endpoint };
    } catch (error) {
      lastError =
        error instanceof Error
          ? `${endpoint}: ${error.message}`
          : String(error);
    }
  }
  throw new Error(lastError);
}

function mainBuild(elements: OsmElement[], endpoint: string) {
  const consumedBuildingWays = new Set<number>();
  const buildings: unknown[] = [];
  const roads: unknown[] = [];
  const areas: unknown[] = [];
  const lines: unknown[] = [];
  const pois: unknown[] = [];
  const heightSources = { mapped: 0, levels: 0, estimated: 0 };
  let skippedBuildings = 0;

  for (const element of elements) {
    if (
      element.type !== "relation" ||
      element.tags?.type !== "multipolygon" ||
      !element.tags.building
    )
      continue;
    const outers: LonLat[][] = [];
    const holes: LonLat[][] = [];
    const memberWays: number[] = [];
    for (const member of element.members ?? []) {
      if (member.type !== "way" || !member.geometry) continue;
      memberWays.push(member.ref);
      const ring = geometryOf(member.geometry);
      if (!ring || !isClosed(ring)) continue;
      if (member.role === "inner") holes.push(ring);
      else outers.push(ring);
    }
    if (outers.length !== 1) {
      skippedBuildings += 1;
      continue;
    }
    const vertical = resolveVertical(element.tags);
    heightSources[vertical.heightSource] += 1;
    buildings.push({
      id: element.id,
      name: element.tags.name ?? null,
      kind:
        element.tags.building === "yes" ? "building" : element.tags.building,
      ...vertical,
      outer: outers[0],
      holes,
    });
    for (const wayId of memberWays) consumedBuildingWays.add(wayId);
  }

  for (const element of elements) {
    if (element.type !== "way" || !element.tags) continue;
    const ring = dedupeLine(geometryOf(element.geometry) ?? []);
    if (ring.length < 2) continue;
    const tags = element.tags;

    if (tags.building && !consumedBuildingWays.has(element.id)) {
      if (!isClosed(ring)) {
        skippedBuildings += 1;
        continue;
      }
      const vertical = resolveVertical(tags);
      heightSources[vertical.heightSource] += 1;
      buildings.push({
        id: element.id,
        name: tags.name ?? null,
        kind: tags.building === "yes" ? "building" : tags.building,
        ...vertical,
        outer: ring,
        holes: [],
      });
      continue;
    }

    if (tags.highway && tags.area !== "yes") {
      const kind = tags.highway;
      const width = resolveWidth(kind, tags);
      roads.push({
        id: element.id,
        name: tags.name ?? null,
        kind,
        ...width,
        coordinates: ring,
      });
      continue;
    }

    if (tags.railway && tags.railway !== "platform") {
      lines.push({
        id: element.id,
        kind: "railway",
        name: tags.name ?? null,
        coordinates: ring,
      });
      continue;
    }

    const closed = isClosed(ring);
    const water = tags.natural === "water" || tags.waterway === "riverbank";
    const waterLine = Boolean(tags.waterway) && !water;
    const coast = tags.natural === "coastline";
    const park =
      tags.leisure === "park" ||
      tags.leisure === "garden" ||
      tags.landuse === "grass" ||
      tags.landuse === "forest" ||
      tags.landuse === "recreation_ground" ||
      tags.landuse === "meadow" ||
      tags.landuse === "village_green";
    const pitch = tags.leisure === "pitch";

    if ((water || park || pitch) && closed) {
      areas.push({
        id: element.id,
        name: tags.name ?? null,
        kind: water ? "water" : pitch ? "pitch" : "park",
        outer: ring,
        holes: [],
      });
      continue;
    }
    if (waterLine || coast) {
      lines.push({
        id: element.id,
        kind: coast ? "coastline" : "waterway",
        name: tags.name ?? null,
        coordinates: ring,
      });
    }
  }

  for (const element of elements) {
    if (
      element.type !== "node" ||
      element.lat == null ||
      element.lon == null ||
      !element.tags
    )
      continue;
    const tags = element.tags;
    const kind =
      tags.amenity ||
      tags.tourism ||
      tags.historic ||
      tags.shop ||
      tags.railway ||
      tags.leisure;
    if (!kind && !tags.name) continue;
    if (
      element.lat < 19.5 ||
      element.lat > 22.5 ||
      element.lon < 69 ||
      element.lon > 72
    )
      continue;
    pois.push({
      id: element.id,
      name: tags.name ?? null,
      kind: kind ?? "place",
      longitude: round(element.lon),
      latitude: round(element.lat),
    });
  }

  return {
    meta: {
      source: "OpenStreetMap via Overpass API",
      endpoint,
      licence: "Open Database License (ODbL)",
      attribution: "© OpenStreetMap contributors",
      copyright: "https://www.openstreetmap.org/copyright",
      retrieved: new Date().toISOString(),
      center: CENTER,
      bounds: BOUNDS,
      projection: "local metres: x east, z = -(latitude-center)*110574, y up",
      counts: {
        buildings: buildings.length,
        skippedBuildings,
        roads: roads.length,
        areas: areas.length,
        lines: lines.length,
        pois: pois.length,
        heightSources,
      },
      notes: [
        "Building tops use OSM height, otherwise building:levels × 3 m, otherwise a 7.5 m estimate.",
        "Estimated heights are not surveyed measurements.",
        "Road widths use the OSM width tag when present. Otherwise they are class assumptions, not measured Veraval widths.",
        "Ways that extend outside the 1 km box are kept whole. Incomplete rings are skipped, not closed by invention.",
      ],
    },
    buildings,
    roads,
    areas,
    lines,
    pois,
  };
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.resolve(scriptDir, "../public/data/veraval-world.json");

const downloaded = await download();
const world = mainBuild(downloaded.elements, downloaded.endpoint);
if (world.buildings.length === 0 || world.roads.length === 0) {
  throw new Error(
    `Extract is incomplete: ${world.buildings.length} buildings, ${world.roads.length} roads. File was not written.`,
  );
}

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(world));
console.log(`Wrote ${outputPath}`);
console.log(JSON.stringify(world.meta.counts));
