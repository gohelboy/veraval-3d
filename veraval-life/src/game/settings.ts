export type TimePreset =
  "dawn" | "day" | "evening" | "dusk" | "night" | "custom";

export type MapFilters = {
  roads: boolean;
  parks: boolean;
  hospitals: boolean;
  worship: boolean;
  civic: boolean;
  shops: boolean;
  schools: boolean;
};

export type GraphicsQuality = "low" | "medium" | "high";
export type ControlMode = "auto" | "keyboard" | "touch";

export type WorldSettings = {
  minutes: number;
  automatic: boolean;
  preset: TimePreset;
  map: MapFilters;
  quality: GraphicsQuality | null;
  controlMode: ControlMode;
  lookSensitivity: number;
  touchSensitivity: number;
  invertLook: boolean;
  volume: number;
  showHud: boolean;
};

export type GraphicsProfile = {
  pixelRatio: number;
  shadow: number;
  extent: number;
  antialias: boolean;
  lights: number;
  lodNear: number;
  lodFar: number;
};

export const PRESET_MINUTES: Record<Exclude<TimePreset, "custom">, number> = {
  dawn: 6 * 60,
  day: 12 * 60,
  evening: 17 * 60,
  dusk: 19 * 60,
  night: 22 * 60,
};

const KEY = "veraval-life-settings";

export const DEFAULT_FILTERS: MapFilters = {
  roads: true,
  parks: true,
  hospitals: true,
  worship: true,
  civic: true,
  shops: true,
  schools: true,
};

function clamp(
  value: number,
  min: number,
  max: number,
  fallback: number,
): number {
  return Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function defaultSettings(): WorldSettings {
  return {
    minutes: PRESET_MINUTES.day,
    automatic: false,
    preset: "day",
    map: { ...DEFAULT_FILTERS },
    quality: null,
    controlMode: "auto",
    lookSensitivity: 1,
    touchSensitivity: 1,
    invertLook: false,
    volume: 1,
    showHud: true,
  };
}

export function resolvedQuality(
  quality: GraphicsQuality | null,
): GraphicsQuality {
  if (quality === "low" || quality === "medium" || quality === "high")
    return quality;
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
  )
    return "low";
  return "high";
}

export function graphicsProfile(quality: GraphicsQuality): GraphicsProfile {
  const ratio =
    typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  if (quality === "low")
    return {
      pixelRatio: Math.min(ratio, 1),
      shadow: 512,
      extent: 46,
      antialias: false,
      lights: 1,
      lodNear: 68,
      lodFar: 108,
    };
  if (quality === "medium")
    return {
      pixelRatio: Math.min(ratio, 1.25),
      shadow: 1024,
      extent: 64,
      antialias: true,
      lights: 2,
      lodNear: 90,
      lodFar: 145,
    };
  return {
    pixelRatio: Math.min(ratio, 1.5),
    shadow: 2048,
    extent: 80,
    antialias: true,
    lights: 4,
    lodNear: 110,
    lodFar: 180,
  };
}

export function showTouchControls(mode: ControlMode): boolean {
  if (mode === "touch") return true;
  if (mode === "keyboard") return false;
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(pointer: coarse)").matches
  );
}

export function loadSettings(): WorldSettings {
  const fallback = defaultSettings();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<WorldSettings>;
    const minutes = Number(parsed.minutes);
    const preset = parsed.preset;
    const known =
      preset === "dawn" ||
      preset === "day" ||
      preset === "evening" ||
      preset === "dusk" ||
      preset === "night" ||
      preset === "custom";
    const quality = parsed.quality;
    const controlMode = parsed.controlMode;
    return {
      minutes: Number.isFinite(minutes)
        ? Math.min(24 * 60 - 1, Math.max(0, minutes))
        : fallback.minutes,
      automatic: parsed.automatic === true,
      preset: known ? preset : "custom",
      map: { ...DEFAULT_FILTERS, ...(parsed.map ?? {}) },
      quality:
        quality === "low" || quality === "medium" || quality === "high"
          ? quality
          : null,
      controlMode:
        controlMode === "keyboard" ||
        controlMode === "touch" ||
        controlMode === "auto"
          ? controlMode
          : "auto",
      lookSensitivity: clamp(Number(parsed.lookSensitivity), 0.4, 2.2, 1),
      touchSensitivity: clamp(Number(parsed.touchSensitivity), 0.4, 2.2, 1),
      invertLook: parsed.invertLook === true,
      volume: clamp(Number(parsed.volume), 0, 1, 1),
      showHud: parsed.showHud !== false,
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: WorldSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}

export function formatClock(minutes: number): string {
  const wrapped = ((Math.floor(minutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const hour = Math.floor(wrapped / 60);
  const minute = wrapped % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
