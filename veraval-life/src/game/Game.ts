import {
  ACESFilmicToneMapping,
  AmbientLight,
  BufferGeometry,
  DirectionalLight,
  Fog,
  HemisphereLight,
  LineSegments,
  Mesh,
  PCFShadowMap,
  PointLight,
  Scene,
  Sprite,
  SpriteMaterial,
  WebGLRenderer,
} from "three";
import { materials } from "./materials.ts";
import { toGeographic } from "../geography/coordinates.ts";
import { distanceToRing, pointInRing } from "../geography/geometry.ts";
import type { WorldData, XZ } from "../geography/types.ts";
import { Environment } from "./Environment.ts";
import { InputManager } from "./InputManager.ts";
import { Player } from "./Player.ts";
import { PlayerController } from "./PlayerController.ts";
import type { PlayerProfile } from "./profile.ts";
import { initRapier, PhysicsWorld } from "./PhysicsWorld.ts";
import type { PlaySession } from "./session.ts";
import {
  graphicsProfile,
  resolvedQuality,
  type TimePreset,
  type WorldSettings,
} from "./settings.ts";
import { getSoundManager, type SoundManager } from "./SoundManager.ts";
import { ThirdPersonCamera } from "./ThirdPersonCamera.ts";
import type { DecorHandle, DecorStats } from "./decorate/DecorWorld.ts";
import {
  buildWorld,
  nearestNamedRoad,
  type MapArea,
  type MapPlace,
  type RoadPolyline,
  type WorldReport,
} from "./WorldGenerator.ts";

function distanceToPolyline(x: number, z: number, points: XZ[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    if (!start || !end) continue;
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
    best = Math.min(
      best,
      Math.hypot(x - (start.x + dx * t), z - (start.z + dz * t)),
    );
  }
  return best;
}

function waterPresence(
  areas: MapArea[],
  roads: RoadPolyline[],
  x: number,
  z: number,
): number {
  let amount = 0;
  for (const area of areas) {
    if (area.kind !== "water" || area.points.length < 3) continue;
    if (pointInRing(x, z, area.points)) return 1;
    const near = 1 - Math.min(1, distanceToRing(x, z, area.points) / 85);
    amount = Math.max(amount, near);
  }
  for (const road of roads) {
    if (road.kind !== "coastline" && road.kind !== "waterway") continue;
    const near = 1 - Math.min(1, distanceToPolyline(x, z, road.points) / 70);
    amount = Math.max(amount, near);
  }
  return amount;
}

export type GameHud = {
  status: "loading" | "ready" | "error";
  error: string | null;
  latitude: number;
  longitude: number;
  movement: string;
  areaName: string | null;
  roadName: string | null;
  x: number;
  z: number;
  heading: number;
  buildings: number;
  roads: number;
  paused: boolean;
  report: WorldReport;
  debug: boolean;
  perf: { fps: number; frameMs: number; drawCalls: number; triangles: number };
  decor: DecorStats | null;
  playerName: string;
  characterType: PlayerProfile["characterType"];
  minutes: number;
  preset: TimePreset;
  automatic: boolean;
  litWindows: number;
  streetlights: number;
  labelledRoads: number;
  poiCount: number;
  dynamicLights: number;
  sunLabel: string;
  pixelRatio: number;
  bufferWidth: number;
  bufferHeight: number;
  inputMode: string;
  pointers: number;
  chunks: number;
  qualityLabel: string;
};

const STEP = 1 / 60;

export function initialHud(
  profile: PlayerProfile,
  settings: WorldSettings,
): GameHud {
  return {
    status: "loading",
    error: null,
    latitude: 20.9077,
    longitude: 70.3679,
    movement: "idle",
    areaName: null,
    roadName: null,
    x: 0,
    z: 0,
    heading: 0,
    buildings: 0,
    roads: 0,
    paused: false,
    debug: false,
    perf: { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0 },
    decor: null,
    playerName: profile.playerName,
    characterType: profile.characterType,
    minutes: settings.minutes,
    preset: settings.preset,
    automatic: settings.automatic,
    litWindows: 0,
    streetlights: 0,
    labelledRoads: 0,
    poiCount: 0,
    dynamicLights: 0,
    sunLabel: "",
    pixelRatio: 1,
    bufferWidth: 0,
    bufferHeight: 0,
    inputMode: "keyboard",
    pointers: 0,
    chunks: 0,
    qualityLabel: resolvedQuality(settings.quality),
    report: {
      sourceBuildings: 0,
      uniqueBuildings: 0,
      validBuildings: 0,
      renderedBuildings: 0,
      invalidBuildings: 0,
      duplicatesRemoved: 0,
      sourceRoads: 0,
      renderedRoads: 0,
      areaNote: "",
    },
  };
}

