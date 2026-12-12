import { PerspectiveCamera, Vector3 } from "three";
import type { InputManager } from "./InputManager.ts";
import type { PhysicsWorld } from "./PhysicsWorld.ts";

const LOOK_HEIGHT = 1.35;

export class ThirdPersonCamera {
  readonly camera = new PerspectiveCamera(50, 1, 0.08, 2500);
  private readonly position = new Vector3();
  private readonly look = new Vector3();
  private ready = false;

  private readonly input: InputManager;
  private readonly physics: PhysicsWorld;

  constructor(input: InputManager, physics: PhysicsWorld) {
    this.input = input;
    this.physics = physics;
    this.camera.position.set(0, 4, 8);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  update(delta: number, feet: { x: number; y: number; z: number }): void {
    const yaw = this.input.yaw;
    const pitch = this.input.pitch;
    const horizontal = Math.cos(pitch);
    const offset = new Vector3(
      Math.sin(yaw) * horizontal,
      Math.sin(pitch),
      Math.cos(yaw) * horizontal,
    );
    const targetLook = new Vector3(feet.x, feet.y + LOOK_HEIGHT, feet.z);
    let distance = this.input.distance;
    const hit = this.physics.castCamera(
      { x: targetLook.x, y: targetLook.y, z: targetLook.z },
      { x: offset.x, y: offset.y, z: offset.z },
      distance,
    );
    if (hit != null) distance = Math.max(0.85, hit - 0.4);
    const targetPosition = targetLook.clone().addScaledVector(offset, distance);
    const blend = this.ready ? 1 - Math.exp(-10 * delta) : 1;
    this.look.lerp(targetLook, blend);
    this.position.lerp(targetPosition, blend);
    this.ready = true;
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.look);
  }

  snap(feet: { x: number; y: number; z: number }): void {
    this.ready = false;
    this.update(1, feet);
  }
}
