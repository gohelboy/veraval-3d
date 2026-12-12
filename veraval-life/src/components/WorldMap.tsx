import { useEffect, useRef, useState } from "react";
import { drawCityMap } from "../game/drawMap.ts";
import type { MapFilters } from "../game/settings.ts";
import type {
  MapArea,
  MapPlace,
  RoadPolyline,
} from "../game/WorldGenerator.ts";

type WorldMapProps = {
  roads: RoadPolyline[];
  areas: MapArea[];
  places: MapPlace[];
  filters: MapFilters;
  x: number;
  z: number;
  heading: number;
  onFilters: (filters: MapFilters) => void;
  onClose: () => void;
};

type Point = { x: number; y: number };

type Gesture =
  | {
      mode: "drag";
      originX: number;
      originZ: number;
      pointerX: number;
      pointerY: number;
    }
  | { mode: "pinch"; span: number; distance: number };

const FILTERS: { key: keyof MapFilters; label: string }[] = [
  { key: "roads", label: "Roads" },
  { key: "parks", label: "Parks" },
  { key: "hospitals", label: "Hospitals" },
  { key: "worship", label: "Places of worship" },
  { key: "civic", label: "Civic" },
  { key: "shops", label: "Shops" },
  { key: "schools", label: "Schools" },
];

const MIN_SPAN = 180;
const MAX_SPAN = 1400;

export function WorldMap({
  roads,
  areas,
  places,
  filters,
  x,
  z,
  heading,
  onFilters,
  onClose,
}: WorldMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [center, setCenter] = useState({ x, z });
  const [span, setSpan] = useState(900);
  const centerRef = useRef(center);
  const spanRef = useRef(span);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);

  useEffect(() => {
    centerRef.current = center;
    spanRef.current = span;
  }, [center, span]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const context = canvas.getContext("2d");
      if (!context) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.floor(rect.width * dpr));
      const height = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      drawCityMap(context, width, height, {
        roads,
        areas,
        places,
        filters,
        playerX: x,
        playerZ: z,
        heading,
        centerX: center.x,
        centerZ: center.z,
        span,
      });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [areas, center.x, center.z, filters, heading, places, roads, span, x, z]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setSpan((current) =>
        clampSpan(current * (event.deltaY > 0 ? 1.12 : 0.88)),
      );
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  const beginGesture = () => {
    const points = [...pointers.current.values()];
    if (points.length >= 2) {
      const distance = Math.hypot(
        points[0].x - points[1].x,
        points[0].y - points[1].y,
      );
      gesture.current = {
        mode: "pinch",
        span: spanRef.current,
        distance: Math.max(distance, 1),
      };
      return;
    }
    const point = points[0];
    if (!point) {
      gesture.current = null;
      return;
    }
    gesture.current = {
      mode: "drag",
      originX: centerRef.current.x,
      originZ: centerRef.current.z,
      pointerX: point.x,
      pointerY: point.y,
    };
  };

  return (
    <div className="world-map">
      <div className="world-map-panel">
        <header>
          <div>
            <p className="eyebrow">Veraval, Gujarat</p>
            <h2>Map</h2>
          </div>
          <div className="map-tools">
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setSpan((current) => clampSpan(current * 0.8))}
            >
              +
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setSpan((current) => clampSpan(current * 1.25))}
            >
              −
            </button>
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </header>
        <canvas
          ref={canvasRef}
          className="world-map-canvas"
          onPointerDown={(event) => {
            pointers.current.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            event.currentTarget.setPointerCapture(event.pointerId);
            beginGesture();
          }}
          onPointerMove={(event) => {
            if (!pointers.current.has(event.pointerId)) return;
            pointers.current.set(event.pointerId, {
              x: event.clientX,
              y: event.clientY,
            });
            const active = gesture.current;
            const canvas = canvasRef.current;
            if (!active || !canvas) return;
            if (active.mode === "pinch") {
              const points = [...pointers.current.values()];
              if (points.length < 2) return;
              const distance = Math.max(
                Math.hypot(
                  points[0].x - points[1].x,
                  points[0].y - points[1].y,
                ),
                1,
              );
              setSpan(clampSpan(active.span * (active.distance / distance)));
              return;
            }
            const metresPerPixel = spanRef.current / canvas.clientWidth;
            setCenter({
              x:
                active.originX -
                (event.clientX - active.pointerX) * metresPerPixel,
              z:
                active.originZ -
                (event.clientY - active.pointerY) * metresPerPixel,
            });
          }}
          onPointerUp={(event) => {
            pointers.current.delete(event.pointerId);
            beginGesture();
          }}
          onPointerCancel={(event) => {
            pointers.current.delete(event.pointerId);
            beginGesture();
          }}
        />
        <div className="map-legend">
          <div className="map-legend-row">
            {FILTERS.map((filter) => (
              <label key={filter.key}>
                <input
                  type="checkbox"
                  checked={filters[filter.key]}
                  onChange={(event) =>
                    onFilters({
                      ...filters,
                      [filter.key]: event.target.checked,
                    })
                  }
                />
                {filter.label}
              </label>
            ))}
          </div>
          <p>
            Names come from the mapped extract. This box has no named school.
            Drag, pinch, or use + and −.
          </p>
        </div>
      </div>
    </div>
  );
}

function clampSpan(value: number): number {
  return Math.min(MAX_SPAN, Math.max(MIN_SPAN, value));
}
