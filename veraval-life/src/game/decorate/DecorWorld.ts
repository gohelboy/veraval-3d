import {
  BufferAttribute,
  BufferGeometry,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three";
import { distanceToRing, pointInRing } from "../../geography/geometry.ts";
import type { BuildingSite } from "../BuildingGenerator.ts";
import type { RoadPolyline } from "../RoadGenerator.ts";
import type { XZ } from "../../geography/types.ts";

export type AreaCategory =
  | "commercial"
  | "residential"
  | "park"
  | "institutional"
  | "industrial"
  | "unknown";

export type DecorStats = {
  windows: number;
  doors: number;
  awnings: number;
  signs: number;
  balconies: number;
  tanks: number;
  trees: number;
  palms: number;
  bushes: number;
  flowers: number;
  grass: number;
  benches: number;
  bins: number;
  lights: number;
  planters: number;
  litWindows: number;
  categories: Record<AreaCategory, number>;
  preservedParkTrees: number;
};

export type DecorHandle = {
  group: Group;
  stats: DecorStats;
  update(x: number, z: number): void;
  show(layer: "vegetation" | "props" | "markers", visible: boolean): void;
  setNight(amount: number): void;
  setDetail(near: number, far: number): void;
  visibleChunks: number;
  lamps: { x: number; z: number }[];
};

const CHUNK = 120;
const UP = new Vector3(0, 1, 0);

type RoadStyle = "commercial" | "residential" | "primary" | "quiet";
type Segment = {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  width: number;
  name: string | null;
  style: RoadStyle;
};
type Stamp = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  lod: 0 | 1;
  sx: number;
  sy: number;
  sz: number;
};
type Kind =
  | "window"
  | "windowLit"
  | "door"
  | "shutter"
  | "awning"
  | "sign"
  | "tank"
  | "balcony"
  | "tree"
  | "palm"
  | "bush"
  | "grass"
  | "flower"
  | "light"
  | "bulb"
  | "pool"
  | "bench"
  | "bin"
  | "planter"
  | "path";

const VEGETATION = new Set<Kind>(["tree", "palm", "bush", "grass", "flower"]);

