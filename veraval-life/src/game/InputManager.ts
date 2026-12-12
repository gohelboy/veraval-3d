import type { WorldSettings } from "./settings.ts";

const LOOK_YAW = 0.012;
const LOOK_PITCH = 0.008;
const TOUCH_YAW = 0.016;
const TOUCH_PITCH = 0.011;

export class InputManager {
  yaw = 0.55;
  pitch = (20 * Math.PI) / 180;
  distance = 4.6;
  debug = false;
  lookSensitivity = 1;
  touchSensitivity = 1;
  invertLook = false;
  touchUi = false;
  gamepadActive = false;

  private readonly keys = new Set<string>();
  private readonly pointers = new Set<number>();
  private jumpQueued = false;
  private interactQueued = false;
  private pauseQueued = false;
  private rotating = false;
  private pointerId: number | null = null;
  private stickX = 0;
  private stickZ = 0;
  private sprintHeld = false;
  private padX = 0;
  private padZ = 0;
  private padSprint = false;
  private blocked = false;
  private pauseKeyEnabled = true;
  private readonly padDown = new Array<boolean>(16).fill(false);
  private readonly onKeyDown: (event: KeyboardEvent) => void;
  private readonly onKeyUp: (event: KeyboardEvent) => void;
  private readonly onPointerDown: (event: PointerEvent) => void;
  private readonly onPointerMove: (event: PointerEvent) => void;
  private readonly onPointerUp: (event: PointerEvent) => void;
  private readonly onWheel: (event: WheelEvent) => void;
  private readonly onContextMenu: (event: Event) => void;
  private readonly onBlur: () => void;
  private readonly onVisibility: () => void;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onKeyDown = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      )
        return;
      if (event.repeat && (event.code === "Space" || event.code === "Escape"))
        return;
      if (!this.blocked) this.keys.add(event.code);
      if (event.code === "Space" && !this.blocked) {
        this.jumpQueued = true;
        event.preventDefault();
      }
      if (
        ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "ShiftRight"].includes(
          event.code,
        )
      )
        event.preventDefault();
      if (event.code === "Escape" && this.pauseKeyEnabled) {
        this.pauseQueued = true;
        event.preventDefault();
      }
      if (import.meta.env.DEV && event.code === "F3") {
        event.preventDefault();
        this.debug = !this.debug;
      }
    };
    this.onKeyUp = (event) => {
      this.keys.delete(event.code);
    };
    this.onPointerDown = (event) => {
      const touchLook = event.pointerType === "touch" && !this.touchUi;
      if (event.button !== 2 && !touchLook) return;
      if (this.blocked) return;
      this.rotating = true;
      this.pointerId = event.pointerId;
      this.canvas.setPointerCapture(event.pointerId);
    };
    this.onPointerMove = (event) => {
      if (!this.rotating || event.pointerId !== this.pointerId) return;
      this.addLook(
        event.movementX,
        event.movementY,
        event.pointerType === "touch" ? "touch" : "mouse",
      );
    };
    this.onPointerUp = (event) => {
      if (event.pointerId !== this.pointerId && event.button !== 2) return;
      this.releasePointer();
    };
    this.onWheel = (event) => {
      if (this.blocked) return;
      this.distance = Math.max(
        3.4,
        Math.min(8, this.distance + event.deltaY * 0.006),
      );
      event.preventDefault();
    };
    this.onContextMenu = (event) => event.preventDefault();
    this.onBlur = () => this.releaseAll();
    this.onVisibility = () => {
      if (document.hidden) this.releaseAll();
    };

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  applyTuning(settings: WorldSettings): void {
    this.lookSensitivity = settings.lookSensitivity;
    this.touchSensitivity = settings.touchSensitivity;
    this.invertLook = settings.invertLook;
  }

  setTouchUi(enabled: boolean): void {
    this.touchUi = enabled;
  }

  setPauseKeyEnabled(enabled: boolean): void {
    this.pauseKeyEnabled = enabled;
  }

  setBlocked(blocked: boolean): void {
    this.blocked = blocked;
    if (blocked) this.releaseAll();
  }

  setStick(x: number, z: number): void {
    if (this.blocked) return;
    this.stickX = x;
    this.stickZ = z;
  }

  setSprint(held: boolean): void {
    this.sprintHeld = held && !this.blocked;
  }

  requestJump(): void {
    if (!this.blocked) this.jumpQueued = true;
  }

  requestInteract(): void {
    if (!this.blocked) this.interactQueued = true;
  }

  requestPause(): void {
    this.pauseQueued = true;
  }

  trackPointer(id: number, active: boolean): void {
    if (active) this.pointers.add(id);
    else this.pointers.delete(id);
  }

  addLook(dx: number, dy: number, source: "mouse" | "touch" | "pad"): void {
    if (this.blocked) return;
    const sensitivity =
      source === "touch" ? this.touchSensitivity : this.lookSensitivity;
    const yawScale =
      source === "pad" ? 1.7 : source === "touch" ? TOUCH_YAW : LOOK_YAW;
    const pitchScale =
      source === "pad" ? 1.15 : source === "touch" ? TOUCH_PITCH : LOOK_PITCH;
    const pitchDirection = this.invertLook ? -1 : 1;
    this.yaw -= dx * yawScale * sensitivity;
    this.pitch = Math.max(
      0.18,
      Math.min(
        1.05,
        this.pitch + dy * pitchScale * sensitivity * pitchDirection,
      ),
    );
  }

  sampleGamepad(delta: number): void {
    const pads = navigator.getGamepads?.();
    const pad = pads
      ? Array.from(pads).find((item) => item && item.connected)
      : null;
    this.gamepadActive = Boolean(pad);
    if (!pad) {
      this.padX = 0;
      this.padZ = 0;
      this.padSprint = false;
      return;
    }
    const pause = this.edge(9, pad.buttons[9]?.pressed === true);
    const jump = this.edge(0, pad.buttons[0]?.pressed === true);
    const interact = this.edge(1, pad.buttons[1]?.pressed === true);
    if (pause) this.pauseQueued = true;
    if (this.blocked) {
      this.padX = 0;
      this.padZ = 0;
      this.padSprint = false;
      return;
    }
    if (jump) this.jumpQueued = true;
    if (interact) this.interactQueued = true;
    const dead = 0.18;
    const axis = (index: number) => {
      const value = pad.axes[index] ?? 0;
      return Math.abs(value) < dead ? 0 : value;
    };
    this.padX = axis(0);
    this.padZ = axis(1);
    this.padSprint =
      pad.buttons[7]?.pressed === true || pad.buttons[5]?.pressed === true;
    this.addLook(axis(2) * delta, axis(3) * delta, "pad");
  }

  get activePointers(): number {
    return this.pointers.size;
  }

  describe(): string {
    const hands = this.touchUi ? "touch" : "keyboard";
    return this.gamepadActive ? `${hands} + gamepad` : hands;
  }

  get axis(): { x: number; z: number } {
    if (this.blocked) return { x: 0, z: 0 };
    const x =
      (this.keys.has("KeyD") ? 1 : 0) -
      (this.keys.has("KeyA") ? 1 : 0) +
      this.stickX +
      this.padX;
    const z =
      (this.keys.has("KeyS") ? 1 : 0) -
      (this.keys.has("KeyW") ? 1 : 0) +
      this.stickZ +
      this.padZ;
    const length = Math.hypot(x, z);
    if (length < 0.001) return { x: 0, z: 0 };
    const scale = length > 1 ? 1 / length : 1;
    return { x: x * scale, z: z * scale };
  }

  get running(): boolean {
    if (this.blocked) return false;
    return (
      this.keys.has("ShiftLeft") ||
      this.keys.has("ShiftRight") ||
      this.sprintHeld ||
      this.padSprint
    );
  }

  consumeJump(): boolean {
    const jump = this.jumpQueued && !this.blocked;
    this.jumpQueued = false;
    return jump;
  }

  consumeInteract(): boolean {
    const interact = this.interactQueued;
    this.interactQueued = false;
    return interact;
  }

  consumePause(): boolean {
    const pause = this.pauseQueued;
    this.pauseQueued = false;
    return pause;
  }

  releaseAll(): void {
    this.keys.clear();
    this.stickX = 0;
    this.stickZ = 0;
    this.sprintHeld = false;
    this.padX = 0;
    this.padZ = 0;
    this.padSprint = false;
    this.jumpQueued = false;
    this.pointers.clear();
    this.releasePointer();
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("blur", this.onBlur);
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  private edge(index: number, pressed: boolean): boolean {
    const was = this.padDown[index] === true;
    this.padDown[index] = pressed;
    return pressed && !was;
  }

  private releasePointer(): void {
    this.rotating = false;
    if (
      this.pointerId != null &&
      this.canvas.hasPointerCapture(this.pointerId)
    ) {
      this.canvas.releasePointerCapture(this.pointerId);
    }
    this.pointerId = null;
  }
}
