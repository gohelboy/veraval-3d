import type { MapFilters } from "./settings.ts";
import type {
  MapArea,
  MapCategory,
  MapPlace,
  RoadPolyline,
} from "./WorldGenerator.ts";

export type MapFrame = {
  playerX: number;
  playerZ: number;
  heading: number;
  centerX: number;
  centerZ: number;
  span: number;
};

export type MapDraw = MapFrame & {
  roads: RoadPolyline[];
  areas: MapArea[];
  places: MapPlace[];
  filters: MapFilters;
  includePlayer?: boolean;
};

const PLACE_COLOR: Record<MapCategory, string> = {
  hospital: "#e06a5c",
  worship: "#e6c15a",
  civic: "#8eb4e0",
  shop: "#e0a06a",
  school: "#7ec8a3",
};

function rank(kind: string): number {
  if (kind === "primary" || kind === "secondary") return 4;
  if (kind.startsWith("tertiary")) return 3;
  if (kind === "residential" || kind === "living_street") return 2;
  return 1;
}

function placeAllowed(category: MapCategory, filters: MapFilters): boolean {
  if (category === "hospital") return filters.hospitals;
  if (category === "worship") return filters.worship;
  if (category === "civic") return filters.civic;
  if (category === "shop") return filters.shops;
  return filters.schools;
}

function project(
  frame: MapFrame,
  width: number,
  height: number,
  x: number,
  z: number,
): { x: number; y: number } {
  const spanY = (frame.span * height) / width;
  return {
    x: ((x - (frame.centerX - frame.span / 2)) / frame.span) * width,
    y: ((z - (frame.centerZ - spanY / 2)) / spanY) * height,
  };
}

export function drawPlayerMarker(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: MapFrame,
): void {
  const player = project(frame, width, height, frame.playerX, frame.playerZ);
  context.save();
  context.translate(player.x, player.y);
  context.rotate(frame.heading);
  context.fillStyle = "#f4efe6";
  context.beginPath();
  context.moveTo(0, -7);
  context.lineTo(4.5, 5);
  context.lineTo(0, 2.5);
  context.lineTo(-4.5, 5);
  context.closePath();
  context.fill();
  context.restore();
}

export function drawCityMap(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  draw: MapDraw,
): void {
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#243028";
  context.fillRect(0, 0, width, height);
  const projectPoint = (x: number, z: number) =>
    project(draw, width, height, x, z);
  const boxes: { x: number; y: number; w: number; h: number }[] = [];
  const label = (
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
  ) => {
    context.font = `${size}px Segoe UI, sans-serif`;
    const measured = context.measureText(text);
    const box = {
      x: x - measured.width / 2 - 2,
      y: y - size,
      w: measured.width + 4,
      h: size + 3,
    };
    if (
      box.x < 2 ||
      box.y < 2 ||
      box.x + box.w > width - 2 ||
      box.y + box.h > height - 2
    )
      return;
    if (
      boxes.some(
        (other) =>
          box.x < other.x + other.w &&
          box.x + box.w > other.x &&
          box.y < other.y + other.h &&
          box.y + box.h > other.y,
      )
    )
      return;
    boxes.push(box);
    context.fillStyle = "rgba(20, 24, 22, 0.72)";
    context.fillRect(box.x, box.y, box.w, box.h);
    context.fillStyle = color;
    context.fillText(text, x - measured.width / 2, y);
  };

  if (draw.filters.parks) {
    context.fillStyle = "rgba(109, 154, 98, 0.72)";
    for (const area of draw.areas) {
      if (area.kind !== "park" || area.points.length < 3) continue;
      context.beginPath();
      area.points.forEach((point, index) => {
        const projected = projectPoint(point.x, point.z);
        if (index === 0) context.moveTo(projected.x, projected.y);
        else context.lineTo(projected.x, projected.y);
      });
      context.closePath();
      context.fill();
      if (!area.name) continue;
      const centroid = area.points.reduce(
        (sum, point) => ({ x: sum.x + point.x, z: sum.z + point.z }),
        { x: 0, z: 0 },
      );
      const projected = projectPoint(
        centroid.x / area.points.length,
        centroid.z / area.points.length,
      );
      label(
        area.name,
        projected.x,
        projected.y,
        draw.span > 800 ? 10 : 13,
        "#f4efe6",
      );
    }
  }

  if (draw.filters.roads) {
    const named: {
      name: string;
      x: number;
      z: number;
      rank: number;
      length: number;
    }[] = [];
    for (const road of draw.roads) {
      if (road.points.length < 2) continue;
      context.strokeStyle =
        road.kind === "primary" || road.kind === "secondary"
          ? "#f3e7d6"
          : "#d9cbb8";
      context.lineWidth =
        road.kind === "primary" || road.kind === "secondary"
          ? 2.4
          : road.kind.startsWith("tertiary")
            ? 1.7
            : 1.1;
      context.beginPath();
      road.points.forEach((point, index) => {
        const projected = projectPoint(point.x, point.z);
        if (index === 0) context.moveTo(projected.x, projected.y);
        else context.lineTo(projected.x, projected.y);
      });
      context.stroke();
      if (!road.name) continue;
      let longest = 0;
      let mid = road.points[0];
      for (let index = 0; index < road.points.length - 1; index += 1) {
        const start = road.points[index];
        const end = road.points[index + 1];
        if (!start || !end || !mid) continue;
        const length = Math.hypot(end.x - start.x, end.z - start.z);
        if (length > longest) {
          longest = length;
          mid = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };
        }
      }
      if (mid)
        named.push({
          name: road.name,
          x: mid.x,
          z: mid.z,
          rank: rank(road.kind),
          length: longest,
        });
    }
    const minimum = draw.span > 900 ? 3 : draw.span > 520 ? 2 : 1;
    named
      .filter((road) => road.rank >= minimum)
      .sort((a, b) => b.rank - a.rank || b.length - a.length)
      .forEach((road) => {
        const projected = projectPoint(road.x, road.z);
        label(
          road.name,
          projected.x,
          projected.y - 6,
          draw.span > 800 ? 9 : 12,
          "#f6f1ea",
        );
      });
  }

  for (const place of draw.places) {
    if (!placeAllowed(place.category, draw.filters)) continue;
    const projected = projectPoint(place.x, place.z);
    if (
      projected.x < 0 ||
      projected.y < 0 ||
      projected.x > width ||
      projected.y > height
    )
      continue;
    context.fillStyle = PLACE_COLOR[place.category];
    context.beginPath();
    context.arc(
      projected.x,
      projected.y,
      draw.span > 800 ? 2.4 : 3.4,
      0,
      Math.PI * 2,
    );
    context.fill();
    if (draw.span < 760)
      label(
        place.name,
        projected.x,
        projected.y - 8,
        11,
        PLACE_COLOR[place.category],
      );
  }

  if (draw.includePlayer !== false)
    drawPlayerMarker(context, width, height, draw);

  context.fillStyle = "#f6f1ea";
  context.font = "12px Segoe UI, sans-serif";
  context.fillText("N", width / 2 - 4, 14);
  const metres = draw.span > 800 ? 200 : draw.span > 400 ? 100 : 50;
  const bar = (metres / draw.span) * width;
  context.strokeStyle = "#f6f1ea";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(12, height - 14);
  context.lineTo(12 + bar, height - 14);
  context.stroke();
  context.font = "10px Segoe UI, sans-serif";
  context.fillText(`${metres} m`, 12, height - 18);
}
