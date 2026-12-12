import { useEffect, useRef } from "react";
import { ArrowBigUp, Footprints } from "lucide-react";
import type { InputManager } from "../game/InputManager.ts";

type TouchControlsProps = {
  controls: InputManager | null;
};

const DEAD = 0.16;

export function TouchControls({ controls }: TouchControlsProps) {
  const stickRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const moveRef = useRef<HTMLDivElement>(null);
  const stickPointer = useRef<number | null>(null);
  const lookPointer = useRef<number | null>(null);
  const lookPoint = useRef({ x: 0, y: 0 });

  const placeKnob = (x: number, y: number) => {
    const knob = knobRef.current;
    if (!knob) return;
    knob.style.transform = `translate(${x}px, ${y}px)`;
  };

  const parkStick = () => {
    const stick = stickRef.current;
    if (!stick) return;
    stick.classList.remove("is-active");
    stick.style.left = "";
    stick.style.top = "";
    stick.style.bottom = "";
  };

  const grabStick = (clientX: number, clientY: number) => {
    const stick = stickRef.current;
    const zone = moveRef.current;
    if (!stick || !zone) return;
    const rect = zone.getBoundingClientRect();
    stick.classList.add("is-active");
    stick.style.bottom = "auto";
    stick.style.left = `${clientX - rect.left}px`;
    stick.style.top = `${clientY - rect.top}px`;
  };

  const endStick = (id: number) => {
    if (stickPointer.current !== id) return;
    stickPointer.current = null;
    controls?.trackPointer(id, false);
    controls?.setStick(0, 0);
    placeKnob(0, 0);
    parkStick();
  };

  useEffect(() => {
    const reset = () => {
      stickPointer.current = null;
      lookPointer.current = null;
      controls?.setStick(0, 0);
      controls?.setSprint(false);
      const knob = knobRef.current;
      if (knob) knob.style.transform = "translate(0px, 0px)";
      const stick = stickRef.current;
      if (stick) {
        stick.classList.remove("is-active");
        stick.style.left = "";
        stick.style.top = "";
        stick.style.bottom = "";
      }
    };
    reset();
    const release = (event: PointerEvent) => {
      if (stickPointer.current === event.pointerId) {
        stickPointer.current = null;
        controls?.trackPointer(event.pointerId, false);
        controls?.setStick(0, 0);
        const knob = knobRef.current;
        if (knob) knob.style.transform = "translate(0px, 0px)";
        const stick = stickRef.current;
        if (stick) {
          stick.classList.remove("is-active");
          stick.style.left = "";
          stick.style.top = "";
          stick.style.bottom = "";
        }
      }
      if (lookPointer.current === event.pointerId) {
        lookPointer.current = null;
        controls?.trackPointer(event.pointerId, false);
      }
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", reset);
      reset();
    };
  }, [controls]);

  return (
    <div className="touch-controls">
      <div
        className="touch-look"
        onPointerDown={(event) => {
          if (lookPointer.current != null || !controls) return;
          event.preventDefault();
          lookPointer.current = event.pointerId;
          lookPoint.current = { x: event.clientX, y: event.clientY };
          controls.trackPointer(event.pointerId, true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (event.pointerId !== lookPointer.current || !controls) return;
          const dx = event.clientX - lookPoint.current.x;
          const dy = event.clientY - lookPoint.current.y;
          lookPoint.current = { x: event.clientX, y: event.clientY };
          controls.addLook(dx, dy, "touch");
        }}
        onPointerUp={(event) => {
          if (event.pointerId !== lookPointer.current) return;
          controls?.trackPointer(event.pointerId, false);
          lookPointer.current = null;
        }}
        onPointerCancel={(event) => {
          if (event.pointerId !== lookPointer.current) return;
          controls?.trackPointer(event.pointerId, false);
          lookPointer.current = null;
        }}
      />
      <div
        ref={moveRef}
        className="touch-move"
        onPointerDown={(event) => {
          event.preventDefault();
          if (stickPointer.current != null) return;
          stickPointer.current = event.pointerId;
          controls?.trackPointer(event.pointerId, true);
          event.currentTarget.setPointerCapture(event.pointerId);
          grabStick(event.clientX, event.clientY);
          steerFromEvent(event, stickRef.current, controls, placeKnob);
        }}
        onPointerMove={(event) => {
          if (event.pointerId !== stickPointer.current) return;
          steerFromEvent(event, stickRef.current, controls, placeKnob);
        }}
        onPointerUp={(event) => endStick(event.pointerId)}
        onPointerCancel={(event) => endStick(event.pointerId)}
      >
        <div ref={stickRef} className="touch-stick">
          <div ref={knobRef} className="touch-knob" />
        </div>
      </div>
      <div className="touch-actions">
        <button
          type="button"
          className="touch-button touch-run"
          aria-label="Run"
          onPointerDown={(event) => {
            controls?.trackPointer(event.pointerId, true);
            controls?.setSprint(true);
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) => {
            controls?.trackPointer(event.pointerId, false);
            controls?.setSprint(false);
          }}
          onPointerCancel={(event) => {
            controls?.trackPointer(event.pointerId, false);
            controls?.setSprint(false);
          }}
        >
          <Footprints size={22} />
          <span>Run</span>
        </button>
        <button
          type="button"
          className="touch-button touch-jump"
          aria-label="Jump"
          onPointerDown={(event) => {
            controls?.trackPointer(event.pointerId, true);
            controls?.requestJump();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerUp={(event) =>
            controls?.trackPointer(event.pointerId, false)
          }
          onPointerCancel={(event) =>
            controls?.trackPointer(event.pointerId, false)
          }
        >
          <ArrowBigUp size={26} />
          <span>Jump</span>
        </button>
      </div>
    </div>
  );
}

function steerFromEvent(
  event: { clientX: number; clientY: number },
  stick: HTMLDivElement | null,
  controls: InputManager | null,
  place: (x: number, y: number) => void,
): void {
  if (!stick) return;
  const rect = stick.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  moveStick(dx, dy, rect.width / 2, controls, place);
}

function moveStick(
  dx: number,
  dy: number,
  limit: number,
  controls: InputManager | null,
  place: (x: number, y: number) => void,
): void {
  const length = Math.hypot(dx, dy);
  const scale = length > limit ? limit / length : 1;
  const x = dx * scale;
  const y = dy * scale;
  place(x, y);
  const nx = x / limit;
  const ny = y / limit;
  const amount = Math.hypot(nx, ny);
  if (amount < DEAD) {
    controls?.setStick(0, 0);
    return;
  }
  const scaled = (amount - DEAD) / (1 - DEAD);
  controls?.setStick((nx / amount) * scaled, (ny / amount) * scaled);
}
