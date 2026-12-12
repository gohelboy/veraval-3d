import { useEffect, useRef } from "react";
import { drawCityMap, drawPlayerMarker } from "../game/drawMap.ts";
import type { MapFilters } from "../game/settings.ts";
import type {
  MapArea,
  MapPlace,
  RoadPolyline,
} from "../game/WorldGenerator.ts";

type MinimapProps = {
  roads: RoadPolyline[];
  areas: MapArea[];
  places: MapPlace[];
  filters: MapFilters;
  x: number;
  z: number;
  heading: number;
  onOpen: () => void;
};

const SIZE = 168;

const MAP_FRAME = { centerX: 0, centerZ: 0, span: 1100 };

export function Minimap({
  roads,
  areas,
  places,
  filters,
  x,
  z,
  heading,
  onOpen,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const base = document.createElement("canvas");
    base.width = SIZE;
    base.height = SIZE;
    const context = base.getContext("2d");
    if (!context) return;
    drawCityMap(context, SIZE, SIZE, {
      roads,
      areas,
      places,
      filters,
      playerX: 0,
      playerZ: 0,
      heading: 0,
      includePlayer: false,
      ...MAP_FRAME,
    });
    baseRef.current = base;
  }, [areas, filters, places, roads]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const base = baseRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !base) return;
    context.drawImage(base, 0, 0);
    drawPlayerMarker(context, SIZE, SIZE, {
      playerX: x,
      playerZ: z,
      heading,
      ...MAP_FRAME,
    });
  }, [areas, filters, heading, places, roads, x, z]);

  return (
    <canvas
      ref={canvasRef}
      className="minimap"
      width={SIZE}
      height={SIZE}
      role="button"
      tabIndex={0}
      aria-label="Open the Veraval map"
      title="Map"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onOpen();
      }}
    />
  );
}
