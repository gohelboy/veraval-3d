import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  MeshLambertMaterial,
  PlaneGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  RepeatWrapping,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from "three";
import {
  distanceToRing,
  orient,
  pointInRing,
  pushTriangle,
  signedArea,
  toRing,
  triangulate,
} from "../geography/geometry.ts";
import { toLocal } from "../geography/coordinates.ts";
import type { AreaFeature, WorldData, XZ } from "../geography/types.ts";
import { blocksSpawn, buildBuildings } from "./BuildingGenerator.ts";
import { buildDecor, type DecorHandle } from "./decorate/DecorWorld.ts";
import { materials } from "./materials.ts";
import { buildLines, buildRoads, type RoadPolyline } from "./RoadGenerator.ts";

export type { RoadPolyline };

export type WorldReport = {
  sourceBuildings: number;
  uniqueBuildings: number;
  validBuildings: number;
  renderedBuildings: number;
  invalidBuildings: number;
  duplicatesRemoved: number;
  sourceRoads: number;
  renderedRoads: number;
  areaNote: string;
};

export type MapArea = { points: XZ[]; kind: string; name: string | null };

export type MapCategory = "hospital" | "worship" | "civic" | "shop" | "school";

export type MapPlace = {
  x: number;
  z: number;
  name: string;
  category: MapCategory;
};

export type BuiltWorld = {
  group: Group;
  colliderPositions: number[];
  roads: RoadPolyline[];
  areas: MapArea[];
  places: MapPlace[];
  spawn: { x: number; z: number; roadName: string | null };
  report: WorldReport;
  decor: DecorHandle;
};

const SPAWN_KINDS = new Set([
  "residential",
  "living_street",
  "tertiary",
  "secondary",
  "primary",
  "unclassified",
  "pedestrian",
]);

function knownArea(feature: AreaFeature): boolean {
  if (feature.kind === "water" || feature.kind === "pitch") return true;
  return (
    feature.classification === "leisure=park" ||
    feature.classification === "leisure=garden"
  );
}

function flatArea(feature: AreaFeature, y: number): Mesh | null {
  if (!knownArea(feature)) return null;
  const outer = orient(toRing(feature.outer), true);
  const holes = feature.holes
    .map((hole) => orient(toRing(hole), false))
    .filter((hole) => hole.length >= 3);
  const faces = triangulate(outer, holes);
  if (!faces) return null;
  const vertices = [outer, ...holes].flat();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  let area = 0;
  for (const face of faces) {
    const a = vertices[face[0] ?? -1];
    const b = vertices[face[1] ?? -1];
    const c = vertices[face[2] ?? -1];
    if (!a || !b || !c) continue;
    area += Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
    pushTriangle(
      positions,
      normals,
      [a.x, y, a.z],
      [b.x, y, b.z],
      [c.x, y, c.z],
      [0, 1, 0],
    );
    for (const point of [a, b, c]) uvs.push(point.x / 16, point.z / 16);
  }
  const ringArea = Math.abs(signedArea(outer));
  if (positions.length === 0 || area > ringArea * 1.35) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(normals), 3),
  );
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  const material =
    feature.kind === "water"
      ? materials.water
      : feature.kind === "pitch"
        ? materials.pitch
        : materials.park;
  const mesh = new Mesh(geometry, material);
  mesh.name = feature.name ?? feature.kind;
  mesh.receiveShadow = true;
  return mesh;
}

