import { ShapeUtils, Vector2 } from "three";
import type { LonLat, XZ } from "./types.ts";
import { toLocal } from "./coordinates.ts";

export function toRing(coordinates: LonLat[]): XZ[] {
  const ring: XZ[] = [];
  for (const [longitude, latitude] of coordinates) {
    const point = toLocal(longitude, latitude);
    const previous = ring[ring.length - 1];
    if (
      previous &&
      Math.hypot(previous.x - point.x, previous.z - point.z) < 0.08
    )
      continue;
    ring.push(point);
  }
  if (ring.length > 2) {
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first && last && Math.hypot(first.x - last.x, first.z - last.z) < 0.25)
      ring.pop();
  }
  return ring;
}

export function signedArea(ring: XZ[]): number {
  let area = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    if (!current || !next) continue;
    area += current.x * next.z - next.x * current.z;
  }
  return area / 2;
}

export function orient(ring: XZ[], counterclockwise: boolean): XZ[] {
  if (ring.length < 3) return ring;
  const positive = signedArea(ring) > 0;
  if (positive === counterclockwise) return ring;
  return [...ring].reverse();
}

export function triangulate(outer: XZ[], holes: XZ[][]): number[][] | null {
  if (outer.length < 3 || Math.abs(signedArea(outer)) < 0.8) return null;
  const contour = outer.map((point) => new Vector2(point.x, point.z));
  const holeContours = holes
    .filter((hole) => hole.length >= 3)
    .map((hole) => hole.map((point) => new Vector2(point.x, point.z)));
  const faces = ShapeUtils.triangulateShape(contour, holeContours);
  return faces.length > 0 ? faces : null;
}

export function pointInRing(x: number, z: number, ring: XZ[]): boolean {
  let inside = false;
  for (
    let index = 0, previous = ring.length - 1;
    index < ring.length;
    previous = index, index += 1
  ) {
    const current = ring[index];
    const prior = ring[previous];
    if (!current || !prior) continue;
    const crosses = current.z > z !== prior.z > z;
    if (!crosses) continue;
    const edgeX =
      ((prior.x - current.x) * (z - current.z)) / (prior.z - current.z + 1e-9) +
      current.x;
    if (x < edgeX) inside = !inside;
  }
  return inside;
}

function distanceToSegment(x: number, z: number, start: XZ, end: XZ): number {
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
  return Math.hypot(x - (start.x + dx * t), z - (start.z + dz * t));
}

export function distanceToRing(x: number, z: number, ring: XZ[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index < ring.length; index += 1) {
    const start = ring[index];
    const end = ring[(index + 1) % ring.length];
    if (!start || !end) continue;
    best = Math.min(best, distanceToSegment(x, z, start, end));
  }
  return best;
}

export function pushTriangle(
  positions: number[],
  normals: number[],
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  c: readonly [number, number, number],
  normal: readonly [number, number, number],
): void {
  positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  normals.push(
    normal[0],
    normal[1],
    normal[2],
    normal[0],
    normal[1],
    normal[2],
    normal[0],
    normal[1],
    normal[2],
  );
}
