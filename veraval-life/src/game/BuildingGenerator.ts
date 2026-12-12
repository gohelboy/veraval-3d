import { BufferAttribute, BufferGeometry, Mesh } from "three";
import {
  distanceToRing,
  orient,
  pointInRing,
  pushTriangle,
  signedArea,
  toRing,
  triangulate,
} from "../geography/geometry.ts";
import type { BuildingFeature, XZ } from "../geography/types.ts";
import {
  facadeMaterial,
  plainFacadeMaterial,
  roofMaterialFor,
} from "./materials.ts";

type Bucket = {
  positions: number[];
  normals: number[];
  uvs: number[];
  material: ReturnType<typeof facadeMaterial>;
};

export type BuildingSite = {
  id: number;
  kind: string;
  name: string | null;
  top: number;
  area: number;
  outer: XZ[];
};

export type BuiltBuildings = {
  meshes: Mesh[];
  colliderPositions: number[];
  footprints: XZ[][];
  sites: BuildingSite[];
  source: number;
  unique: number;
  valid: number;
  rendered: number;
  skipped: number;
  duplicatesRemoved: number;
};

function addFlat(
  bucket: Bucket,
  vertices: XZ[],
  faces: number[][],
  y: number,
  upward: boolean,
): void {
  const normal: [number, number, number] = upward ? [0, 1, 0] : [0, -1, 0];
  for (const face of faces) {
    const a = vertices[face[0] ?? -1];
    const b = vertices[face[1] ?? -1];
    const c = vertices[face[2] ?? -1];
    if (!a || !b || !c) continue;
    const ordered = upward ? [a, b, c] : [a, c, b];
    pushTriangle(
      bucket.positions,
      bucket.normals,
      [ordered[0].x, y, ordered[0].z],
      [ordered[1].x, y, ordered[1].z],
      [ordered[2].x, y, ordered[2].z],
      normal,
    );
    for (const point of ordered) bucket.uvs.push(point.x / 12, point.z / 12);
  }
}

function addWalls(
  ring: XZ[],
  base: number,
  top: number,
  bucket: Bucket,
  collider: number[] | null,
  uShift: number,
  closed = true,
): void {
  let distance = 0;
  const count = closed ? ring.length : Math.max(0, ring.length - 1);
  for (let index = 0; index < count; index += 1) {
    const start = ring[index];
    const end = closed ? ring[(index + 1) % ring.length] : ring[index + 1];
    if (!start || !end) continue;
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const length = Math.hypot(dx, dz);
    if (length < 0.05) continue;
    const normal: [number, number, number] = [dz / length, 0, -dx / length];
    const a: [number, number, number] = [start.x, base, start.z];
    const b: [number, number, number] = [end.x, base, end.z];
    const c: [number, number, number] = [end.x, top, end.z];
    const d: [number, number, number] = [start.x, top, start.z];
    pushTriangle(bucket.positions, bucket.normals, a, c, b, normal);
    pushTriangle(bucket.positions, bucket.normals, a, d, c, normal);
    const u0 = distance / 4.5 + uShift;
    const u1 = (distance + length) / 4.5 + uShift;
    const v1 = (top - base) / 9;
    bucket.uvs.push(u0, 0, u1, v1, u1, 0, u0, 0, u0, v1, u1, v1);
    collider?.push(
      a[0],
      a[1],
      a[2],
      b[0],
      b[1],
      b[2],
      c[0],
      c[1],
      c[2],
      a[0],
      a[1],
      a[2],
      c[0],
      c[1],
      c[2],
      d[0],
      d[1],
      d[2],
    );
    distance += length;
  }
}

type Prepared = {
  feature: BuildingFeature;
  outer: XZ[];
  holes: XZ[][];
  area: number;
  cx: number;
  cz: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
};

function boundsOf(
  ring: XZ[],
): Pick<Prepared, "minX" | "maxX" | "minZ" | "maxZ" | "cx" | "cz"> {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let cx = 0;
  let cz = 0;
  for (const point of ring) {
    minX = Math.min(minX, point.x);
    maxX = Math.max(maxX, point.x);
    minZ = Math.min(minZ, point.z);
    maxZ = Math.max(maxZ, point.z);
    cx += point.x;
    cz += point.z;
  }
  return { minX, maxX, minZ, maxZ, cx: cx / ring.length, cz: cz / ring.length };
}

function facesArea(vertices: XZ[], faces: number[][]): number {
  let area = 0;
  for (const face of faces) {
    const a = vertices[face[0] ?? -1];
    const b = vertices[face[1] ?? -1];
    const c = vertices[face[2] ?? -1];
    if (!a || !b || !c) continue;
    area += Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) / 2;
  }
  return area;
}

class FootprintGrid {
  private readonly cells = new Map<string, Prepared[]>();

  add(item: Prepared): void {
    this.visit(item.minX, item.maxX, item.minZ, item.maxZ, (key) => {
      const list = this.cells.get(key) ?? [];
      list.push(item);
      this.cells.set(key, list);
    });
  }

  around(x: number, z: number): Prepared[] {
    return this.cells.get(this.key(x, z)) ?? [];
  }

  overlaps(item: Prepared): boolean {
    const seen = new Set<Prepared>();
    const x0 = Math.floor(item.minX / 24);
    const x1 = Math.floor(item.maxX / 24);
    const z0 = Math.floor(item.minZ / 24);
    const z1 = Math.floor(item.maxZ / 24);
    for (let x = x0; x <= x1; x += 1) {
      for (let z = z0; z <= z1; z += 1) {
        for (const other of this.cells.get(`${x},${z}`) ?? []) {
          if (seen.has(other)) continue;
          seen.add(other);
          if (
            pointInRing(item.cx, item.cz, other.outer) ||
            pointInRing(other.cx, other.cz, item.outer)
          )
            return true;
        }
      }
    }
    return false;
  }