function mix(id: number, salt: number): number {
  let hash = Math.imul(id | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 16), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function roadStyle(road: RoadPolyline): RoadStyle {
  if (/bazaar|market/i.test(road.name ?? "")) return "commercial";
  if (road.kind === "residential" || road.kind === "living_street")
    return "residential";
  if (
    road.kind === "primary" ||
    road.kind === "secondary" ||
    road.kind === "tertiary" ||
    road.kind === "tertiary_link"
  )
    return "primary";
  return "quiet";
}

function classify(
  kind: string,
  near: { style: RoadStyle; distance: number } | null,
  inPark: boolean,
): AreaCategory {
  if (inPark) return "park";
  if (
    [
      "mosque",
      "temple",
      "church",
      "religious",
      "shrine",
      "train_station",
      "school",
      "college",
      "hospital",
      "clinic",
    ].includes(kind)
  ) {
    return "institutional";
  }
  if (["industrial", "warehouse", "factory"].includes(kind))
    return "industrial";
  if (
    ["commercial", "retail", "supermarket", "office", "kiosk", "shop"].includes(
      kind,
    )
  )
    return "commercial";
  if (
    ["house", "residential", "apartments", "detached", "terrace"].includes(kind)
  )
    return "residential";
  if (near && near.style === "commercial" && near.distance < 16)
    return "commercial";
  return "unknown";
}

function painted(geometry: BufferGeometry, color: number): BufferGeometry {
  const mesh = geometry.toNonIndexed();
  const count = mesh.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const red = ((color >> 16) & 255) / 255;
  const green = ((color >> 8) & 255) / 255;
  const blue = (color & 255) / 255;
  for (let index = 0; index < count; index += 1) {
    colors[index * 3] = red;
    colors[index * 3 + 1] = green;
    colors[index * 3 + 2] = blue;
  }
  mesh.setAttribute("color", new BufferAttribute(colors, 3));
  return mesh;
}

function join(parts: BufferGeometry[]): BufferGeometry {
  let count = 0;
  for (const part of parts) count += part.getAttribute("position").count;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let cursor = 0;
  for (const part of parts) {
    const position = part.getAttribute("position");
    const normal = part.getAttribute("normal");
    const color = part.getAttribute("color");
    positions.set(position.array as Float32Array, cursor);
    normals.set(normal.array as Float32Array, cursor);
    colors.set(color.array as Float32Array, cursor);
    cursor += position.array.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  return geometry;
}

function props(): Record<Kind, BufferGeometry> {
  const window = painted(new BoxGeometry(0.72, 0.86, 0.06), 0x243044);
  const windowLit = window;
  const door = painted(
    new BoxGeometry(0.86, 1.9, 0.07).translate(0, 0.95, 0),
    0x6d4030,
  );
  const shutter = painted(
    new BoxGeometry(1.35, 2.05, 0.07).translate(0, 1.02, 0),
    0xc56a3a,
  );
  const awning = painted(
    new BoxGeometry(1.7, 0.08, 0.85).translate(0, 2.45, 0.4),
    0xb8433a,
  );
  const sign = painted(
    new BoxGeometry(1.15, 0.42, 0.06).translate(0, 3.15, 0.05),
    0xf0d78c,
  );
  const tank = painted(
    new CylinderGeometry(0.42, 0.42, 0.7, 6).translate(0, 0.35, 0),
    0x9aa3ab,
  );
  const balcony = painted(
    new BoxGeometry(1.35, 0.1, 0.48).translate(0, 0, 0.28),
    0xd9c7aa,
  );
  const tree = join([
    painted(
      new CylinderGeometry(0.12, 0.18, 1.7, 5).translate(0, 0.85, 0),
      0x6b4a32,
    ),
    painted(new ConeGeometry(1.15, 1.7, 6).translate(0, 2.15, 0), 0x3e7a46),
  ]);
  const palm = join([
    painted(
      new CylinderGeometry(0.1, 0.16, 3.1, 5).translate(0, 1.55, 0),
      0x7a5a38,
    ),
    painted(new ConeGeometry(1.05, 0.85, 6).translate(0, 3.35, 0), 0x2f6b3c),
  ]);
  const bush = painted(
    new ConeGeometry(0.55, 0.7, 5).translate(0, 0.35, 0),
    0x4c8748,
  );
  const grass = painted(
    new ConeGeometry(0.28, 0.45, 4).translate(0, 0.22, 0),
    0x6a9a52,
  );
  const flower = painted(
    new BoxGeometry(1.4, 0.16, 0.7).translate(0, 0.08, 0),
    0xd45d73,
  );
  const light = painted(
    new BoxGeometry(0.12, 4.6, 0.12).translate(0, 2.3, 0),
    0x5c564e,
  );
  const bulb = painted(
    new BoxGeometry(0.55, 0.16, 0.28).translate(0, 4.55, 0.16),
    0xf4e2a2,
  );
  const pool = new CircleGeometry(1.7, 7).rotateX(-Math.PI / 2);
  const bench = join([
    painted(new BoxGeometry(1.3, 0.1, 0.42).translate(0, 0.42, 0), 0x8b6240),
    painted(new BoxGeometry(1.3, 0.4, 0.08).translate(0, 0.7, 0.16), 0x6b452c),
  ]);
  const bin = painted(
    new BoxGeometry(0.38, 0.7, 0.38).translate(0, 0.35, 0),
    0x2f6a4a,
  );
  const planter = join([
    painted(new BoxGeometry(0.7, 0.38, 0.7).translate(0, 0.19, 0), 0x8a6844),
    painted(new ConeGeometry(0.32, 0.45, 5).translate(0, 0.55, 0), 0x3f7a42),
  ]);
  const path = painted(
    new BoxGeometry(2.05, 0.05, 2.05).translate(0, 0.045, 0),
    0xc4b49a,
  );
  return {
    window,
    windowLit,
    door,
    shutter,
    awning,
    sign,
    tank,
    balcony,
    tree,
    palm,
    bush,
    grass,
    flower,
    light,
    bulb,
    pool,
    bench,
    bin,
    planter,
    path,
  };
}

function flatMaterial(): MeshLambertMaterial {
  return new MeshLambertMaterial({ vertexColors: true });
}

class RoadIndex {
  private readonly cells = new Map<string, Segment[]>();

  constructor(roads: RoadPolyline[]) {
    for (const road of roads) {
      const style = roadStyle(road);
      for (let index = 0; index < road.points.length - 1; index += 1) {
        const start = road.points[index];
        const end = road.points[index + 1];
        if (!start || !end) continue;
        const segment: Segment = {
          ax: start.x,
          az: start.z,
          bx: end.x,
          bz: end.z,
          width: road.width,
          name: road.name,
          style,
        };
        this.cover(segment);
      }
    }
  }

  nearest(
    x: number,
    z: number,
  ): {
    distance: number;
    width: number;
    style: RoadStyle;
    name: string | null;
  } | null {
    let best: {
      distance: number;
      width: number;
      style: RoadStyle;
      name: string | null;
    } | null = null;
    const cx = Math.floor(x / 40);
    const cz = Math.floor(z / 40);
    for (let ix = cx - 1; ix <= cx + 1; ix += 1) {
      for (let iz = cz - 1; iz <= cz + 1; iz += 1) {
        for (const segment of this.cells.get(`${ix},${iz}`) ?? []) {
          const distance = this.distance(x, z, segment);
          if (!best || distance < best.distance)
            best = {
              distance,
              width: segment.width,
              style: segment.style,
              name: segment.name,
            };
        }
      }
    }
    return best;
  }

  private cover(segment: Segment): void {
    const minX = Math.min(segment.ax, segment.bx);
    const maxX = Math.max(segment.ax, segment.bx);
    const minZ = Math.min(segment.az, segment.bz);
    const maxZ = Math.max(segment.az, segment.bz);
    for (let x = Math.floor(minX / 40); x <= Math.floor(maxX / 40); x += 1) {
      for (let z = Math.floor(minZ / 40); z <= Math.floor(maxZ / 40); z += 1) {
        const key = `${x},${z}`;
        const list = this.cells.get(key) ?? [];
        list.push(segment);
        this.cells.set(key, list);
      }
    }
  }

  private distance(x: number, z: number, segment: Segment): number {
    const dx = segment.bx - segment.ax;
    const dz = segment.bz - segment.az;
    const length = dx * dx + dz * dz;
    const t =
      length === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              ((x - segment.ax) * dx + (z - segment.az) * dz) / length,
            ),
          );
    return Math.hypot(x - (segment.ax + dx * t), z - (segment.az + dz * t));
  }
}

