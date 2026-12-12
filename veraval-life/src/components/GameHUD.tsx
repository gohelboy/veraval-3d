import { useState } from "react";
import {
  Clock,
  MapPin,
  Moon,
  Pause,
  Route,
  Sun,
  Sunrise,
  Sunset,
  User,
} from "lucide-react";
import type { GameHud } from "../game/Game.ts";
import type { MapFilters, TimePreset } from "../game/settings.ts";
import { formatClock, PRESET_MINUTES } from "../game/settings.ts";
import type {
  MapArea,
  MapPlace,
  RoadPolyline,
} from "../game/WorldGenerator.ts";
import { getSoundManager } from "../game/SoundManager.ts";
import { CreatorCredit } from "./CreatorCredit.tsx";
import { EnvironmentPanel } from "./EnvironmentPanel.tsx";
import { Minimap } from "./Minimap.tsx";
import { WorldMap } from "./WorldMap.tsx";

type GameHUDProps = {
  hud: GameHud;
  roads: RoadPolyline[];
  areas: MapArea[];
  places: MapPlace[];
  filters: MapFilters;
  touch: boolean;
  portrait: boolean;
  showHud: boolean;
  onPause: () => void;
  onLayer: (
    name:
      | "vegetation"
      | "props"
      | "markers"
      | "buildings"
      | "roads"
      | "landuse"
      | "footprints",
    visible: boolean,
  ) => void;
  onClock: (minutes: number, preset: TimePreset, automatic: boolean) => void;
  onFilters: (filters: MapFilters) => void;
  mapOpen: boolean;
  onMap: (open: boolean) => void;
};

const LABELS: Record<string, string> = {
  idle: "Idle",
  walking: "Walking",
  running: "Running",
  jumping: "Jumping",
};

const TIME_ICON = {
  dawn: Sunrise,
  day: Sun,
  evening: Sunset,
  dusk: Sunset,
  night: Moon,
  custom: Clock,
} as const;

