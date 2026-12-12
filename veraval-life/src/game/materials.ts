import {
  CanvasTexture,
  DoubleSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";

function surface(color: number, roughness: number): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness,
    metalness: 0,
    side: DoubleSide,
  });
}

export const materials = {
  ground: surface(0xd2c0a0, 0.96),
  park: surface(0x8eae72, 0.92),
  pitch: surface(0x6f8a62, 0.86),
  water: new MeshStandardMaterial({
    color: 0x3c7ea6,
    roughness: 0.28,
    metalness: 0.04,
    transparent: true,
    opacity: 0.92,
    side: DoubleSide,
  }),
  sidewalk: surface(0xd9d0c2, 0.94),
  kerb: surface(0xc6b79a, 0.92),
  marking: surface(0xe7e0d2, 0.7),
  road: {
    primary: surface(0x6a645e, 0.9),
    secondary: surface(0x6a645e, 0.9),
    tertiary: surface(0x6a645e, 0.9),
    residential: surface(0x6a645e, 0.92),
    service: surface(0x625c56, 0.92),
    path: surface(0xc4b396, 0.9),
  },
  railway: surface(0x5c514c, 0.8),
  coastline: surface(0x6ea0c0, 0.4),
  building: {
    residential: surface(0xd8c4aa, 0.86),
    commercial: surface(0xcbb79a, 0.82),
    industrial: surface(0xb3ada3, 0.9),
    religious: surface(0xefe4cf, 0.78),
    civic: surface(0xe5d6c4, 0.84),
    default: surface(0xd4c3ad, 0.86),
  },
  skin: surface(0xe0b394, 0.92),
  shirt: surface(0x2f6f62, 0.9),
  pants: surface(0x2c3338, 0.92),
  shoes: surface(0x1c1c1c, 0.85),
  hair: surface(0x3a2a22, 0.95),
  trunk: surface(0x6b4a32, 0.95),
  canopy: surface(0x3f7a45, 0.88),
};