class Footprints {
  private readonly cells = new Map<string, XZ[][]>();

  constructor(sites: BuildingSite[]) {
    for (const site of sites) this.add(site.outer);
  }

  hits(x: number, z: number, clearance: number): boolean {
    const cx = Math.floor(x / 24);
    const cz = Math.floor(z / 24);
    for (let ix = cx - 1; ix <= cx + 1; ix += 1) {
      for (let iz = cz - 1; iz <= cz + 1; iz += 1) {
        for (const ring of this.cells.get(`${ix},${iz}`) ?? []) {
          if (pointInRing(x, z, ring) || distanceToRing(x, z, ring) < clearance)
            return true;
        }
      }
    }
    return false;
  }

  private add(ring: XZ[]): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const point of ring) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minZ = Math.min(minZ, point.z);
      maxZ = Math.max(maxZ, point.z);
    }
    for (let x = Math.floor(minX / 24); x <= Math.floor(maxX / 24); x += 1) {
      for (let z = Math.floor(minZ / 24); z <= Math.floor(maxZ / 24); z += 1) {
        const key = `${x},${z}`;
        const list = this.cells.get(key) ?? [];
        list.push(ring);
        this.cells.set(key, list);
      }
    }
  }
}

function compose(stamp: Stamp): Matrix4 {
  return new Matrix4().compose(
    new Vector3(stamp.x, stamp.y, stamp.z),
    new Quaternion().setFromAxisAngle(UP, stamp.yaw),
    new Vector3(stamp.sx, stamp.sy, stamp.sz),
  );
}

