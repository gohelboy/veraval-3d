import type { XZ } from "./types.ts";

export const CENTER_LATITUDE = 20.9077;
export const CENTER_LONGITUDE = 70.3679;

const METRES_PER_DEGREE_LATITUDE = 110574;
const METRES_PER_DEGREE_LONGITUDE =
  111320 * Math.cos((CENTER_LATITUDE * Math.PI) / 180);

export function toLocal(longitude: number, latitude: number): XZ {
  return {
    x: (longitude - CENTER_LONGITUDE) * METRES_PER_DEGREE_LONGITUDE,
    z: -(latitude - CENTER_LATITUDE) * METRES_PER_DEGREE_LATITUDE,
  };
}

export function toGeographic(
  x: number,
  z: number,
): { latitude: number; longitude: number } {
  return {
    longitude: CENTER_LONGITUDE + x / METRES_PER_DEGREE_LONGITUDE,
    latitude: CENTER_LATITUDE - z / METRES_PER_DEGREE_LATITUDE,
  };
}