function canvasTexture(
  draw: (
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
  ) => void,
  width: number,
  height: number,
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) draw(context, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

const facadeColors = {
  plaster: [0xf3e6d0, 0xe7d3b4, 0xdcc6a6],
  shop: [0xead8bc, 0xe0c9a4, 0xd4bc96],
  banded: [0xf6efe4, 0xe8dccb, 0xddd0bc],
  religious: [0xf8f3e8, 0xf3e7cf],
} as const;

type FacadeStyle = keyof typeof facadeColors;

function makeFacades(style: FacadeStyle): MeshStandardMaterial[] {
  return facadeColors[style].map(
    (color) =>
      new MeshStandardMaterial({
        color,
        roughness: 0.92,
        metalness: 0,
        side: DoubleSide,
      }),
  );
}

export const facadeMaterials = [
  ...makeFacades("plaster"),
  ...makeFacades("shop"),
  ...makeFacades("banded"),
  ...makeFacades("religious"),
];

const plainColors = [0xe7d7c0, 0xddcbb2, 0xd4c2a8, 0xf1e6d4, 0xcbb89a];
export const plainMaterials = plainColors.map(
  (color) =>
    new MeshStandardMaterial({
      color,
      roughness: 0.92,
      metalness: 0,
      side: DoubleSide,
    }),
);

const roofColors = [0x9a6248, 0x8a5840, 0x746860, 0xd8c6a2];
export const roofMaterials = roofColors.map(
  (color) =>
    new MeshStandardMaterial({
      color,
      roughness: 0.94,
      metalness: 0,
      side: DoubleSide,
    }),
);

export const roofMaterial = roofMaterials[0]!;

const grassMap = canvasTexture(
  (context, width, height) => {
    context.fillStyle = "#8eae72";
    context.fillRect(0, 0, width, height);
    for (let index = 0; index < 90; index += 1) {
      context.fillStyle =
        index % 2 === 0
          ? "rgba(70, 120, 62, 0.35)"
          : "rgba(210, 214, 150, 0.28)";
      context.fillRect((index * 37) % width, (index * 19) % height, 7, 3);
    }
  },
  128,
  128,
);
materials.park.map = grassMap;

export function facadeMaterial(id: number, kind: string): MeshStandardMaterial {
  const religious = [
    "mosque",
    "temple",
    "church",
    "religious",
    "shrine",
    "chapel",
  ].includes(kind);
  const industrial = ["industrial", "warehouse", "factory"].includes(kind);
  const commercial = [
    "commercial",
    "retail",
    "supermarket",
    "office",
    "kiosk",
    "shop",
  ].includes(kind);
  const style: FacadeStyle = religious
    ? "religious"
    : industrial
      ? "banded"
      : commercial
        ? "shop"
        : (["plaster", "shop", "banded"] as const)[Math.abs(id) % 3]!;
  const palette = facadeColors[style];
  const colorIndex = Math.abs(id) % palette.length;
  const start =
    style === "plaster" ? 0 : style === "shop" ? 3 : style === "banded" ? 6 : 9;
  return facadeMaterials[start + colorIndex] ?? facadeMaterials[0]!;
}

export function plainFacadeMaterial(id: number): MeshStandardMaterial {
  return (
    plainMaterials[Math.abs(id) % plainMaterials.length] ?? plainMaterials[0]!
  );
}

export function roofMaterialFor(
  id: number,
  kind: string,
): MeshStandardMaterial {
  if (
    ["mosque", "temple", "church", "religious", "shrine", "chapel"].includes(
      kind,
    )
  )
    return roofMaterials[3]!;
  return roofMaterials[Math.abs(id) % 3] ?? roofMaterial;
}

export function buildingMaterial(kind: string): MeshStandardMaterial {
  if (
    [
      "house",
      "residential",
      "apartments",
      "detached",
      "semidetached_house",
      "terrace",
      "bungalow",
    ].includes(kind)
  ) {
    return materials.building.residential;
  }
  if (["commercial", "retail", "supermarket", "office", "kiosk"].includes(kind))
    return materials.building.commercial;
  if (["industrial", "warehouse", "factory"].includes(kind))
    return materials.building.industrial;
  if (
    ["temple", "mosque", "church", "religious", "shrine", "chapel"].includes(
      kind,
    )
  )
    return materials.building.religious;
  if (
    [
      "school",
      "college",
      "university",
      "hospital",
      "clinic",
      "kindergarten",
    ].includes(kind)
  )
    return materials.building.civic;
  return materials.building.default;
}

export function roadMaterial(kind: string): MeshStandardMaterial {
  if (
    kind === "motorway" ||
    kind === "trunk" ||
    kind === "primary" ||
    (kind.endsWith("_link") && kind.startsWith("primary"))
  ) {
    return materials.road.primary;
  }
  if (kind === "secondary" || kind === "secondary_link")
    return materials.road.secondary;
  if (
    kind === "tertiary" ||
    kind === "tertiary_link" ||
    kind === "unclassified"
  )
    return materials.road.tertiary;
  if (kind === "service" || kind === "track") return materials.road.service;
  if (
    kind === "footway" ||
    kind === "path" ||
    kind === "steps" ||
    kind === "cycleway" ||
    kind === "corridor"
  ) {
    return materials.road.path;
  }
  return materials.road.residential;
}

export function disposeMaterials(): void {
  const list = [
    materials.ground,
    materials.park,
    materials.pitch,
    materials.water,
    materials.railway,
    materials.coastline,
    materials.sidewalk,
    materials.kerb,
    materials.marking,
    ...Object.values(materials.road),
    ...Object.values(materials.building),
    ...facadeMaterials,
    ...plainMaterials,
    ...roofMaterials,
    roofMaterial,
    materials.skin,
    materials.shirt,
    materials.pants,
    materials.shoes,
    materials.hair,
    materials.trunk,
    materials.canopy,
  ];
  for (const material of list) material.dispose();
}
