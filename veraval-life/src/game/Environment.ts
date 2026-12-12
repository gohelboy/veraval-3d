import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PointLight,
  Scene,
  WebGLRenderer,
} from "three";
import type { DecorHandle } from "./decorate/DecorWorld.ts";
import {
  formatClock,
  PRESET_MINUTES,
  type TimePreset,
  type WorldSettings,
} from "./settings.ts";

type Sample = {
  background: Color;
  fog: Color;
  fogNear: number;
  fogFar: number;
  sun: Color;
  sunIntensity: number;
  elevation: number;
  azimuth: number;
  ambient: number;
  hemiSky: Color;
  hemiGround: Color;
  hemi: number;
  exposure: number;
  night: number;
};

const KEYS: { minutes: number; sample: Sample }[] = [
  { minutes: 0, sample: nightSample(0.15) },
  { minutes: 5 * 60, sample: nightSample(0.2) },
  {
    minutes: 6 * 60,
    sample: look(
      0x8ea4c4,
      0xb7c6d6,
      80,
      720,
      0xf0c2a0,
      0.7,
      0.42,
      0.4,
      0.28,
      0xc9d7ea,
      0xc9b39a,
      0.46,
      0.98,
      0.35,
    ),
  },
  {
    minutes: 8 * 60,
    sample: look(
      0x8ec6ef,
      0xcfe4f4,
      140,
      940,
      0xfff0cc,
      1.35,
      0.95,
      0.9,
      0.36,
      0xcfe6f8,
      0xe7d3b4,
      0.68,
      1.05,
      0,
    ),
  },
  {
    minutes: 12 * 60,
    sample: look(
      0x8ec6ef,
      0xcfe4f4,
      150,
      980,
      0xfff0cc,
      1.45,
      1.05,
      1.15,
      0.38,
      0xcfe6f8,
      0xe7d3b4,
      0.72,
      1.05,
      0,
    ),
  },
  {
    minutes: 16 * 60,
    sample: look(
      0x8ec6ef,
      0xcfe4f4,
      140,
      940,
      0xfff0cc,
      1.35,
      0.9,
      1.6,
      0.36,
      0xcfe6f8,
      0xe7d3b4,
      0.68,
      1.04,
      0,
    ),
  },
  {
    minutes: 17 * 60,
    sample: look(
      0xe7b07a,
      0xf0c8a4,
      110,
      860,
      0xffb15a,
      1.15,
      0.52,
      1.9,
      0.34,
      0xf0c4a0,
      0xd7b48a,
      0.58,
      1.02,
      0.15,
    ),
  },
  {
    minutes: 19 * 60,
    sample: look(
      0x6d7398,
      0x8d86a8,
      70,
      640,
      0xf0a07a,
      0.55,
      0.38,
      2.2,
      0.26,
      0x9aa4c4,
      0xb5927a,
      0.4,
      0.96,
      0.72,
    ),
  },
  { minutes: 21 * 60, sample: nightSample(2.6) },
  { minutes: 24 * 60, sample: nightSample(0.15) },
];

function look(
  background: number,
  fog: number,
  fogNear: number,
  fogFar: number,
  sun: number,
  sunIntensity: number,
  elevation: number,
  azimuth: number,
  ambient: number,
  hemiSky: number,
  hemiGround: number,
  hemi: number,
  exposure: number,
  night: number,
): Sample {
  return {
    background: new Color(background),
    fog: new Color(fog),
    fogNear,
    fogFar,
    sun: new Color(sun),
    sunIntensity,
    elevation,
    azimuth,
    ambient,
    hemiSky: new Color(hemiSky),
    hemiGround: new Color(hemiGround),
    hemi,
    exposure,
    night,
  };
}

function nightSample(azimuth: number): Sample {
  return look(
    0x2a3d62,
    0x31425c,
    90,
    760,
    0xb7c8ee,
    0.62,
    0.78,
    azimuth,
    0.46,
    0x8ea2c8,
    0x4a4036,
    0.58,
    1.08,
    1,
  );
}

function lerpSample(a: Sample, b: Sample, t: number): Sample {
  return {
    background: a.background.clone().lerp(b.background, t),
    fog: a.fog.clone().lerp(b.fog, t),
    fogNear: a.fogNear + (b.fogNear - a.fogNear) * t,
    fogFar: a.fogFar + (b.fogFar - a.fogFar) * t,
    sun: a.sun.clone().lerp(b.sun, t),
    sunIntensity: a.sunIntensity + (b.sunIntensity - a.sunIntensity) * t,
    elevation: a.elevation + (b.elevation - a.elevation) * t,
    azimuth: a.azimuth + (b.azimuth - a.azimuth) * t,
    ambient: a.ambient + (b.ambient - a.ambient) * t,
    hemiSky: a.hemiSky.clone().lerp(b.hemiSky, t),
    hemiGround: a.hemiGround.clone().lerp(b.hemiGround, t),
    hemi: a.hemi + (b.hemi - a.hemi) * t,
    exposure: a.exposure + (b.exposure - a.exposure) * t,
    night: a.night + (b.night - a.night) * t,
  };
}

export function sampleTime(minutes: number): Sample {
  const time = ((minutes % (24 * 60)) + 24 * 60) % (24 * 60);
  let previous = KEYS[0];
  let next = KEYS[KEYS.length - 1];
  for (let index = 0; index < KEYS.length - 1; index += 1) {
    const start = KEYS[index];
    const end = KEYS[index + 1];
    if (!start || !end) continue;
    if (time >= start.minutes && time <= end.minutes) {
      previous = start;
      next = end;
      break;
    }
  }
  if (!previous || !next) return nightSample(0.2);
  const span = next.minutes - previous.minutes;
  const t = span === 0 ? 0 : (time - previous.minutes) / span;
  return lerpSample(previous.sample, next.sample, t);
}

