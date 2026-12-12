import { CAPSULE_OFFSET, type PhysicsWorld } from "./PhysicsWorld.ts";
import type { InputManager } from "./InputManager.ts";

const WALK_SPEED = 2.2;
const RUN_SPEED = 5.5;
const JUMP_SPEED = 5.6;
const GRAVITY = -9.81;
const RESPONSE = 14;

export type MovementState = "idle" | "walking" | "running" | "jumping";

export class PlayerController {
  private velocityX = 0;
  private velocityY = 0;
  private velocityZ = 0;
  private grounded = true;
  private readonly physics: PhysicsWorld;
  private readonly input: InputManager;
  directionX = 0;
  directionZ = -1;
  state: MovementState = "idle";

  constructor(physics: PhysicsWorld, input: InputManager) {
    this.physics = physics;
    this.input = input;
  }

  get position(): { x: number; y: number; z: number } {
    const body = this.physics.playerBody.translation();
    return { x: body.x, y: body.y - CAPSULE_OFFSET, z: body.z };
  }

  get horizontalSpeed(): number {
    return Math.hypot(this.velocityX, this.velocityZ);
  }

  get onGround(): boolean {
    return this.grounded;
  }

  step(delta: number): void {
    const yaw = this.input.yaw;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const axis = this.input.axis;
    const wishX = axis.x * rightX - axis.z * forwardX;
    const wishZ = axis.x * rightZ - axis.z * forwardZ;
    const moving = wishX * wishX + wishZ * wishZ > 0.001;
    const targetSpeed = moving
      ? this.input.running
        ? RUN_SPEED
        : WALK_SPEED
      : 0;
    if (moving) {
      this.directionX = wishX;
      this.directionZ = wishZ;
    }
    const blend = 1 - Math.exp(-RESPONSE * delta);
    this.velocityX += (wishX * targetSpeed - this.velocityX) * blend;
    this.velocityZ += (wishZ * targetSpeed - this.velocityZ) * blend;

    if (this.grounded && this.velocityY < 0) this.velocityY = 0;
    if (this.grounded && this.input.consumeJump()) this.velocityY = JUMP_SPEED;
    this.velocityY += GRAVITY * delta;

    const downwardBias = this.grounded && this.velocityY <= 0 ? -0.25 : 0;
    const result = this.physics.move({
      x: this.velocityX * delta,
      y: this.velocityY * delta + downwardBias * delta,
      z: this.velocityZ * delta,
    });
    this.grounded = result.grounded;
    if (this.grounded && this.velocityY < 0) this.velocityY = 0;

    if (!this.grounded) this.state = "jumping";
    else if (this.horizontalSpeed > 3.2) this.state = "running";
    else if (this.horizontalSpeed > 0.25) this.state = "walking";
    else this.state = "idle";
  }

  reset(x: number, z: number): void {
    this.velocityX = 0;
    this.velocityY = 0;
    this.velocityZ = 0;
    this.grounded = true;
    this.state = "idle";
    this.physics.teleport(x, z);
  }
}