function gardenTrees(outer: XZ[]): Group {
  const group = new Group();
  group.name = "decorative-trees";
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const point of outer) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minZ = Math.min(minZ, point.z);
    maxZ = Math.max(maxZ, point.z);
  }
  let placed = 0;
  for (let x = minX + 10; x < maxX - 6 && placed < 18; x += 24) {
    for (let z = minZ + 10; z < maxZ - 6 && placed < 18; z += 24) {
      const jx = x + ((placed * 5) % 9) - 4;
      const jz = z + ((placed * 3) % 7) - 3;
      if (!pointInRing(jx, jz, outer) || distanceToRing(jx, jz, outer) < 6)
        continue;
      const tree = new Group();
      const trunk = new Mesh(
        new CylinderGeometry(0.14, 0.2, 2.2, 5),
        materials.trunk,
      );
      trunk.position.y = 1.1;
      trunk.castShadow = true;
      const canopy = new Mesh(new SphereGeometry(1.45, 6, 5), materials.canopy);
      canopy.position.y = 2.55 + (placed % 3) * 0.12;
      canopy.scale.y = 0.82;
      canopy.castShadow = true;
      tree.add(trunk, canopy);
      tree.position.set(jx, 0, jz);
      group.add(tree);
      placed += 1;
    }
  }
  return group;
}

function ground(): Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "#d2c0a0";
    context.fillRect(0, 0, 128, 128);
    for (let index = 0; index < 36; index += 1) {
      context.fillStyle =
        index % 2 === 0
          ? "rgba(120, 92, 58, 0.08)"
          : "rgba(255, 244, 220, 0.08)";
      context.fillRect((index * 41) % 128, (index * 17) % 128, 10, 6);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(48, 48);
  const material = materials.ground;
  material.map = texture;
  const geometry = new BufferGeometry();
  const size = 1600;
  const y = 0;
  const positions = [
    -size,
    y,
    -size,
    -size,
    y,
    size,
    size,
    y,
    -size,
    -size,
    y,
    size,
    size,
    y,
    size,
    size,
    y,
    -size,
  ];
  const normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  const uvs = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1];
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(normals), 3),
  );
  geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uvs), 2));
  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

function poiPriority(kind: string): number {
  if (kind === "station" || kind === "halt") return 0;
  if (kind === "place_of_worship") return 1;
  if (kind === "hospital" || kind === "school" || kind === "college") return 2;
  if (kind === "park" || kind === "garden") return 3;
  return 4;
}

function labelSprite(text: string): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.fillStyle = "rgba(255, 250, 244, 0.92)";
    context.fillRect(8, 10, 240, 44);
    context.font = "600 22px Segoe UI, sans-serif";
    context.fillStyle = "#1f1a17";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(text.slice(0, 22), 128, 32);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(
    new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(16, 4, 1);
  return sprite;
}

function chooseSpawn(
  roads: RoadPolyline[],
  footprints: XZ[][],
): { x: number; z: number; roadName: string | null } {
  const preferred = roads.filter((road) => SPAWN_KINDS.has(road.kind));
  const candidates = preferred.length > 0 ? preferred : roads;
  let best: {
    x: number;
    z: number;
    roadName: string | null;
    score: number;
  } | null = null;
  for (const road of candidates) {
    for (const point of road.points) {
      const distance = Math.hypot(point.x, point.z);
      if (distance > 220 || blocksSpawn(point.x, point.z, footprints)) continue;
      const score = distance + (road.name ? 0 : 15);
      if (!best || score < best.score)
        best = { x: point.x, z: point.z, roadName: road.name, score };
    }
  }
  if (best) return { x: best.x, z: best.z, roadName: best.roadName };
  for (const road of roads) {
    for (const point of road.points) {
      if (!blocksSpawn(point.x, point.z, footprints))
        return { x: point.x, z: point.z, roadName: road.name };
    }
  }
  throw new Error(
    "No mapped road point is clear of buildings, so the character has nowhere real to spawn.",
  );
}

