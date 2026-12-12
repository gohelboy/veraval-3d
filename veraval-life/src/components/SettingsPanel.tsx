import {
  PRESET_MINUTES,
  resolvedQuality,
  type ControlMode,
  type GraphicsQuality,
  type TimePreset,
  type WorldSettings,
} from "../game/settings.ts";

type SettingsPanelProps = {
  settings: WorldSettings;
  onChange: (settings: WorldSettings) => void;
  onClose: () => void;
};

const QUALITIES: GraphicsQuality[] = ["low", "medium", "high"];
const CONTROLS: ControlMode[] = ["auto", "keyboard", "touch"];
const PRESETS: Exclude<TimePreset, "custom">[] = [
  "dawn",
  "day",
  "evening",
  "dusk",
  "night",
];

export function SettingsPanel({
  settings,
  onChange,
  onClose,
}: SettingsPanelProps) {
  const patch = (next: Partial<WorldSettings>) =>
    onChange({ ...settings, ...next });
  const activeQuality = resolvedQuality(settings.quality);
  return (
    <section className="menu-card settings-panel">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Settings</p>
          <h2>Environment</h2>
        </div>
        <button type="button" onClick={onClose}>
          Back
        </button>
      </div>
      <p>Graphics</p>
      <div className="environment-presets">
        {QUALITIES.map((quality) => (
          <button
            key={quality}
            type="button"
            className={activeQuality === quality ? "selected" : ""}
            onClick={() => patch({ quality })}
          >
            {quality}
          </button>
        ))}
      </div>
      <p className="character-note">
        High keeps the desktop picture. Low lowers the render scale, shadows,
        distant plants, and real lights for a phone. Antialiasing applies the
        next time Veraval loads.
      </p>
      <label htmlFor="look-sensitivity">
        Mouse look {settings.lookSensitivity.toFixed(1)}
      </label>
      <input
        id="look-sensitivity"
        type="range"
        min={0.4}
        max={2.2}
        step={0.1}
        value={settings.lookSensitivity}
        onChange={(event) =>
          patch({ lookSensitivity: Number(event.target.value) })
        }
      />
      <label htmlFor="touch-sensitivity">
        Touch look {settings.touchSensitivity.toFixed(1)}
      </label>
      <input
        id="touch-sensitivity"
        type="range"
        min={0.4}
        max={2.2}
        step={0.1}
        value={settings.touchSensitivity}
        onChange={(event) =>
          patch({ touchSensitivity: Number(event.target.value) })
        }
      />
      <label className="environment-auto">
        <input
          type="checkbox"
          checked={settings.invertLook}
          onChange={(event) => patch({ invertLook: event.target.checked })}
        />
        Invert look up and down
      </label>
      <p>Controls</p>
      <div className="environment-presets">
        {CONTROLS.map((mode) => (
          <button
            key={mode}
            type="button"
            className={settings.controlMode === mode ? "selected" : ""}
            onClick={() => patch({ controlMode: mode })}
          >
            {mode}
          </button>
        ))}
      </div>
      <p className="character-note">
        Auto shows the joystick when the main pointer is a finger. A touchscreen
        laptop stays on the keyboard until you choose Touch.
      </p>
      <label className="environment-auto">
        <input
          type="checkbox"
          checked={settings.showHud}
          onChange={(event) => patch({ showHud: event.target.checked })}
        />
        Show location and map
      </label>
      <label htmlFor="volume">
        Master volume {Math.round(settings.volume * 100)}
      </label>
      <input
        id="volume"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={settings.volume}
        onChange={(event) => patch({ volume: Number(event.target.value) })}
      />
      <p className="character-note">
        Footsteps, jump, and menu clicks only. Drag to zero for silence.
      </p>
      <p>Time of day</p>
      <div className="environment-presets">
        {PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            className={settings.preset === preset ? "selected" : ""}
            onClick={() =>
              patch({
                preset,
                minutes: PRESET_MINUTES[preset],
                automatic: false,
              })
            }
          >
            {preset}
          </button>
        ))}
      </div>
    </section>
  );
}
