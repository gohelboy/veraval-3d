import RAPIER from "@dimforge/rapier3d-compat";

let rapierReady: Promise<void> | null = null;

export function initRapier(): Promise<void> {
  rapierReady ??= RAPIER.init();
  return rapierReady;
}

export const CAPSULE_RADIUS = 0.35;
export const CAPSULE_HALF = 0.5;
export const CAPSULE_OFFSET = CAPSULE_HALF + CAPSULE_RADIUS;

export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly controller: RAPIER.KinematicCharacterController;
  readonly playerBody: RAPIER.RigidBody;
  readonly playerCollider: RAPIER.Collider;

  constructor(colliderPositions: number[], spawn: { x: number; z: number }) {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(900, 1, 900).setTranslation(0, -1, 0),
    );

    if (colliderPositions.length >= 9) {
      const vertices = new Float32Array(colliderPositions);
      const indices = new Uint32Array(vertices.length / 3);
      for (let index = 0; index < indices.length; index += 1)
        indices[index] = index;
      const description = RAPIER.ColliderDesc.trimesh(vertices, indices);
      if (description) this.world.createCollider(description);
    }

    this.playerBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
        spawn.x,
        CAPSULE_OFFSET + 0.15,
        spawn.z,
      ),
    );
    this.playerCollider = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_RADIUS),
      this.playerBody,
    );
    this.controller = this.world.createCharacterController(0.02);
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(0.35, 0.25, false);
    this.controller.enableSnapToGround(0.45);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((35 * Math.PI) / 180);
  }

  move(desired: { x: number; y: number; z: number }): {
    grounded: boolean;
    x: number;
    y: number;
    z: number;
  } {
    this.controller.computeColliderMovement(this.playerCollider, desired);
    const corrected = this.controller.computedMovement();
    const current = this.playerBody.translation();
    const next = {
      x: current.x + corrected.x,
      y: current.y + corrected.y,
      z: current.z + corrected.z,
    };
    this.playerBody.setNextKinematicTranslation(next);
    this.world.step();
    const settled = this.playerBody.translation();
    const grounded = this.controller.computedGrounded();
    let y = settled.y;
    if (grounded && y < CAPSULE_OFFSET) {
      y = CAPSULE_OFFSET;
      this.playerBody.setTranslation({ x: settled.x, y, z: settled.z }, true);
    }
    return { grounded, x: settled.x, y, z: settled.z };
  }

  castCamera(
    origin: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number },
    maxDistance: number,
  ): number | null {
    const hit = this.world.castRay(
      new RAPIER.Ray(origin, direction),
      maxDistance,
      true,
      undefined,
      undefined,
      this.playerCollider,
    );
    return hit ? hit.timeOfImpact : null;
  }

  teleport(x: number, z: number): void {
    this.playerBody.setNextKinematicTranslation({
      x,
      y: CAPSULE_OFFSET + 0.15,
      z,
    });
    this.world.step();
  }

  dispose(): void {
    this.world.free();
  }
}