export function GameHUD({
  hud,
  roads,
  areas,
  places,
  filters,
  touch,
  portrait,
  showHud,
  onPause,
  onLayer,
  onClock,
  onFilters,
  mapOpen,
  onMap,
}: GameHUDProps) {
  const [timeOpen, setTimeOpen] = useState(false);
  if (hud.status !== "ready") return null;
  const place = hud.areaName ?? hud.roadName ?? "Veraval";
  const kicker = hud.areaName ? "Place" : hud.roadName ? "Street" : "City";
  const TimeIcon = TIME_ICON[hud.preset];
  return (
    <div
      className={`hud${touch ? " hud-touch" : ""}${showHud ? "" : " hud-quiet"}`}
    >
      {touch ? null : <CreatorCredit highlighted />}
      {touch && !showHud ? <CreatorCredit /> : null}
      <button
        type="button"
        className="hud-pause"
        aria-label="Pause"
        onClick={() => {
          getSoundManager().uiClick();
          onPause();
        }}
      >
        <Pause size={18} aria-hidden />
        <span>Pause</span>
      </button>
      <header className="hud-top">
        <div className="hud-card">
          <section className="status-plate" aria-label="Player status">
            <p className="status-kicker">
              <MapPin size={14} strokeWidth={2.5} aria-hidden /> {kicker}
            </p>
            <h1>{place}</h1>
            <p className="status-city">Veraval, Gujarat</p>
            {hud.areaName && hud.roadName ? (
              <p className="status-road">
                <Route size={14} strokeWidth={2.5} aria-hidden /> {hud.roadName}
              </p>
            ) : null}
            <div className="status-chips">
              <p className="name-chip">
                <User size={14} strokeWidth={2.5} aria-hidden />{" "}
                {hud.playerName}
              </p>
              {touch ? (
                <p className="time-chip">
                  <TimeIcon size={14} strokeWidth={2.5} aria-hidden />
                  <span>{formatClock(hud.minutes)}</span>
                  <span className="time-preset">{hud.preset}</span>
                </p>
              ) : null}
            </div>
            {touch ? <CreatorCredit /> : null}
          </section>
          {touch && portrait ? (
            <p className="orientation-hint">
              Landscape gives you more room to move.
            </p>
          ) : null}
          {touch ? null : (
            <EnvironmentPanel
              minutes={hud.minutes}
              preset={hud.preset}
              automatic={hud.automatic}
              open={timeOpen}
              onToggle={() => setTimeOpen((open) => !open)}
              onPreset={(preset) =>
                onClock(PRESET_MINUTES[preset], preset, false)
              }
              onMinutes={(minutes) => onClock(minutes, "custom", false)}
              onAutomatic={(automatic) =>
                onClock(
                  hud.minutes,
                  automatic ? "custom" : hud.preset,
                  automatic,
                )
              }
            />
          )}
        </div>
      </header>

      <Minimap
        roads={roads}
        areas={areas}
        places={places}
        filters={filters}
        x={hud.x}
        z={hud.z}
        heading={hud.heading}
        onOpen={() => onMap(true)}
      />

      {mapOpen ? (
        <WorldMap
          roads={roads}
          areas={areas}
          places={places}
          filters={filters}
          x={hud.x}
          z={hud.z}
          heading={hud.heading}
          onFilters={onFilters}
          onClose={() => onMap(false)}
        />
      ) : null}

      <footer className="hud-bottom">
        <div>
          <p>
            {hud.latitude.toFixed(5)}, {hud.longitude.toFixed(5)}
          </p>
          <p>{LABELS[hud.movement] ?? hud.movement}</p>
          <p className="attribution">
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap contributors
            </a>
            <a
              href="https://docs.overturemaps.org/attribution/"
              target="_blank"
              rel="noreferrer"
            >
              © Overture Maps Foundation
            </a>
            <span>
              Google Open Buildings (CC BY 4.0). Microsoft Global ML Building
              Footprints via Overture.
            </span>
            <span>Characters by Quaternius (CC0).</span>
          </p>
        </div>
        {import.meta.env.DEV && hud.debug ? (
          <div className="debug-panel">
            <p>
              {hud.perf.fps.toFixed(0)} FPS · {hud.perf.frameMs.toFixed(1)} ms ·{" "}
              {hud.perf.drawCalls} draws · {hud.perf.triangles.toLocaleString()}{" "}
              tris
            </p>
            <p>
              {hud.preset} · {hud.sunLabel || "sun settling"} · dynamic lights{" "}
              {hud.dynamicLights}
            </p>
            <p>
              Lit windows {hud.litWindows} · streetlights {hud.streetlights} ·
              named roads {hud.labelledRoads} · places {hud.poiCount}
            </p>
            <p>
              Area {hud.areaName ?? "none"} · road {hud.roadName ?? "none"} ·{" "}
              {hud.latitude.toFixed(5)}, {hud.longitude.toFixed(5)}
            </p>
            <p className="report">
              Buildings — source {hud.report.sourceBuildings}, unique{" "}
              {hud.report.uniqueBuildings}, valid {hud.report.validBuildings},
              rendered {hud.report.renderedBuildings}, invalid{" "}
              {hud.report.invalidBuildings}, duplicates removed{" "}
              {hud.report.duplicatesRemoved}
            </p>
            <p className="report">
              Roads — source {hud.report.sourceRoads}, rendered{" "}
              {hud.report.renderedRoads}. {hud.report.areaNote}
            </p>
            <p>
              {hud.qualityLabel} · pixel ratio {hud.pixelRatio.toFixed(2)} ·
              buffer {hud.bufferWidth}×{hud.bufferHeight}
            </p>
            <p>
              {hud.inputMode} · pointers {hud.pointers} · chunks {hud.chunks}
            </p>
            <div className="debug-actions">
              {(["dawn", "day", "evening", "dusk", "night"] as const).map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      onClock(PRESET_MINUTES[preset], preset, false)
                    }
                  >
                    {preset}
                  </button>
                ),
              )}
            </div>
            <div className="debug-actions">
              <button
                type="button"
                onClick={() => onLayer("vegetation", false)}
              >
                Hide plants
              </button>
              <button type="button" onClick={() => onLayer("vegetation", true)}>
                Show plants
              </button>
              <button type="button" onClick={() => onLayer("props", false)}>
                Hide props
              </button>
              <button type="button" onClick={() => onLayer("props", true)}>
                Show props
              </button>
              <button type="button" onClick={() => onLayer("footprints", true)}>
                Footprints
              </button>
              <button
                type="button"
                onClick={() => onLayer("footprints", false)}
              >
                Hide footprints
              </button>
              <button type="button" onClick={() => onLayer("buildings", false)}>
                Hide buildings
              </button>
              <button type="button" onClick={() => onLayer("buildings", true)}>
                Show buildings
              </button>
              <button type="button" onClick={() => onLayer("roads", false)}>
                Hide roads
              </button>
              <button type="button" onClick={() => onLayer("roads", true)}>
                Show roads
              </button>
              <button type="button" onClick={() => onLayer("landuse", false)}>
                Hide land use
              </button>
              <button type="button" onClick={() => onLayer("landuse", true)}>
                Show land use
              </button>
            </div>
          </div>
        ) : null}
        <ul className="controls">
          <li>WASD move</li>
          <li>Shift run</li>
          <li>Space jump</li>
          <li>Hold right mouse to look</li>
          <li>Wheel zoom</li>
          <li>Esc pause</li>
          {import.meta.env.DEV ? <li>F3 debug</li> : null}
        </ul>
      </footer>
    </div>
  );
}
