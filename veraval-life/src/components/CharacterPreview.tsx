import { useEffect, useRef } from "react";
import {
  AmbientLight,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { CharacterAvatar } from "../game/characterModel.ts";
import type { CharacterType } from "../game/profile.ts";

type CharacterPreviewProps = {
  kind: CharacterType;
};

export function CharacterPreview({ kind }: CharacterPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    const scene = new Scene();
    scene.background = new Color(0x243038);
    scene.add(new AmbientLight(0xfff3e6, 0.7));
    const sun = new DirectionalLight(0xfff0cc, 1.3);
    sun.position.set(-2, 4, 3);
    scene.add(sun);
    const camera = new PerspectiveCamera(
      32,
      canvas.clientWidth / Math.max(1, canvas.clientHeight),
      0.1,
      20,
    );
    camera.position.set(0, 1.05, 4.2);
    camera.lookAt(0, 0.82, 0);
    let avatar: CharacterAvatar | null = null;
    let frame = 0;
    let stopped = false;
    CharacterAvatar.create(kind)
      .then((created) => {
        if (stopped) return;
        avatar = created;
        scene.add(created.group);
      })
      .catch(() => {
        if (!stopped) canvas.dataset.error = "missing";
      });
    let last = performance.now();
    const tick = (now: number) => {
      if (stopped) return;
      frame = requestAnimationFrame(tick);
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      avatar?.animate(delta, 0, 0, 0, false);
      const angle = now * 0.00035;
      camera.position.set(Math.sin(angle) * 4.2, 1.05, Math.cos(angle) * 4.2);
      camera.lookAt(0, 0.82, 0);
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      renderer.dispose();
    };
  }, [kind]);

  return (
    <canvas
      ref={canvasRef}
      className="character-preview"
      width={280}
      height={340}
      aria-label="Character preview"
    />
  );
}
