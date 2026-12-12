const KEY = "veraval-life-session";

export type PlaySession = {
  version: 1;
  x: number;
  z: number;
  yaw: number;
};

export function loadSession(): PlaySession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlaySession>;
    if (parsed.version !== 1) return null;
    const x = Number(parsed.x);
    const z = Number(parsed.z);
    const yaw = Number(parsed.yaw);
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw))
      return null;
    if (Math.abs(x) > 520 || Math.abs(z) > 520) return null;
    return { version: 1, x, z, yaw };
  } catch {
    return null;
  }
}

export function saveSession(session: PlaySession): void {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(KEY);
}