export function buildWorld(data: WorldData): BuiltWorld {
  const group = new Group();
  group.add(ground());
  const landuse = new Group();
  landuse.name = "landuse";
  group.add(landuse);
  const mapAreas: MapArea[] = [];
  const parkRings: XZ[][] = [];
  let areaNote = "No unclassified green polygon is rendered.";
  for (const area of data.areas) {
    const outer = orient(toRing(area.outer), true);
    const mesh = flatArea(area, area.kind === "water" ? 0.02 : 0.03);
    if (!mesh) {
      if (area.kind === "park") {
        areaNote = `${area.name ?? "An area"} (way ${area.id}) was not rendered. Its tag is ${area.classification ?? "unclassified"}.`;
      }
      continue;
    }
    landuse.add(mesh);
    mapAreas.push({ points: outer, kind: area.kind, name: area.name });
    if (
      area.classification === "leisure=park" ||
      area.classification === "leisure=garden"
    ) {
      parkRings.push(outer);
      const trees = gardenTrees(outer);
      trees.name = "park-trees";
      group.add(trees);
      const centroid = outer.reduce(
        (sum, point) => ({ x: sum.x + point.x, z: sum.z + point.z }),
        { x: 0, z: 0 },
      );
      const label = labelSprite(area.name ?? "Park");
      label.position.set(
        centroid.x / outer.length,
        8,
        centroid.z / outer.length,
      );
      group.add(label);
      const hectares = (Math.abs(signedArea(outer)) / 10000).toFixed(1);
      areaNote = `${area.name ?? "This park"} is OSM way ${area.id}, tagged ${area.classification}, about ${hectares} ha. The original 18 trees stay. The path, benches, flowers, and garden lights inside the boundary are decorative.`;
    }
  }
  const roads = buildRoads(data.roads);
  const roadGroup = new Group();
  roadGroup.name = "roads";
  for (const mesh of roads.meshes) roadGroup.add(mesh);
  for (const mesh of buildLines(data.lines)) roadGroup.add(mesh);
  group.add(roadGroup);
  const buildings = buildBuildings(data.buildings);
  const buildingGroup = new Group();
  buildingGroup.name = "buildings";
  for (const mesh of buildings.meshes) buildingGroup.add(mesh);
  group.add(buildingGroup);
  group.add(footprintLines(buildings.sites));
  const places = data.pois.flatMap((poi) => {
    const place = toMapPlace(poi);
    return place ? [place] : [];
  });
  const hospitals = places.filter((place) => place.category === "hospital");
  const decor = buildDecor(
    buildings.sites,
    roads.polylines,
    parkRings,
    hospitals,
  );
  decor.update(0, 0);
  group.add(decor.group);

  const named = data.pois
    .filter((poi) => poi.name)
    .sort(
      (a, b) =>
        poiPriority(a.kind) - poiPriority(b.kind) ||
        Math.hypot(a.longitude - 70.3679, a.latitude - 20.9077) -
          Math.hypot(b.longitude - 70.3679, b.latitude - 20.9077),
    )
    .slice(0, 40);
  for (const poi of named) {
    if (!poi.name) continue;
    const local = toLocal(poi.longitude, poi.latitude);
    const sprite = labelSprite(poi.name);
    sprite.position.set(local.x, 12, local.z);
    group.add(sprite);
  }

  const spawn = chooseSpawn(roads.polylines, buildings.footprints);
  return {
    group,
    colliderPositions: buildings.colliderPositions,
    roads: roads.polylines,
    areas: mapAreas,
    places,
    spawn,
    report: {
      sourceBuildings: buildings.source,
      uniqueBuildings: buildings.unique,
      validBuildings: buildings.valid,
      renderedBuildings: buildings.rendered,
      invalidBuildings: buildings.skipped,
      duplicatesRemoved: buildings.duplicatesRemoved,
      sourceRoads: data.roads.length,
      renderedRoads: roads.rendered,
      areaNote,
    },
    decor,
  };
}

function pointNear(
  longitude: number,
  latitude: number,
  radius: number,
): boolean {
  const local = toLocal(longitude, latitude);
  return Math.hypot(local.x, local.z) <= radius;
}

