import { formatClock, type TimePreset } from "../game/settings.ts";

type EnvironmentPanelProps = {
  minutes: number;
  preset: TimePreset;
  automatic: boolean;
  open: boolean;
  onToggle: () => void;
  onPreset: (preset: Exclude<TimePreset, "custom">) => void;
  onMinutes: (minutes: number) => void;
  onAutomatic: (automatic: boolean) => void;
};

const PRESETS: Exclude<TimePreset, "custom">[] = [
  "dawn",
  "day",
  "evening",
  "dusk",
  "night",
];

export function EnvironmentPanel({
  minutes,
  preset,
  automatic,
  open,
  onToggle,
  onPreset,
  onMinutes,
  onAutomatic,
}: EnvironmentPanelProps) {
  return (
    <div className="environment-panel">
      <button type="button" onClick={onToggle}>
        {formatClock(minutes)} · {preset}
      </button>
      {open ? (
        <div className="environment-body">
          <p>Time preset</p>
          <div className="environment-presets">
            {PRESETS.map((item) => (
              <button
                key={item}
                type="button"
                className={preset === item ? "selected" : ""}
                onClick={() => onPreset(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <label htmlFor="time-slider">
            Time of day {formatClock(minutes)}
          </label>
          <input
            id="time-slider"
            type="range"
            min={0}
            max={1439}
            value={Math.floor(minutes) % 1440}
            onChange={(event) => onMinutes(Number(event.target.value))}
          />
          <label className="environment-auto">
            <input
              type="checkbox"
              checked={automatic}
              onChange={(event) => onAutomatic(event.target.checked)}
            />
            Automatic day/night cycle
          </label>
          <p className="character-note">
            One game hour takes 30 seconds. Presets are visual, not local
            sunrise times.
          </p>
        </div>
      ) : null}
    </div>
  );
}
