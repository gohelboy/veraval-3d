export type HeightSource = "mapped" | "levels" | "estimated" | "dataset";
export type WidthSource = "mapped" | "assumed";
export type LonLat = [number, number];

export type BuildingFeature = {
  id: number;
  name: string | null;
  kind: string;
  base: number;
  top: number;
  heightSource: HeightSource;
  source?: string;
  outer: LonLat[];
  holes: LonLat[][];
};

export type RoadFeature = {
  id: number;
  name: string | null;
  kind: string;
  width: number;
  widthSource: WidthSource;
  coordinates: LonLat[];
};

export type AreaFeature = {
  id: number;
  name: string | null;
  kind: "park" | "water" | "pitch";
  classification?: string;
  outer: LonLat[];
  holes: LonLat[][];
};

export type LineFeature = {
  id: number;
  kind: "railway" | "waterway" | "coastline";
  name: string | null;
  coordinates: LonLat[];
};

export type PoiFeature = {
  id: number;
  name: string | null;
  kind: string;
  longitude: number;
  latitude: number;
};

export type WorldData = {
  meta: {
    attribution: string;
    copyright: string;
    retrieved: string;
    counts: {
      buildings: number;
      roads: number;
      heightSources: Record<HeightSource, number>;
    };
    notes: string[];
  };
  buildings: BuildingFeature[];
  roads: RoadFeature[];
  areas: AreaFeature[];
  lines: LineFeature[];
  pois: PoiFeature[];
};

export type XZ = { x: number; z: number };
