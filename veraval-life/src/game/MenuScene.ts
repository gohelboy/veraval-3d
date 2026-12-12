import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshLambertMaterial,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import type { CharacterType } from "./profile.ts";
import { Player } from "./Player.ts";
import { sampleTime } from "./Environment.ts";
import { buildStreetPreview } from "./WorldGenerator.ts";
import type { WorldData } from "../geography/types.ts";

export class MenuScene {
  private renderer: WebGLRenderer | null = null;
  private scene: Scene | null = null;
  private camera: PerspectiveCamera | null = null;
  private avatar: Player | null = null;
  private sun: DirectionalLight | null = null;
  private ambient: AmbientLight | null = null;
  private hemi: HemisphereLight | null = null;
  private fog: Fog | null = null;
  private focus = { x: 0, z: 0 };
  private kind: CharacterType;
  private wanted: CharacterType;
  private minutes: number;
  private frame = 0;
  private last = 0;
  private time = 0;
  private paintedMinutes = Number.NaN;
  private disposed = false;
  private swapping = false;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, minutes: number, kind: CharacterType) {
    this.canvas = canvas;
    this.minutes = minutes;
    this.kind = kind;
    this.wanted = kind;
  }

  async start(): Promise<void> {
    const [response, avatar] = await Promise.all([
      fetch("/data/veraval-world.json"),
      Player.create(this.kind),
    ]);
    if (this.disposed) return;
    if (!response.ok)
      throw new Error(`Could not load Veraval geography (${response.status}).`);
    const data = (await response.json()) as WorldData;
    const preview = buildStreetPreview(data);
    const scene = new Scene();
    const fog = new Fog(0xcfe4f4, 40, 180);
    scene.fog = fog;
    scene.add(preview.group);
    const ambient = new AmbientLight(0xfff3e6, 0.38);
    const hemi = new HemisphereLight(0xcfe6f8, 0xe7d3b4, 0.72);
    const sun = new DirectionalLight(0xfff0cc, 1.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.04;
    scene.add(ambient, hemi, sun, sun.target, avatar.group);
    avatar.group.position.set(preview.focus.x, 0, preview.focus.z);
    const renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.toneMapping = ACESFilmicToneMapping;
    const camera = new PerspectiveCamera(48, 1, 0.1, 400);
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.avatar = avatar;
    this.sun = sun;
    this.ambient = ambient;
    this.hemi = hemi;
    this.fog = fog;
    this.focus = preview.focus;
    this.decor = preview.decor;
    this.applyTime();
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private decor: {
    setNight(amount: number): void;
    update(x: number, z: number): void;
  } | null = null;

  setMinutes(minutes: number): void {
    this.minutes = minutes;
  }

  setCharacter(kind: CharacterType): void {
    this.wanted = kind;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    const owned = new Set<MeshLambertMaterial | MeshBasicMaterial>();
    this.scene?.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      if (!object.userData.shared) object.geometry.dispose();
      const list = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of list) {
        if (
          material.userData.owned &&
          (material instanceof MeshLambertMaterial ||
            material instanceof MeshBasicMaterial)
        )
          owned.add(material);
      }
    });
    for (const material of owned) material.dispose();
    this.renderer?.dispose();
  }

  private applyTime(): void {
    const sample = sampleTime(this.minutes);
    if (
      !this.scene ||
      !this.fog ||
      !this.sun ||
      !this.ambient ||
      !this.hemi ||
      !this.renderer
    )
      return;
    this.scene.background = sample.background;
    this.fog.color.copy(sample.fog);
    this.fog.near = Math.min(sample.fogNear, 70);
    this.fog.far = Math.min(sample.fogFar, 220);
    this.sun.color.copy(sample.sun);
    this.sun.intensity = sample.sunIntensity;
    this.ambient.intensity = sample.ambient;
    this.hemi.color.copy(sample.hemiSky);
    this.hemi.groundColor.copy(sample.hemiGround);
    this.hemi.intensity = sample.hemi;
    this.renderer.toneMappingExposure = sample.exposure;
    this.decor?.setNight(sample.night);
    this.decor?.update(this.focus.x, this.focus.z);
    this.paintedMinutes = this.minutes;
    const reach = 36;
    this.sun.position.set(
      this.focus.x + Math.cos(sample.azimuth) * reach,
      12 + Math.sin(sample.elevation) * 28,
      this.focus.z + Math.sin(sample.azimuth) * reach,
    );
    this.sun.target.position.set(this.focus.x, 0, this.focus.z);
    this.sun.target.updateMatrixWorld();
  }

  private readonly tick = (now: number): void => {
    if (
      this.disposed ||
      !this.renderer ||
      !this.scene ||
      !this.camera ||
      !this.avatar
    )
      return;
    this.frame = requestAnimationFrame(this.tick);
    const delta = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += delta;
    if (this.wanted !== this.kind && !this.swapping) {
      this.swapping = true;
      const nextKind = this.wanted;
      void Player.create(nextKind).then((next) => {
        this.swapping = false;
        if (this.disposed || !this.scene || !this.avatar) return;
        this.scene.remove(this.avatar.group);
        this.avatar = next;
        next.group.position.set(this.focus.x, 0, this.focus.z);
        this.scene.add(next.group);
        this.kind = nextKind;
      });
    }
    if (this.paintedMinutes !== this.minutes) this.applyTime();
    this.avatar.animate(delta, 0, 0, -1, false);
    const yaw = 0.55 + Math.sin(this.time * 0.12) * 0.4;
    const distance = 22;
    this.camera.position.set(
      this.focus.x + Math.sin(yaw) * distance,
      14,
      this.focus.z + Math.cos(yaw) * distance,
    );
    this.camera.lookAt(this.focus.x, 1.1, this.focus.z);
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (
      this.camera.userData.width !== width ||
      this.camera.userData.height !== height
    ) {
      this.camera.userData.width = width;
      this.camera.userData.height = height;
      this.camera.aspect = width / Math.max(1, height);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height, false);
    }
    this.renderer.render(this.scene, this.camera);
  };
}
