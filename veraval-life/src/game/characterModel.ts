import {
  Bone,
  Box3,
  Group,
  LoopOnce,
  Mesh,
  Vector3,
  AnimationMixer,
  type AnimationAction,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import type { CharacterType } from "./profile.ts";

const URLS: Record<CharacterType, string> = {
  boy: "/characters/boy.glb",
  girl: "/characters/girl.glb",
};

const loader = new GLTFLoader();
const cache = new Map<
  CharacterType,
  Promise<Awaited<ReturnType<GLTFLoader["loadAsync"]>>>
>();

function loadGltf(kind: CharacterType) {
  const existing = cache.get(kind);
  if (existing) return existing;
  const pending = loader.loadAsync(URLS[kind]);
  cache.set(kind, pending);
  return pending;
}

type ClipName = "idle" | "walk" | "run" | "jump";

function pickClip<T extends { name: string }>(
  names: T[],
  token: string,
  avoid: string[],
): T | undefined {
  return names.find((clip) => {
    const name = clip.name.toLowerCase();
    return name.includes(token) && avoid.every((word) => !name.includes(word));
  });
}

export class CharacterAvatar {
  readonly group = new Group();
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<ClipName, AnimationAction>();
  private current: ClipName = "idle";
  private facing = 0;

  private constructor(mixer: AnimationMixer) {
    this.mixer = mixer;
  }

  static async create(kind: CharacterType): Promise<CharacterAvatar> {
    const gltf = await loadGltf(kind);
    const model = cloneSkeleton(gltf.scene);
    model.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = false;
        object.frustumCulled = false;
        object.userData.shared = true;
      }
    });
    const pivot = new Group();
    pivot.rotation.y = Math.PI;
    pivot.add(model);
    const avatar = new CharacterAvatar(new AnimationMixer(model));
    avatar.group.add(pivot);
    const clips = gltf.animations;
    const chosen: Record<ClipName, (typeof clips)[number] | undefined> = {
      idle: pickClip(clips, "idle", []),
      walk: pickClip(clips, "walk", []),
      run: pickClip(clips, "run", ["jump"]),
      jump: pickClip(clips, "jump", ["run"]),
    };
    for (const name of Object.keys(chosen) as ClipName[]) {
      const clip = chosen[name];
      if (!clip) continue;
      const action = avatar.mixer.clipAction(clip);
      action.enabled = true;
      if (name === "jump") {
        action.setLoop(LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      avatar.actions.set(name, action);
    }
    avatar.play("idle", true);
    avatar.mixer.update(0);
    model.updateWorldMatrix(true, true);
    const box = new Box3();
    const point = new Vector3();
    model.traverse((object) => {
      if (object instanceof Bone)
        box.expandByPoint(object.getWorldPosition(point));
    });
    const height = box.max.y - box.min.y;
    const scale = height > 0.4 && height < 12 ? 1.75 / height : 1.75 / 4.8;
    pivot.scale.setScalar(scale);
    pivot.position.y = -box.min.y * scale;
    return avatar;
  }

  animate(
    delta: number,
    speed: number,
    moveX: number,
    moveZ: number,
    airborne: boolean,
  ): void {
    if (speed > 0.2) {
      const target = -Math.atan2(moveX, -moveZ);
      let difference = target - this.facing;
      if (difference > Math.PI) difference -= Math.PI * 2;
      if (difference < -Math.PI) difference += Math.PI * 2;
      this.facing += difference * (1 - Math.exp(-12 * delta));
    }
    this.group.rotation.y = this.facing;
    const next: ClipName = airborne
      ? "jump"
      : speed > 3.2
        ? "run"
        : speed > 0.25
          ? "walk"
          : "idle";
    this.play(next, false);
    this.mixer.update(delta);
  }

  private play(name: ClipName, immediate: boolean): void {
    if (this.current === name && !immediate) return;
    const next = this.actions.get(name) ?? this.actions.get("idle");
    const previous = this.actions.get(this.current);
    if (!next) return;
    if (immediate || !previous) {
      previous?.fadeOut(0.1);
      next.reset().fadeIn(0.1).play();
    } else if (previous !== next) {
      previous.fadeOut(0.18);
      next.reset().fadeIn(0.18).play();
    }
    this.current = name;
  }
}