export function buildStreetPreview(
  data: WorldData,
  radius = 95,
): { group: Group; decor: DecorHandle; focus: { x: number; z: number } } {
  const group = new Group();
  const groundMaterial = new MeshLambertMaterial({ color: 0xd2c0a0 });
  groundMaterial.userData.owned = true;
  const pad = new Mesh(
    new PlaneGeometry(radius * 2.6, radius * 2.6),
    groundMaterial,
  );
  pad.rotation.x = -Math.PI / 2;
  pad.receiveShadow = true;
  group.add(pad);

  const buildings = data.buildings.filter((building) => {
    if (building.outer.length === 0) return false;
    let x = 0;
    let z = 0;
    for (const pair of building.outer) {
      const local = toLocal(pair[0], pair[1]);
      x += local.x;
      z += local.z;
    }
    return (
      Math.hypot(x / building.outer.length, z / building.outer.length) <= radius
    );
  });
  const roads = data.roads.filter((road) =>
    road.coordinates.some((pair) => pointNear(pair[0], pair[1], radius)),
  );
  const builtBuildings = buildBuildings(buildings);
  const builtRoads = buildRoads(roads);
  const buildingGroup = new Group();
  buildingGroup.name = "buildings";
  for (const mesh of builtBuildings.meshes) buildingGroup.add(mesh);
  group.add(buildingGroup);
  const roadGroup = new Group();
  roadGroup.name = "roads";
  for (const mesh of builtRoads.meshes) roadGroup.add(mesh);
  group.add(roadGroup);
  const decor = buildDecor(builtBuildings.sites, builtRoads.polylines, [], []);
  decor.show("markers", false);
  decor.group.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) material.userData.owned = true;
  });
  group.add(decor.group);
  const focus = chooseSpawn(builtRoads.polylines, builtBuildings.footprints);
  return { group, decor, focus };
}

function footprintLines(sites: { outer: XZ[] }[]): LineSegments {
  const positions: number[] = [];
  for (const site of sites) {
    for (let index = 0; index < site.outer.length; index += 1) {
      const start = site.outer[index];
      const end = site.outer[(index + 1) % site.outer.length];
      if (!start || !end) continue;
      positions.push(start.x, 0.25, start.z, end.x, 0.25, end.z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  const lines = new LineSegments(
    geometry,
    new LineBasicMaterial({ color: 0xf0d78c }),
  );
  lines.name = "footprints";
  lines.visible = false;
  return lines;
}

const SHOP_KINDS = new Set([
  "restaurant",
  "fuel",
  "stationery",
  "department_store",
  "florist",
  "clothes",
  "ice_cream",
  "mobile_phone",
  "yes",
]);

function toMapPlace(poi: {
  name: string | null;
  kind: string;
  longitude: number;
  latitude: number;
}): MapPlace | null {
  const local = toLocal(poi.longitude, poi.latitude);
  if (poi.kind === "hospital")
    return { ...local, name: poi.name ?? "Hospital", category: "hospital" };
  if (
    poi.kind === "school" ||
    poi.kind === "college" ||
    poi.kind === "university"
  ) {
    return { ...local, name: poi.name ?? "School", category: "school" };
  }
  if (poi.kind === "place_of_worship")
    return {
      ...local,
      name: poi.name ?? "Place of worship",
      category: "worship",
    };
  if (
    [
      "police",
      "library",
      "station",
      "bank",
      "clinic",
      "doctors",
      "dentist",
    ].includes(poi.kind)
  ) {
    if (!poi.name) return null;
    return { ...local, name: poi.name, category: "civic" };
  }
  if (SHOP_KINDS.has(poi.kind) && poi.name)
    return { ...local, name: poi.name, category: "shop" };
  return null;
}

export function nearestNamedRoad(
  roads: RoadPolyline[],
  x: number,
  z: number,
): { name: string; distance: number } | null {
  let best: { name: string; distance: number } | null = null;
  for (const road of roads) {
    if (!road.name) continue;
    for (let index = 0; index < road.points.length - 1; index += 1) {
      const start = road.points[index];
      const end = road.points[index + 1];
      if (!start || !end) continue;
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const lengthSquared = dx * dx + dz * dz;
      const t =
        lengthSquared === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((x - start.x) * dx + (z - start.z) * dz) / lengthSquared,
              ),
            );
      const distance = Math.hypot(
        x - (start.x + dx * t),
        z - (start.z + dz * t),
      );
      if (!best || distance < best.distance)
        best = { name: road.name, distance };
    }
  }
  return best;
}