function damp(current: number, target: number, delta: number): number {
  return current + (target - current) * (1 - Math.exp(-delta / 0.28));
}

function dampColor(current: Color, target: Color, delta: number): void {
  const t = 1 - Math.exp(-delta / 0.28);
  current.lerp(target, t);
}

export class Environment {
  minutes: number;
  automatic: boolean;
  preset: TimePreset;
  night = 0;
  activeLights = 0;
  sunAzimuth = 0;
  sunElevation = 0;
  private shown: Sample;
  private readonly scene: Scene;
  private readonly renderer: WebGLRenderer;
  private readonly sun: DirectionalLight;
  private readonly ambient: AmbientLight;
  private readonly hemi: HemisphereLight;
  private readonly fog: Fog;
  private readonly lamps: PointLight[];
  private readonly decor: DecorHandle;
  private lightBudget = 4;

  constructor(
    settings: WorldSettings,
    scene: Scene,
    renderer: WebGLRenderer,
    sun: DirectionalLight,
    ambient: AmbientLight,
    hemi: HemisphereLight,
    fog: Fog,
    lamps: PointLight[],
    decor: DecorHandle,
  ) {
    this.minutes = settings.minutes;
    this.automatic = settings.automatic;
    this.preset = settings.preset;
    this.shown = sampleTime(settings.minutes);
    this.scene = scene;
    this.renderer = renderer;
    this.sun = sun;
    this.ambient = ambient;
    this.hemi = hemi;
    this.fog = fog;
    this.lamps = lamps;
    this.decor = decor;
    this.applyShown({ x: 0, z: 0 });
  }

  snap(feet: { x: number; z: number }): void {
    this.shown = sampleTime(this.minutes);
    this.applyShown(feet);
  }

  get clock(): string {
    return formatClock(this.minutes);
  }

  setMinutes(minutes: number, preset: TimePreset): void {
    this.minutes = Math.min(24 * 60 - 1, Math.max(0, minutes));
    this.preset = preset;
    this.automatic = false;
  }

  setAutomatic(automatic: boolean): void {
    this.automatic = automatic;
    if (automatic) this.preset = "custom";
  }

  setLightBudget(count: number): void {
    this.lightBudget = Math.max(0, Math.min(this.lamps.length, count));
  }

  step(delta: number, feet: { x: number; z: number }): boolean {
    const before = this.clock;
    if (this.automatic) this.minutes = (this.minutes + delta * 2) % (24 * 60);
    const target = sampleTime(this.minutes);
    this.shown.fogNear = damp(this.shown.fogNear, target.fogNear, delta);
    this.shown.fogFar = damp(this.shown.fogFar, target.fogFar, delta);
    this.shown.sunIntensity = damp(
      this.shown.sunIntensity,
      target.sunIntensity,
      delta,
    );
    this.shown.elevation = damp(this.shown.elevation, target.elevation, delta);
    this.shown.azimuth = damp(this.shown.azimuth, target.azimuth, delta);
    this.shown.ambient = damp(this.shown.ambient, target.ambient, delta);
    this.shown.hemi = damp(this.shown.hemi, target.hemi, delta);
    this.shown.exposure = damp(this.shown.exposure, target.exposure, delta);
    this.shown.night = damp(this.shown.night, target.night, delta);
    dampColor(this.shown.background, target.background, delta);
    dampColor(this.shown.fog, target.fog, delta);
    dampColor(this.shown.sun, target.sun, delta);
    dampColor(this.shown.hemiSky, target.hemiSky, delta);
    dampColor(this.shown.hemiGround, target.hemiGround, delta);
    this.applyShown(feet);
    this.night = this.shown.night;
    return this.clock !== before;
  }

  private applyShown(feet: { x: number; z: number }): void {
    const sample = this.shown;
    this.scene.background = sample.background;
    this.fog.color.copy(sample.fog);
    this.fog.near = sample.fogNear;
    this.fog.far = sample.fogFar;
    this.sun.color.copy(sample.sun);
    this.sun.intensity = sample.sunIntensity;
    this.ambient.intensity = sample.ambient;
    this.hemi.color.copy(sample.hemiSky);
    this.hemi.groundColor.copy(sample.hemiGround);
    this.hemi.intensity = sample.hemi;
    this.renderer.toneMappingExposure = sample.exposure;
    this.sunElevation = sample.elevation;
    this.sunAzimuth = sample.azimuth;
    const reach = 78;
    const horizontal = Math.cos(sample.elevation) * reach;
    this.sun.position.set(
      feet.x + Math.cos(sample.azimuth) * horizontal,
      14 + Math.sin(sample.elevation) * 68,
      feet.z + Math.sin(sample.azimuth) * horizontal,
    );
    this.sun.target.position.set(feet.x, 0, feet.z);
    this.sun.target.updateMatrixWorld();
    this.placeLamps(feet, sample.night);
    this.decor.setNight(sample.night);
  }

  private placeLamps(feet: { x: number; z: number }, night: number): void {
    const ranked = this.decor.lamps
      .map((lamp) => ({
        ...lamp,
        distance: Math.hypot(lamp.x - feet.x, lamp.z - feet.z),
      }))
      .filter((lamp) => lamp.distance < 42)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, this.lightBudget);
    this.activeLights = night > 0.2 ? ranked.length : 0;
    this.lamps.forEach((light, index) => {
      const lamp = ranked[index];
      if (!lamp || night <= 0.2) {
        light.intensity = 0;
        return;
      }
      light.position.set(lamp.x, 4.4, lamp.z);
      light.intensity = night * 1.8;
    });
  }
}

export function presetMinutes(preset: Exclude<TimePreset, "custom">): number {
  return PRESET_MINUTES[preset];
}
