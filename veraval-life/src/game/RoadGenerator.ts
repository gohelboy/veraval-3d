import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  type MeshStandardMaterial,
} from "three";
import { toRing } from "../geography/geometry.ts";
import type { LineFeature, RoadFeature, XZ } from "../geography/types.ts";
import { materials, roadMaterial } from "./materials.ts";

export type RoadPolyline = {
  name: string | null;
  kind: string;
  width: number;
  points: XZ[];
};

const PLAY_LIMIT = 640;

type Bucket = {
  positions: number[];
  normals: number[];
  material: MeshStandardMaterial;
};

function clipSegment(start: XZ, end: XZ): [XZ, XZ] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const edges = [
    { p: -dx, q: start.x + PLAY_LIMIT },
    { p: dx, q: PLAY_LIMIT - start.x },
    { p: -dz, q: start.z + PLAY_LIMIT },
    { p: dz, q: PLAY_LIMIT - start.z },
  ];
  for (const edge of edges) {
    if (Math.abs(edge.p) < 1e-9) {
      if (edge.q < 0) return null;
      continue;
    }
    const t = edge.q / edge.p;
    if (edge.p < 0) {
      if (t > t1) return null;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return null;
      if (t < t1) t1 = t;
    }
  }
  return [
    { x: start.x + t0 * dx, z: start.z + t0 * dz },
    { x: start.x + t1 * dx, z: start.z + t1 * dz },
  ];
}

function clipPolyline(points: XZ[]): XZ[][] {
  const runs: XZ[][] = [];
  let run: XZ[] = [];
  const push = (point: XZ) => {
    const previous = run[run.length - 1];
    if (
      !previous ||
      Math.hypot(previous.x - point.x, previous.z - point.z) > 0.25
    )
      run.push(point);
  };
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) continue;
    const clipped = clipSegment(start, end);
    if (!clipped) {
      if (run.length > 1) runs.push(run);
      run = [];
      continue;
    }
    push(clipped[0]);
    push(clipped[1]);
    const outside =
      Math.abs(end.x) > PLAY_LIMIT || Math.abs(end.z) > PLAY_LIMIT;
    if (outside) {
      if (run.length > 1) runs.push(run);
      run = [];
    }
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

function direction(start: XZ, end: XZ): XZ | null {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.2) return null;
  return { x: dx / length, z: dz / length };
}

function triangleArea(a: XZ, b: XZ, c: XZ): number {
  return Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
}

function ribbon(points: XZ[], width: number, y: number): BufferGeometry | null {
  if (points.length < 2) return null;
  const half = width / 2;
  const segmentDirections: (XZ | null)[] = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    segmentDirections.push(start && end ? direction(start, end) : null);
  }
  const left: XZ[] = [];
  const right: XZ[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const incoming = index > 0 ? segmentDirections[index - 1] : null;
    const outgoing = segmentDirections[index] ?? null;
    if (!current || (!incoming && !outgoing)) continue;
    const combined =
      incoming && outgoing
        ? { x: incoming.x + outgoing.x, z: incoming.z + outgoing.z }
        : (outgoing ?? incoming);
    if (!combined) continue;
    const length = Math.hypot(combined.x, combined.z) || 1;
    const forward = { x: combined.x / length, z: combined.z / length };
    const perpendicular = { x: -forward.z, z: forward.x };
    const reference = outgoing ?? incoming;
    const alignment = reference
      ? perpendicular.x * -reference.z + perpendicular.z * reference.x
      : 1;
    const scale = Math.abs(alignment) > 0.35 ? Math.min(1.7, 1 / alignment) : 1;
    left.push({
      x: current.x + perpendicular.x * half * scale,
      z: current.z + perpendicular.z * half * scale,
    });
    right.push({
      x: current.x - perpendicular.x * half * scale,
      z: current.z - perpendicular.z * half * scale,
    });
  }
  const positions: number[] = [];
  const normals: number[] = [];
  for (let index = 0; index < left.length - 1; index += 1) {
    const a = left[index];
    const b = right[index];
    const c = right[index + 1];
    const d = left[index + 1];
    const start = points[index];
    const end = points[index + 1];
    if (!a || !b || !c || !d || !start || !end) continue;
    const span = Math.hypot(end.x - start.x, end.z - start.z);
    const area = triangleArea(a, b, c) + triangleArea(a, c, d);
    if (span < 0.2 || area > span * width * 2.4 + 2) continue;
    for (const point of [a, b, c, a, c, d]) {
      positions.push(point.x, y, point.z);
      normals.push(0, 1, 0);
    }
  }
  if (positions.length === 0) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3),
  );
  geometry.setAttribute(
    "normal",
    new BufferAttribute(new Float32Array(normals), 3),
  );
  return geometry;
}

