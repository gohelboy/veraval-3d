import type { MovementState } from "./PlayerController.ts";

export type SoundFrame = {
  movement: MovementState;
  speed: number;
  grounded: boolean;
  inPark: boolean;
  water: number;
  night: number;
  paused: boolean;
  volume: number;
};

const UNLOCK_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export class SoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private unlocked = false;
  private started = false;
  private disposed = false;
  private listening = false;
  private mode: "off" | "menu" | "game" = "off";
  private volume = 1;
  private stepTimer = 0;
  private wasGrounded = true;
  private wasAirborne = false;
  private readonly onUnlock = () => {
    void this.unlock();
  };

  constructor() {
    this.bindUnlock();
  }

  setVolume(volume: number): void {
    this.volume = clamp01(volume);
    if (!this.master || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(this.volume, now + 0.12);
  }

  setMode(mode: "off" | "menu" | "game"): void {
    if (this.disposed) return;
    this.mode = mode;
  }

  uiClick(): void {
    if (this.disposed || this.volume <= 0.001) return;
    void this.unlock().then(() => {
      if (!this.ctx || !this.sfx || this.disposed) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.05);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.sfx);
      osc.start(now);
      osc.stop(now + 0.12);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    });
  }

  update(frame: SoundFrame, delta: number): void {
    if (this.disposed || this.mode !== "game" || !this.started || !this.ctx)
      return;
    this.setVolume(frame.volume);
    if (frame.paused || frame.volume <= 0.001) {
      this.stepTimer = 0;
      this.wasGrounded = frame.grounded;
      this.wasAirborne = !frame.grounded;
      return;
    }

    if (!frame.grounded && this.wasGrounded) this.playJump();
    if (frame.grounded && this.wasAirborne) this.playLand(frame.inPark);
    this.wasGrounded = frame.grounded;
    this.wasAirborne = !frame.grounded;

    if (!frame.grounded || frame.movement === "idle" || frame.speed < 0.35) {
      this.stepTimer = Math.max(0, this.stepTimer - delta);
      return;
    }

    const running = frame.movement === "running";
    const interval = running ? 0.3 : 0.48;
    this.stepTimer -= delta;
    if (this.stepTimer <= 0) {
      this.stepTimer = interval * (0.94 + Math.random() * 0.12);
      this.playFootstep(running, frame.inPark);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.unbindUnlock();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.master = null;
    this.sfx = null;
    this.started = false;
    this.unlocked = false;
  }

  private bindUnlock(): void {
    if (this.listening || typeof window === "undefined") return;
    this.listening = true;
    for (const event of UNLOCK_EVENTS)
      window.addEventListener(event, this.onUnlock, { passive: true });
  }

  private unbindUnlock(): void {
    if (!this.listening || typeof window === "undefined") return;
    this.listening = false;
    for (const event of UNLOCK_EVENTS)
      window.removeEventListener(event, this.onUnlock);
  }

  private async unlock(): Promise<void> {
    if (this.disposed) return;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 1;
      this.sfx.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.started = true;
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
    this.unlocked = this.ctx.state === "running";
    if (this.unlocked) this.unbindUnlock();
  }

  private playFootstep(running: boolean, inPark: boolean): void {
    if (!this.ctx || !this.sfx) return;
    const now = this.ctx.currentTime;
    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    const soft = this.ctx.createOscillator();
    const softGain = this.ctx.createGain();
    const peak =
      (running ? 0.055 : 0.038) *
      (inPark ? 0.85 : 1) *
      (0.92 + Math.random() * 0.16);
    body.type = "sine";
    body.frequency.setValueAtTime(inPark ? 88 : 102, now);
    body.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.exponentialRampToValueAtTime(peak, now + 0.01);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    soft.type = "triangle";
    soft.frequency.setValueAtTime(inPark ? 210 : 250, now);
    soft.frequency.exponentialRampToValueAtTime(120, now + 0.07);
    softGain.gain.setValueAtTime(0.0001, now);
    softGain.gain.exponentialRampToValueAtTime(peak * 0.28, now + 0.008);
    softGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    body.connect(bodyGain);
    bodyGain.connect(this.sfx);
    soft.connect(softGain);
    softGain.connect(this.sfx);
    body.start(now);
    body.stop(now + 0.14);
    soft.start(now);
    soft.stop(now + 0.1);
    body.onended = () => {
      body.disconnect();
      bodyGain.disconnect();
    };
    soft.onended = () => {
      soft.disconnect();
      softGain.disconnect();
    };
  }

  private playJump(): void {
    if (!this.ctx || !this.sfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.03, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.sfx);
    osc.start(now);
    osc.stop(now + 0.18);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  private playLand(inPark: boolean): void {
    if (!this.ctx || !this.sfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(inPark ? 120 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.1);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(inPark ? 0.04 : 0.048, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.sfx);
    osc.start(now);
    osc.stop(now + 0.16);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
}

let shared: SoundManager | null = null;

export function getSoundManager(): SoundManager {
  if (!shared) shared = new SoundManager();
  return shared;
}

export function releaseSoundManager(): void {
  shared?.dispose();
  shared = null;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    releaseSoundManager();
  });
}