  private key(x: number, z: number): string {
    return `${Math.floor(x / 24)},${Math.floor(z / 24)}`;
  }

  private visit(
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    visit: (key: string) => void,
  ): void {
    const x0 = Math.floor(minX / 24);
    const x1 = Math.floor(maxX / 24);
    const z0 = Math.floor(minZ / 24);
    const z1 = Math.floor(maxZ / 24);
    for (let x = x0; x <= x1; x += 1) {
      for (let z = z0; z <= z1; z += 1) visit(`${x},${z}`);
    }
  }
}

function faceIsHidden(
  start: XZ,
  end: XZ,
  self: Prepared,
  grid: FootprintGrid,
): boolean {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.05) return true;
  const x = (start.x + end.x) / 2 + (dz / length) * 0.45;
  const z = (start.z + end.z) / 2 + (-dx / length) * 0.45;
  return grid
    .around(x, z)
    .some((other) => other !== self && pointInRing(x, z, other.outer));
}

export function blocksSpawn(x: number, z: number, footprints: XZ[][]): boolean {
  for (const ring of footprints) {
    if (pointInRing(x, z, ring) || distanceToRing(x, z, ring) < 1.15)
      return true;
  }
  return false;
}

function bucketFor(
  buckets: Map<string, Bucket>,
  material: Bucket["material"],
): Bucket {
  const bucket = buckets.get(material.uuid) ?? {
    positions: [],
    normals: [],
    uvs: [],
    material,
  };
  buckets.set(material.uuid, bucket);
  return bucket;
}

export function buildBuildings(features: BuildingFeature[]): BuiltBuildings {
  const buckets = new Map<string, Bucket>();
  const colliderPositions: number[] = [];
  const footprints: XZ[][] = [];
  const sites: BuildingSite[] = [];
  const ids = new Set<number>();
  let skipped = 0;
  let duplicatesRemoved = 0;
  const prepared: Prepared[] = [];

  for (const feature of features) {
    ids.add(feature.id);
    const outer = orient(toRing(feature.outer), true);
    const holes = feature.holes
      .map((hole) => orient(toRing(hole), false))
      .filter((hole) => hole.length >= 3);
    const area = Math.abs(signedArea(outer));
    if (outer.length < 3 || area < 1 || feature.top <= feature.base + 0.4) {
      skipped += 1;
      continue;
    }
    const box = boundsOf(outer);
    prepared.push({ feature, outer, holes, area, ...box });
  }

  prepared.sort((a, b) => {
    const aMapped = a.feature.id > 0 ? 0 : 1;
    const bMapped = b.feature.id > 0 ? 0 : 1;
    if (aMapped !== bMapped) return aMapped - bMapped;
    return b.area - a.area;
  });

  const grid = new FootprintGrid();
  const accepted: Prepared[] = [];
  for (const item of prepared) {
    if (grid.overlaps(item)) {
      duplicatesRemoved += 1;
      continue;
    }
    grid.add(item);
    accepted.push(item);
  }

  let rendered = 0;
  let meshInvalid = 0;
  for (const item of accepted) {
    const { feature, outer, holes } = item;
    const faces = triangulate(outer, holes);
    const vertices = [outer, ...holes].flat();
    if (!faces || facesArea(vertices, faces) > item.area * 1.35) {
      skipped += 1;
      meshInvalid += 1;
      continue;
    }
    const wall = bucketFor(buckets, facadeMaterial(feature.id, feature.kind));
    const plain = bucketFor(buckets, plainFacadeMaterial(feature.id));
    const roof = bucketFor(buckets, roofMaterialFor(feature.id, feature.kind));
    addFlat(roof, vertices, faces, feature.top, true);
    addFlat(plain, vertices, faces, feature.base, false);
    const uShift = (Math.abs(feature.id) % 5) * 0.17;
    for (let index = 0; index < outer.length; index += 1) {
      const start = outer[index];
      const end = outer[(index + 1) % outer.length];
      if (!start || !end) continue;
      const hidden = faceIsHidden(start, end, item, grid);
      addWalls(
        [start, end],
        feature.base,
        feature.top,
        hidden ? plain : wall,
        colliderPositions,
        uShift,
        false,
      );
      addWalls(
        [start, end],
        feature.top,
        feature.top + 0.35,
        roof,
        null,
        0,
        false,
      );
    }
    for (const hole of holes)
      addWalls(
        hole,
        feature.base,
        feature.top,
        plain,
        colliderPositions,
        uShift,
      );
    if (feature.base > 0.35) {
      for (const face of faces) {
        const a = vertices[face[0] ?? -1];
        const b = vertices[face[1] ?? -1];
        const c = vertices[face[2] ?? -1];
        if (!a || !b || !c) continue;
        colliderPositions.push(
          a.x,
          feature.base,
          a.z,
          c.x,
          feature.base,
          c.z,
          b.x,
          feature.base,
          b.z,
        );
      }
    }
    footprints.push(outer);
    sites.push({
      id: feature.id,
      kind: feature.kind,
      name: feature.name,
      top: feature.top,
      area: item.area,
      outer,
    });
    rendered += 1;
  }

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
    geometry.setAttribute(
      "uv",
      new BufferAttribute(new Float32Array(bucket.uvs), 2),
    );
    const mesh = new Mesh(geometry, bucket.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }

  return {
    meshes,
    colliderPositions,
    footprints,
    sites,
    source: features.length,
    unique: ids.size,
    valid: prepared.length - meshInvalid,
    rendered,
    skipped,
    duplicatesRemoved,
  };
}