export function buildDecor(
  sites: BuildingSite[],
  roads: RoadPolyline[],
  parks: XZ[][],
  hospitals: XZ[],
): DecorHandle {
  const roadIndex = new RoadIndex(roads);
  const footprints = new Footprints(sites);
  const buckets = new Map<Kind, Stamp[]>();
  const add = (kind: Kind, stamp: Stamp) => {
    const list = buckets.get(kind) ?? [];
    list.push(stamp);
    buckets.set(kind, list);
  };
  const lamps: { x: number; z: number }[] = [];
  const placeLamp = (stamp: Stamp) => {
    add("light", stamp);
    add("bulb", stamp);
    add("pool", {
      x: stamp.x,
      y: 0.04,
      z: stamp.z,
      yaw: 0,
      lod: 0,
      sx: 1,
      sy: 1,
      sz: 1,
    });
    lamps.push({ x: stamp.x, z: stamp.z });
  };
  const categories: Record<AreaCategory, number> = {
    commercial: 0,
    residential: 0,
    park: 0,
    institutional: 0,
    industrial: 0,
    unknown: 0,
  };
  const markerMatrices: Matrix4[] = [];
  const markerColors: number[] = [];
  const markerColor: Record<AreaCategory, number> = {
    commercial: 0xd4543c,
    residential: 0xd7c4a4,
    park: 0x6a9a52,
    institutional: 0xefe4cf,
    industrial: 0x8a8680,
    unknown: 0x8d8680,
  };

  for (const site of sites) {
    let cx = 0;
    let cz = 0;
    for (const point of site.outer) {
      cx += point.x;
      cz += point.z;
    }
    cx /= site.outer.length;
    cz /= site.outer.length;
    const inPark = parks.some((ring) => pointInRing(cx, cz, ring));
    const near = roadIndex.nearest(cx, cz);
    const category = classify(site.kind, near, inPark);
    categories[category] += 1;
    const color = markerColor[category];
    markerMatrices.push(
      new Matrix4().compose(
        new Vector3(cx, 0.2, cz),
        new Quaternion(),
        new Vector3(1, 1, 1),
      ),
    );
    markerColors.push(
      ((color >> 16) & 255) / 255,
      ((color >> 8) & 255) / 255,
      (color & 255) / 255,
    );
    const hospital = hospitals.some(
      (point) => Math.hypot(point.x - cx, point.z - cz) < 14,
    );
    dressBuilding(site, category, roadIndex, add, hospital);
    if (
      category !== "institutional" &&
      category !== "park" &&
      site.area > 110 &&
      site.top >= 6 &&
      mix(site.id, 4) % 5 === 0
    ) {
      add("tank", {
        x: cx,
        y: site.top + 0.4,
        z: cz,
        yaw: 0,
        lod: 0,
        sx: 1,
        sy: 1,
        sz: 1,
      });
    }
  }

  dressRoads(roads, roadIndex, footprints, parks, add, placeLamp);
  for (const park of parks)
    dressPark(park, roadIndex, footprints, add, placeLamp);

  const library = props();
  const vegetation = new Group();
  vegetation.name = "vegetation";
  const streetProps = new Group();
  streetProps.name = "props";
  const shared: BufferGeometry[] = [];
  const chunkItems: {
    cx: number;
    cz: number;
    mesh: InstancedMesh;
    lod: 0 | 1;
    kind: Kind;
  }[] = [];
  const windowLitMaterial = new MeshLambertMaterial({
    vertexColors: true,
    emissive: 0xffb15a,
    emissiveIntensity: 0,
    toneMapped: false,
  });
  const bulbMaterial = new MeshLambertMaterial({
    vertexColors: true,
    emissive: 0xffe2a8,
    emissiveIntensity: 0,
    toneMapped: false,
  });
  const signMaterial = new MeshLambertMaterial({
    vertexColors: true,
    emissive: 0xffc56a,
    emissiveIntensity: 0,
    toneMapped: false,
  });
  const poolMaterial = new MeshBasicMaterial({
    color: 0xffc56a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const nightMaterial = (kind: Kind) => {
    if (kind === "windowLit") return windowLitMaterial;
    if (kind === "bulb") return bulbMaterial;
    if (kind === "sign") return signMaterial;
    if (kind === "pool") return poolMaterial;
    return flatMaterial();
  };

  for (const [kind, stamps] of buckets) {
    const byChunk = new Map<string, { lod: 0 | 1; stamps: Stamp[] }>();
    for (const stamp of stamps) {
      const cx = Math.floor(stamp.x / CHUNK);
      const cz = Math.floor(stamp.z / CHUNK);
      const key = `${cx},${cz},${stamp.lod}`;
      const bucket = byChunk.get(key) ?? { lod: stamp.lod, stamps: [] };
      bucket.stamps.push(stamp);
      byChunk.set(key, bucket);
    }
    const geometry = library[kind];
    shared.push(geometry);
    const material = nightMaterial(kind);
    for (const [key, bucket] of byChunk) {
      const [cx, cz] = key.split(",").map(Number);
      const mesh = new InstancedMesh(geometry, material, bucket.stamps.length);
      bucket.stamps.forEach((stamp, index) =>
        mesh.setMatrixAt(index, compose(stamp)),
      );
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.shared = true;
      mesh.count = bucket.stamps.length;
      mesh.visible = false;
      const parent = VEGETATION.has(kind) ? vegetation : streetProps;
      parent.add(mesh);
      chunkItems.push({
        cx: cx ?? 0,
        cz: cz ?? 0,
        mesh,
        lod: bucket.lod,
        kind,
      });
    }
  }

  const markers = new Group();
  markers.name = "markers";
  markers.visible = false;
  if (markerMatrices.length > 0) {
    const markerGeometry = painted(
      new CylinderGeometry(0.7, 0.7, 0.12, 5),
      0xffffff,
    );
    shared.push(markerGeometry);
    const markerMesh = new InstancedMesh(
      markerGeometry,
      flatMaterial(),
      markerMatrices.length,
    );
    markerMatrices.forEach((matrix, index) => {
      markerMesh.setMatrixAt(index, matrix);
      markerMesh.setColorAt(
        index,
        new Color(
          markerColors[index * 3],
          markerColors[index * 3 + 1],
          markerColors[index * 3 + 2],
        ),
      );
    });
    markerMesh.instanceMatrix.needsUpdate = true;
    if (markerMesh.instanceColor) markerMesh.instanceColor.needsUpdate = true;
    markerMesh.userData.shared = true;
    markerMesh.castShadow = false;
    markerMesh.receiveShadow = false;
    markers.add(markerMesh);
  }

  const group = new Group();
  group.name = "decor";
  group.add(vegetation, streetProps, markers);
  const counts = countStamps(buckets);
  const stats: DecorStats = { ...counts, categories, preservedParkTrees: 18 };
  let nightAmount = 0;
  let lodNear = 110;
  let lodFar = 180;
  let visibleChunks = 0;

  return {
    group,
    stats,
    lamps,
    get visibleChunks() {
      return visibleChunks;
    },
    setNight(amount: number) {
      nightAmount = amount;
      windowLitMaterial.emissiveIntensity = amount * 1.6;
      bulbMaterial.emissiveIntensity = amount * 2.4;
      signMaterial.emissiveIntensity = amount * 1.15;
      poolMaterial.opacity = amount * 0.45;
    },
    setDetail(near: number, far: number) {
      lodNear = near;
      lodFar = far;
    },
    update(x, z) {
      let shown = 0;
      for (const item of chunkItems) {
        const distance = Math.hypot(
          (item.cx + 0.5) * CHUNK - x,
          (item.cz + 0.5) * CHUNK - z,
        );
        let visible = item.lod === 0 ? distance < lodNear : distance < lodFar;
        if (item.kind === "pool") visible = visible && nightAmount > 0.08;
        if (item.mesh.visible !== visible) item.mesh.visible = visible;
        if (visible) shown += 1;
      }
      visibleChunks = shown;
    },
    show(layer, visible) {
      if (layer === "vegetation") vegetation.visible = visible;
      if (layer === "props") streetProps.visible = visible;
      if (layer === "markers") markers.visible = visible;
    },
  };
}

function countStamps(
  buckets: Map<Kind, Stamp[]>,
): Omit<DecorStats, "categories" | "preservedParkTrees"> {
  const count = (kind: Kind) => buckets.get(kind)?.length ?? 0;
  return {
    windows: count("window") + count("windowLit"),
    litWindows: count("windowLit"),
    doors: count("door"),
    awnings: count("awning"),
    signs: count("sign"),
    balconies: count("balcony"),
    tanks: count("tank"),
    trees: count("tree"),
    palms: count("palm"),
    bushes: count("bush"),
    flowers: count("flower"),
    grass: count("grass"),
    benches: count("bench"),
    bins: count("bin"),
    lights: count("light"),
    planters: count("planter"),
  };
}

function dressBuilding(
  site: BuildingSite,
  category: AreaCategory,
  roads: RoadIndex,
  add: (kind: Kind, stamp: Stamp) => void,
  hospital: boolean,
): void {
  let best: { start: XZ; end: XZ; length: number; street: boolean } | null =
    null;
  for (let index = 0; index < site.outer.length; index += 1) {
    const start = site.outer[index];
    const end = site.outer[(index + 1) % site.outer.length];
    if (!start || !end) continue;
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    if (length < 2) continue;
    const near = roads.nearest((start.x + end.x) / 2, (start.z + end.z) / 2);
    const street = (near?.distance ?? 99) < 14;
    const better =
      !best ||
      (street && !best.street) ||
      (street === best.street && length > best.length);
    if (better) best = { start, end, length, street };
  }
  if (!best) return;
  const dx = best.end.x - best.start.x;
  const dz = best.end.z - best.start.z;
  const length = Math.hypot(dx, dz);
  if (length < 2) return;
  const nx = dz / length;
  const nz = -dx / length;
  const yaw = Math.atan2(nx, nz);
  const midX = (best.start.x + best.end.x) / 2 + nx * 0.08;
  const midZ = (best.start.z + best.end.z) / 2 + nz * 0.08;
  const commercial = category === "commercial";
  if (commercial) {
    add("shutter", {
      x: midX,
      y: 0,
      z: midZ,
      yaw,
      lod: 0,
      sx: 1,
      sy: 1,
      sz: 1,
    });
    add("awning", {
      x: midX,
      y: 0,
      z: midZ,
      yaw,
      lod: 0,
      sx: Math.min(1.4, length / 2.4),
      sy: 1,
      sz: 1,
    });
    if (site.top > 4.2)
      add("sign", { x: midX, y: 0, z: midZ, yaw, lod: 0, sx: 1, sy: 1, sz: 1 });
  } else if (category !== "park") {
    const wide = category === "institutional" ? 1.25 : 1;
    add("door", {
      x: midX,
      y: 0,
      z: midZ,
      yaw,
      lod: 0,
      sx: wide,
      sy: 1,
      sz: 1,
    });
  }
  if (category === "residential" && site.top > 6.2 && length > 3.5) {
    const frontX = midX + nx * 0.45;
    const frontZ = midZ + nz * 0.45;
    const road = roads.nearest(frontX, frontZ);
    if (!road || road.distance > road.width / 2 + 0.3) {
      add("balcony", {
        x: midX,
        y: 3.15,
        z: midZ,
        yaw,
        lod: 0,
        sx: Math.min(1, length / 4),
        sy: 1,
        sz: 1,
      });
    }
  }
  const floors = Math.min(2, Math.max(1, Math.floor(site.top / 3.2)));
  const slots = Math.min(3, Math.max(1, Math.floor((length - 1.2) / 2.8)));
  const chance = commercial
    ? 68
    : category === "institutional" || hospital
      ? 48
      : 30;
  let windowIndex = 0;
  for (let slot = 0; slot < slots; slot += 1) {
    const t =
      slots === 1 ? 0.28 : 0.18 + (0.64 * slot) / Math.max(1, slots - 1);
    if (Math.abs(t - 0.5) < 0.12) continue;
    const x = best.start.x + dx * t + nx * 0.08;
    const z = best.start.z + dz * t + nz * 0.08;
    for (let floor = commercial ? 1 : 0; floor < floors; floor += 1) {
      const y = 1.55 + floor * 2.55;
      if (y + 0.45 > site.top - 0.15) continue;
      windowIndex += 1;
      const lit = mix(site.id, windowIndex + 17) % 100 < chance;
      add(lit ? "windowLit" : "window", {
        x,
        y,
        z,
        yaw,
        lod: 0,
        sx: 1,
        sy: 1,
        sz: 1,
      });
    }
  }
}

function dressRoads(
  roads: RoadPolyline[],
  roadIndex: RoadIndex,
  footprints: Footprints,
  parks: XZ[][],
  add: (kind: Kind, stamp: Stamp) => void,
  placeLamp: (stamp: Stamp) => void,
): void {
  let lights = 0;
  let trees = 0;
  let planters = 0;
  for (const road of roads) {
    const style = roadStyle(road);
    if (style === "quiet") continue;
    const spacing =
      style === "commercial" ? 24 : style === "residential" ? 28 : 34;
    let travelled =
      mix(
        road.points.length + Math.round(road.width * 10),
        style === "commercial" ? 3 : 7,
      ) % spacing;
    for (let segment = 0; segment < road.points.length - 1; segment += 1) {
      const start = road.points[segment];
      const end = road.points[segment + 1];
      if (!start || !end) continue;
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.5) continue;
      const ux = dx / length;
      const uz = dz / length;
      const px = -uz;
      const pz = ux;
      let cursor = 0;
      while (cursor < length) {
        travelled += Math.min(spacing, length - cursor);
        cursor += spacing;
        if (cursor > length) break;
        const side = travelled % (spacing * 2) < spacing ? 1 : -1;
        const x = start.x + ux * cursor + px * side * (road.width / 2 + 0.95);
        const z = start.z + uz * cursor + pz * side * (road.width / 2 + 0.95);
        if (footprints.hits(x, z, 0.8)) continue;
        const inPark = parks.some((ring) => pointInRing(x, z, ring));
        const yaw = Math.atan2(px * side, pz * side);
        if (lights < 160 && !inPark) {
          placeLamp({
            x,
            y: 0,
            z,
            yaw,
            lod: 1,
            sx: 1,
            sy: style === "primary" ? 1.05 : 0.92,
            sz: 1,
          });
          lights += 1;
        }
        const nearest = roadIndex.nearest(x, z);
        if (
          style === "residential" &&
          trees < 140 &&
          !inPark &&
          segment % 2 === 0 &&
          nearest?.style === "residential"
        ) {
          const kind = mix(Math.round(x + z), 9) % 8 === 0 ? "palm" : "tree";
          add(kind, {
            x,
            y: 0,
            z,
            yaw: 0,
            lod: 1,
            sx: 1,
            sy: 0.9 + (mix(Math.round(x), 2) % 4) * 0.05,
            sz: 1,
          });
          trees += 1;
        }
        if (style === "commercial" && planters < 70 && !inPark) {
          const planterX =
            start.x + ux * cursor - px * side * (road.width / 2 + 0.7);
          const planterZ =
            start.z + uz * cursor - pz * side * (road.width / 2 + 0.7);
          if (!footprints.hits(planterX, planterZ, 0.6)) {
            add("planter", {
              x: planterX,
              y: 0,
              z: planterZ,
              yaw,
              lod: 0,
              sx: 1,
              sy: 1,
              sz: 1,
            });
            planters += 1;
          }
        }
      }
    }
  }
}

function parkClear(
  x: number,
  z: number,
  outer: XZ[],
  roads: RoadIndex,
  footprints: Footprints,
): boolean {
  if (!pointInRing(x, z, outer) || distanceToRing(x, z, outer) < 4)
    return false;
  if (footprints.hits(x, z, 1.1)) return false;
  const road = roads.nearest(x, z);
  return !road || road.distance > road.width / 2 + 1.2;
}

function parkPath(outer: XZ[], roads: RoadIndex, footprints: Footprints): XZ[] {
  let cx = 0;
  let cz = 0;
  for (const point of outer) {
    cx += point.x;
    cz += point.z;
  }
  cx /= outer.length;
  cz /= outer.length;
  let best: XZ[] = [];
  for (const [ux, uz] of [
    [1, 0],
    [0, 1],
  ]) {
    const run: XZ[] = [];
    const keep = () => {
      if (run.length > best.length) best = run.slice();
      run.length = 0;
    };
    for (let step = -90; step <= 90; step += 2.05) {
      const x = cx + (ux ?? 0) * step;
      const z = cz + (uz ?? 0) * step;
      if (parkClear(x, z, outer, roads, footprints)) run.push({ x, z });
      else keep();
    }
    keep();
  }
  if (best.length < 5) return [];
  if (best.length > 16) {
    const start = Math.floor((best.length - 16) / 2);
    return best.slice(start, start + 16);
  }
  return best;
}

function dressPark(
  outer: XZ[],
  roads: RoadIndex,
  footprints: Footprints,
  add: (kind: Kind, stamp: Stamp) => void,
  placeLamp: (stamp: Stamp) => void,
): void {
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
  const path = parkPath(outer, roads, footprints);
  for (const point of path)
    add("path", {
      x: point.x,
      y: 0,
      z: point.z,
      yaw: 0,
      lod: 0,
      sx: 1,
      sy: 1,
      sz: 1,
    });
  const caps = {
    bush: 0,
    grass: 0,
    flower: 0,
    bench: 0,
    bin: 0,
    light: 0,
    palm: 0,
  };
  let n = 0;
  for (let x = minX + 8; x < maxX - 6; x += 14) {
    for (let z = minZ + 8; z < maxZ - 6; z += 14) {
      const jx = x + (mix(n, 5) % 6) - 3;
      const jz = z + (mix(n, 6) % 5) - 2;
      n += 1;
      if (path.some((point) => Math.hypot(point.x - jx, point.z - jz) < 1.8))
        continue;
      if (!pointInRing(jx, jz, outer) || distanceToRing(jx, jz, outer) < 5)
        continue;
      if (footprints.hits(jx, jz, 1.2)) continue;
      const road = roads.nearest(jx, jz);
      if (road && road.distance < road.width / 2 + 1.6) continue;
      const roll = mix(n, 8) % 11;
      if (roll < 3 && caps.bush < 16) {
        add("bush", {
          x: jx,
          y: 0,
          z: jz,
          yaw: 0,
          lod: 1,
          sx: 1,
          sy: 1,
          sz: 1,
        });
        caps.bush += 1;
      } else if (roll < 6 && caps.grass < 18) {
        add("grass", {
          x: jx,
          y: 0,
          z: jz,
          yaw: 0,
          lod: 0,
          sx: 1,
          sy: 1,
          sz: 1,
        });
        caps.grass += 1;
      } else if (roll === 6 && caps.flower < 8) {
        add("flower", {
          x: jx,
          y: 0,
          z: jz,
          yaw: roll,
          lod: 0,
          sx: 1,
          sy: 1,
          sz: 1,
        });
        caps.flower += 1;
      } else if (roll === 7 && caps.bench < 4) {
        add("bench", {
          x: jx,
          y: 0,
          z: jz,
          yaw: roll,
          lod: 0,
          sx: 1,
          sy: 1,
          sz: 1,
        });
        caps.bench += 1;
      } else if (roll === 8 && caps.bin < 3) {
        add("bin", { x: jx, y: 0, z: jz, yaw: 0, lod: 0, sx: 1, sy: 1, sz: 1 });
        caps.bin += 1;
      } else if (roll === 9 && caps.light < 6) {
        placeLamp({
          x: jx,
          y: 0,
          z: jz,
          yaw: 0,
          lod: 0,
          sx: 0.72,
          sy: 0.62,
          sz: 0.72,
        });
        caps.light += 1;
      } else if (roll === 10 && caps.palm < 6) {
        add("palm", {
          x: jx,
          y: 0,
          z: jz,
          yaw: 0,
          lod: 1,
          sx: 1,
          sy: 1.05,
          sz: 1,
        });
        caps.palm += 1;
      }
    }
  }
}