export class Game {
  private renderer: WebGLRenderer | null = null;
  private scene: Scene | null = null;
  private physics: PhysicsWorld | null = null;
  private input: InputManager | null = null;
  private player: Player | null = null;
  private controller: PlayerController | null = null;
  private camera: ThirdPersonCamera | null = null;
  private environment: Environment | null = null;
  private roads: RoadPolyline[] = [];
  private areas: MapArea[] = [];
  private places: MapPlace[] = [];
  private decor: DecorHandle | null = null;
  private profile: PlayerProfile;
  private settings: WorldSettings;
  private roadHold: { name: string; distance: number } | null = null;
  private locationTimer = 0;
  private perfAccum = 0;
  private frameSamples: number[] = [];
  private spawn = { x: 0, z: 0, roadName: null as string | null };
  private frame = 0;
  private accumulator = 0;
  private last = 0;
  private paused = false;
  private disposed = false;
  private readonly hud: GameHud;
  private readonly canvas: HTMLCanvasElement;
  private readonly onHud: (hud: GameHud) => void;
  private viewWidth = 0;
  private viewHeight = 0;
  private sun: DirectionalLight | null = null;
  private readonly resume: PlaySession | null;
  private readonly onSession: (session: PlaySession) => void;
  private onPauseKey: () => void = () => {};
  private sessionTimer = 0;
  private sound: SoundManager | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    onHud: (hud: GameHud) => void,
    profile: PlayerProfile,
    settings: WorldSettings,
    resume: PlaySession | null,
    onSession: (session: PlaySession) => void,
  ) {
    this.canvas = canvas;
    this.onHud = onHud;
    this.profile = profile;
    this.settings = settings;
    this.resume = resume;
    this.onSession = onSession;
    this.hud = initialHud(profile, settings);
  }

  get controls(): InputManager | null {
    return this.input;
  }

  setPauseHandler(handler: () => void): void {
    this.onPauseKey = handler;
  }

  setPauseKeyEnabled(enabled: boolean): void {
    this.input?.setPauseKeyEnabled(enabled);
  }

  captureSession(): PlaySession | null {
    const feet = this.controller?.position;
    if (!feet || !this.input || this.hud.status !== "ready") return null;
    return { version: 1, x: feet.x, z: feet.z, yaw: this.input.yaw };
  }

  get roadLines(): RoadPolyline[] {
    return this.roads;
  }

  get areaLines(): MapArea[] {
    return this.areas;
  }

  get placeMarks(): MapPlace[] {
    return this.places;
  }

  async start(): Promise<void> {
    this.onHud(this.hud);
    const [response, avatar] = await Promise.all([
      fetch("/data/veraval-world.json"),
      Player.create(this.profile.characterType),
    ]);
    if (!response.ok)
      throw new Error(`Could not load Veraval geography (${response.status}).`);
    const data = (await response.json()) as WorldData;
    if (this.disposed) return;
    if (
      !Array.isArray(data.buildings) ||
      !Array.isArray(data.roads) ||
      data.roads.length === 0
    ) {
      throw new Error(
        "The cached Veraval dataset has no usable road geometry.",
      );
    }
    await initRapier();
    if (this.disposed) return;

    const built = buildWorld(data);
    const scene = new Scene();
    const fog = new Fog(0xcfe4f4, 150, 980);
    scene.fog = fog;
    scene.add(built.group);

    const profile = graphicsProfile(resolvedQuality(this.settings.quality));
    const ambient = new AmbientLight(0xfff3e6, 0.38);
    const sky = new HemisphereLight(0xcfe6f8, 0xe7d3b4, 0.72);
    const sun = new DirectionalLight(0xfff0cc, 1.45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(profile.shadow, profile.shadow);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -profile.extent;
    sun.shadow.camera.right = profile.extent;
    sun.shadow.camera.top = profile.extent;
    sun.shadow.camera.bottom = -profile.extent;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    sun.shadow.camera.updateProjectionMatrix();
    const nightLamps = Array.from({ length: 4 }, () => {
      const lamp = new PointLight(0xffc58a, 0, 16, 2);
      lamp.castShadow = false;
      return lamp;
    });
    scene.add(ambient, sky, sun, sun.target, ...nightLamps);

    const renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: profile.antialias,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(profile.pixelRatio);
    renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const physics = new PhysicsWorld(built.colliderPositions, built.spawn);
    const input = new InputManager(this.canvas);
    input.applyTuning(this.settings);
    const controller = new PlayerController(physics, input);
    const camera = new ThirdPersonCamera(input, physics);
    if (this.resume) {
      controller.reset(this.resume.x, this.resume.z);
      input.yaw = this.resume.yaw;
    }
    scene.add(avatar.group);
    camera.resize(this.canvas.clientWidth, this.canvas.clientHeight);
    camera.snap(controller.position);
    avatar.group.position.set(
      controller.position.x,
      controller.position.y,
      controller.position.z,
    );
    const environment = new Environment(
      this.settings,
      scene,
      renderer,
      sun,
      ambient,
      sky,
      fog,
      nightLamps,
      built.decor,
    );
    environment.setLightBudget(profile.lights);
    built.decor.setDetail(profile.lodNear, profile.lodFar);
    environment.snap(controller.position);

    this.scene = scene;
    this.renderer = renderer;
    this.sun = sun;
    this.physics = physics;
    this.input = input;
    this.player = avatar;
    this.controller = controller;
    this.camera = camera;
    this.environment = environment;
    this.roads = built.roads;
    this.areas = built.areas;
    this.places = built.places;
    this.spawn = built.spawn;
    this.decor = built.decor;
    this.hud.buildings = built.report.renderedBuildings;
    this.hud.roads = built.report.renderedRoads;
    this.hud.report = built.report;
    this.hud.decor = built.decor.stats;
    this.hud.litWindows = built.decor.stats.litWindows;
    this.hud.streetlights = built.decor.stats.lights;
    this.hud.labelledRoads = new Set(
      built.roads.flatMap((road) => (road.name ? [road.name] : [])),
    ).size;
    this.hud.poiCount = built.places.length;
    this.hud.minutes = environment.minutes;
    this.hud.preset = environment.preset;
    this.hud.automatic = environment.automatic;
    built.decor.update(built.spawn.x, built.spawn.z);
    this.hud.status = "ready";
    this.roadHold = built.spawn.roadName
      ? { name: built.spawn.roadName, distance: 0 }
      : null;
    this.hud.roadName = this.roadHold?.name ?? null;
    if (this.disposed) {
      input.dispose();
      physics.dispose();
      renderer.dispose();
      return;
    }
    this.sound = getSoundManager();
    this.sound.setVolume(this.settings.volume);
    this.sound.setMode("game");
    this.publish(true);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  reset(): void {
    this.controller?.reset(this.spawn.x, this.spawn.z);
    const feet = this.controller?.position;
    if (feet && this.player && this.camera) {
      this.player.group.position.set(feet.x, feet.y, feet.z);
      this.camera.snap(feet);
    }
  }

  setLayer(
    name:
      | "vegetation"
      | "props"
      | "markers"
      | "buildings"
      | "roads"
      | "landuse"
      | "footprints",
    visible: boolean,
  ): void {
    if (name === "vegetation" || name === "props" || name === "markers") {
      this.decor?.show(name, visible);
      return;
    }
    const object = this.scene?.getObjectByName(name);
    if (object) object.visible = visible;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.hud.paused = paused;
    this.input?.setBlocked(paused);
    this.sound?.update(
      {
        movement: this.controller?.state ?? "idle",
        speed: this.controller?.horizontalSpeed ?? 0,
        grounded: this.controller?.onGround ?? true,
        inPark: false,
        water: 0,
        night: this.environment?.night ?? 0,
        paused,
        volume: this.settings.volume,
      },
      0,
    );
    this.publish(true);
  }

  applyPresentation(settings: WorldSettings): void {
    if (!this.environment) {
      this.settings = settings;
      this.hud.qualityLabel = resolvedQuality(settings.quality);
      return;
    }
    this.settings = {
      ...this.settings,
      quality: settings.quality,
      controlMode: settings.controlMode,
      lookSensitivity: settings.lookSensitivity,
      touchSensitivity: settings.touchSensitivity,
      invertLook: settings.invertLook,
      volume: settings.volume,
      showHud: settings.showHud,
      map: settings.map,
    };
    this.sound?.setVolume(settings.volume);
    this.input?.applyTuning(settings);
    const profile = graphicsProfile(resolvedQuality(settings.quality));
    this.environment?.setLightBudget(profile.lights);
    this.decor?.setDetail(profile.lodNear, profile.lodFar);
    this.renderer?.setPixelRatio(profile.pixelRatio);
    this.viewWidth = 0;
    const sun = this.sun;
    if (
      sun &&
      (sun.shadow.mapSize.x !== profile.shadow ||
        sun.shadow.camera.right !== profile.extent)
    ) {
      sun.shadow.mapSize.set(profile.shadow, profile.shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.camera.left = -profile.extent;
      sun.shadow.camera.right = profile.extent;
      sun.shadow.camera.top = profile.extent;
      sun.shadow.camera.bottom = -profile.extent;
      sun.shadow.camera.updateProjectionMatrix();
    }
    this.hud.qualityLabel = resolvedQuality(settings.quality);
    this.publish(true);
  }

  setClock(minutes: number, preset: TimePreset, automatic: boolean): void {
    if (!this.environment) return;
    this.environment.automatic = automatic;
    if (!automatic) this.environment.setMinutes(minutes, preset);
    else this.environment.preset = preset;
    this.settings = {
      ...this.settings,
      minutes: this.environment.minutes,
      preset: this.environment.preset,
      automatic,
    };
    this.hud.minutes = this.environment.minutes;
    this.hud.preset = this.environment.preset;
    this.hud.automatic = automatic;
    const feet = this.controller?.position;
    if (feet) this.environment.snap(feet);
    this.publish(true);
  }

  async applyProfile(profile: PlayerProfile): Promise<void> {
    const previous = this.profile.characterType;
    this.profile = profile;
    this.hud.playerName = profile.playerName;
    this.hud.characterType = profile.characterType;
    if (this.player && this.scene && profile.characterType !== previous) {
      const next = await Player.create(profile.characterType);
      if (this.disposed) return;
      this.scene.remove(this.player.group);
      this.player = next;
      this.scene.add(next.group);
      const feet = this.controller?.position;
      if (feet) next.group.position.set(feet.x, feet.y, feet.z);
    }
    this.publish(true);
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.tick);
    const elapsed = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.input) {
      this.input.sampleGamepad(elapsed);
      this.input.consumeInteract();
      if (this.input.consumePause()) this.onPauseKey();
    }
    if (
      !this.paused &&
      this.controller &&
      this.player &&
      this.camera &&
      this.renderer &&
      this.scene &&
      this.environment
    ) {
      this.accumulator += elapsed;
      let steps = 0;
      while (this.accumulator >= STEP && steps < 5) {
        this.controller.step(STEP);
        this.accumulator -= STEP;
        steps += 1;
      }
      const feet = this.controller.position;
      this.player.group.position.set(feet.x, feet.y, feet.z);
      this.player.animate(
        elapsed,
        this.controller.horizontalSpeed,
        this.controller.directionX,
        this.controller.directionZ,
        this.controller.state === "jumping",
      );
      this.camera.update(elapsed, feet);
      this.decor?.update(feet.x, feet.z);
      const minuteChanged = this.environment.step(elapsed, feet);
      if (minuteChanged) {
        this.hud.minutes = this.environment.minutes;
        this.hud.preset = this.environment.preset;
        this.publish(false);
      }
      if (
        import.meta.env.DEV &&
        this.input &&
        this.input.debug !== this.hud.debug
      ) {
        this.hud.debug = this.input.debug;
        this.decor?.show("markers", this.input.debug);
        this.publish(true);
      }
      if (import.meta.env.DEV && this.hud.debug) {
        this.frameSamples.push(elapsed);
        if (this.frameSamples.length > 40) this.frameSamples.shift();
        this.perfAccum += elapsed;
        if (this.perfAccum > 0.45) {
          const average =
            this.frameSamples.reduce((sum, sample) => sum + sample, 0) /
            this.frameSamples.length;
          this.hud.perf = {
            fps: average > 0 ? 1 / average : 0,
            frameMs: average * 1000,
            drawCalls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles,
          };
          this.hud.dynamicLights = this.environment.activeLights;
          this.hud.sunLabel = `${Math.round((this.environment.sunElevation * 180) / Math.PI)}° elevation, ${Math.round((this.environment.sunAzimuth * 180) / Math.PI)}° azimuth`;
          this.hud.minutes = this.environment.minutes;
          this.hud.pixelRatio = this.renderer.getPixelRatio();
          this.hud.bufferWidth = this.renderer.domElement.width;
          this.hud.bufferHeight = this.renderer.domElement.height;
          this.hud.inputMode = this.input?.describe() ?? "keyboard";
          this.hud.pointers = this.input?.activePointers ?? 0;
          this.hud.chunks = this.decor?.visibleChunks ?? 0;
          this.hud.qualityLabel = resolvedQuality(this.settings.quality);
          this.perfAccum = 0;
          this.publish(false);
        }
      }
      this.sessionTimer += elapsed;
      if (this.sessionTimer > 3) {
        this.sessionTimer = 0;
        const session = this.captureSession();
        if (session) this.onSession(session);
      }
      if (this.sound) {
        const inPark = Boolean(
          this.areas.find(
            (area) =>
              area.kind === "park" &&
              pointInRing(feet.x, feet.z, area.points),
          ),
        );
        this.sound.update(
          {
            movement: this.controller.state,
            speed: this.controller.horizontalSpeed,
            grounded: this.controller.onGround,
            inPark,
            water: waterPresence(this.areas, this.roads, feet.x, feet.z),
            night: this.environment.night,
            paused: false,
            volume: this.settings.volume,
          },
          elapsed,
        );
      }
      this.resize();
      this.renderer.render(this.scene, this.camera.camera);
      this.syncHud(feet, elapsed);
    } else if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera.camera);
      if (this.sound) {
        this.sound.update(
          {
            movement: "idle",
            speed: 0,
            grounded: true,
            inPark: false,
            water: 0,
            night: this.environment?.night ?? 0,
            paused: true,
            volume: this.settings.volume,
          },
          elapsed,
        );
      }
    }
  };

  private syncHud(
    feet: { x: number; y: number; z: number },
    elapsed: number,
  ): void {
    const geographic = toGeographic(feet.x, feet.z);
    this.locationTimer += elapsed;
    if (this.locationTimer > 0.35) {
      this.locationTimer = 0;
      const namedArea = this.areas.find(
        (area) => area.name && pointInRing(feet.x, feet.z, area.points),
      );
      this.hud.areaName = namedArea?.name ?? null;
      const near = nearestNamedRoad(this.roads, feet.x, feet.z);
      if (!near || near.distance > 42) this.roadHold = null;
      else if (
        !this.roadHold ||
        this.roadHold.name === near.name ||
        near.distance + 8 < this.roadHold.distance
      ) {
        if (near.distance < 35 || this.roadHold?.name === near.name)
          this.roadHold = near;
      }
      this.hud.roadName =
        this.roadHold && this.roadHold.distance < 42
          ? this.roadHold.name
          : null;
    }
    const movement = this.controller?.state ?? "idle";
    const heading = Math.atan2(
      this.controller?.directionX ?? 0,
      -(this.controller?.directionZ ?? -1),
    );
    const changed =
      Math.abs(this.hud.x - feet.x) > 0.4 ||
      Math.abs(this.hud.z - feet.z) > 0.4 ||
      this.hud.movement !== movement ||
      Math.abs(this.hud.heading - heading) > 0.08;
    this.hud.x = feet.x;
    this.hud.z = feet.z;
    this.hud.latitude = geographic.latitude;
    this.hud.longitude = geographic.longitude;
    this.hud.movement = movement;
    this.hud.heading = heading;
    if (changed) this.publish(false);
  }

  private publish(immediate: boolean): void {
    this.onHud({ ...this.hud, report: this.hud.report, decor: this.hud.decor });
    void immediate;
  }

  fail(error: unknown): void {
    this.hud.status = "error";
    this.hud.error =
      error instanceof Error
        ? error.message
        : "The Veraval world could not be built.";
    this.onHud({ ...this.hud });
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (width === this.viewWidth && height === this.viewHeight) return;
    this.viewWidth = width;
    this.viewHeight = height;
    this.renderer?.setSize(width, height, false);
    this.camera?.resize(width, height);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.sound?.setMode("off");
    this.sound = null;
    this.input?.dispose();
    this.physics?.dispose();
    const shared = new Set<BufferGeometry>();
    this.scene?.traverse((object) => {
      if (object instanceof Mesh || object instanceof LineSegments) {
        if (object.userData.shared) shared.add(object.geometry);
        else object.geometry.dispose();
      }
      if (object instanceof Sprite) {
        const material = object.material;
        if (material instanceof SpriteMaterial) {
          material.map?.dispose();
          material.dispose();
        }
      }
    });
    for (const geometry of shared) geometry.dispose();
    materials.ground.map?.dispose();
    materials.ground.map = null;
    this.renderer?.dispose();
    this.renderer = null;
  }
}