function mergeInto(target: Bucket, geometry: BufferGeometry): void {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  for (let index = 0; index < position.count; index += 1) {
    target.positions.push(
      position.getX(index),
      position.getY(index),
      position.getZ(index),
    );
    target.normals.push(
      normal.getX(index),
      normal.getY(index),
      normal.getZ(index),
    );
  }
  geometry.dispose();
}

function addRibbon(
  buckets: Map<string, Bucket>,
  material: MeshStandardMaterial,
  points: XZ[],
  width: number,
  y: number,
): boolean {
  let added = false;
  for (const run of clipPolyline(points)) {
    const geometry = ribbon(run, width, y);
    if (!geometry) continue;
    const bucket = buckets.get(material.uuid) ?? {
      positions: [],
      normals: [],
      material,
    };
    mergeInto(bucket, geometry);
    buckets.set(material.uuid, bucket);
    added = true;
  }
  return added;
}

function meshesFrom(
  buckets: Map<string, Bucket>,
  receiveShadow: boolean,
): Mesh[] {
  const meshes: Mesh[] = [];
  for (const bucket of buckets.values()) {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(bucket.positions), 3),
    );
    geometry.setAttribute(
      "normal",
      new BufferAttribute(new Float32Array(bucket.normals), 3),
    );
    const mesh = new Mesh(geometry, bucket.material);
    mesh.receiveShadow = receiveShadow;
    meshes.push(mesh);
  }
  return meshes;
}

const MARKED = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
]);

export function buildRoads(features: RoadFeature[]): {
  meshes: Mesh[];
  polylines: RoadPolyline[];
  rendered: number;
} {
  const buckets = new Map<string, Bucket>();
  const polylines: RoadPolyline[] = [];
  let rendered = 0;

  for (const feature of features) {
    const points = toRing(feature.coordinates);
    if (points.length < 2) continue;
    const surface = roadMaterial(feature.kind);
    const pedestrian =
      feature.kind === "footway" ||
      feature.kind === "path" ||
      feature.kind === "steps" ||
      feature.kind === "cycleway";
    const raised = pedestrian ? 0.09 : 0.08;
    let drew = false;
    if (!pedestrian && feature.width >= 5.5) {
      drew =
        addRibbon(buckets, materials.sidewalk, points, feature.width, 0.04) ||
        drew;
      drew =
        addRibbon(
          buckets,
          surface,
          points,
          Math.max(2.4, feature.width - 2.3),
          raised,
        ) || drew;
    } else {
      drew = addRibbon(buckets, surface, points, feature.width, raised) || drew;
    }
    if (MARKED.has(feature.kind))
      addRibbon(buckets, materials.marking, points, 0.16, raised + 0.02);
    if (drew) rendered += 1;
    polylines.push({
      name: feature.name,
      kind: feature.kind,
      width: feature.width,
      points,
    });
  }

  return { meshes: meshesFrom(buckets, true), polylines, rendered };
}

export function buildLines(features: LineFeature[]): Mesh[] {
  const buckets = new Map<string, Bucket>();
  for (const feature of features) {
    const points = toRing(feature.coordinates);
    const width =
      feature.kind === "railway" ? 2.4 : feature.kind === "coastline" ? 6 : 4;
    const y = feature.kind === "railway" ? 0.06 : 0.03;
    const material =
      feature.kind === "railway"
        ? materials.railway
        : feature.kind === "waterway"
          ? materials.water
          : materials.coastline;
    addRibbon(buckets, material, points, width, y);
  }
  return meshesFrom(buckets, false);
}
