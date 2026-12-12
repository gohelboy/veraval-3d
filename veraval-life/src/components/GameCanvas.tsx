import { useEffect, useRef, useState } from "react";
import { Game, initialHud, type GameHud } from "../game/Game.ts";
import type { InputManager } from "../game/InputManager.ts";
import type { PlayerProfile } from "../game/profile.ts";
import { saveSession, type PlaySession } from "../game/session.ts";
import {
  showTouchControls,
  type MapFilters,
  type WorldSettings,
} from "../game/settings.ts";
import type {
  MapArea,
  MapPlace,
  RoadPolyline,
} from "../game/WorldGenerator.ts";
import { CharacterScreen } from "./CharacterScreen.tsx";
import { GameHUD } from "./GameHUD.tsx";
import { LoadingScreen } from "./LoadingScreen.tsx";
import { PauseMenu } from "./PauseMenu.tsx";
import { SettingsPanel } from "./SettingsPanel.tsx";
import { TouchControls } from "./TouchControls.tsx";

type Overlay = "character" | "settings" | "leave" | null;

type GameCanvasProps = {
  profile: PlayerProfile;
  settings: WorldSettings;
  resumeAt: PlaySession | null;
  onSettings: (settings: WorldSettings) => void;
  onSaveProfile: (profile: PlayerProfile) => void;
  onResetProfile: () => void;
  onMainMenu: () => void;
  onGame: (game: Game | null) => void;
};

export function GameCanvas({
  profile,
  settings,
  resumeAt,
  onSettings,
  onSaveProfile,
  onResetProfile,
  onMainMenu,
  onGame,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const profileRef = useRef(profile);
  const settingsRef = useRef(settings);
  const resumeRef = useRef(resumeAt);
  const onGameRef = useRef(onGame);
  const onSessionRef = useRef(saveSession);
  const uiRef = useRef({
    mapOpen: false,
    pauseOpen: false,
    panel: null as Overlay,
  });
  const returnToPause = useRef(false);
  const [hud, setHud] = useState<GameHud>(() => initialHud(profile, settings));
  const [roads, setRoads] = useState<RoadPolyline[]>([]);
  const [areas, setAreas] = useState<MapArea[]>([]);
  const [places, setPlaces] = useState<MapPlace[]>([]);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [panel, setPanel] = useState<Overlay>(null);
  const [portrait, setPortrait] = useState(
    () => window.matchMedia("(orientation: portrait)").matches,
  );
  const [controls, setControls] = useState<InputManager | null>(null);
  const touch = showTouchControls(settings.controlMode);

  useEffect(() => {
    uiRef.current = { mapOpen, pauseOpen, panel };
  }, [mapOpen, panel, pauseOpen]);

  useEffect(() => {
    const media = window.matchMedia("(orientation: portrait)");
    const update = () => setPortrait(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Game(
      canvas,
      setHud,
      profileRef.current,
      settingsRef.current,
      resumeRef.current,
      (session) => onSessionRef.current(session),
    );
    const notify = onGameRef.current;
    gameRef.current = game;
    notify(game);
    game.setPauseHandler(() => {
      const ui = uiRef.current;
      if (ui.mapOpen || ui.panel) return;
      if (ui.pauseOpen) {
        uiRef.current = { ...ui, pauseOpen: false };
        setPauseOpen(false);
        game.setPaused(false);
      } else {
        uiRef.current = { ...ui, pauseOpen: true };
        setPauseOpen(true);
        game.setPaused(true);
      }
    });
    let active = true;
    game
      .start()
      .then(() => {
        if (!active) return;
        setRoads(game.roadLines);
        setAreas(game.areaLines);
        setPlaces(game.placeMarks);
        setControls(game.controls);
        game.controls?.setTouchUi(
          showTouchControls(settingsRef.current.controlMode),
        );
      })
      .catch((error: unknown) => {
        if (active) game.fail(error);
      });
    return () => {
      active = false;
      const session = game.captureSession();
      if (session) saveSession(session);
      game.dispose();
      gameRef.current = null;
      notify(null);
    };
  }, []);

  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;
    game.applyPresentation(settings);
    game.setClock(settings.minutes, settings.preset, settings.automatic);
    game.controls?.setTouchUi(touch);
  }, [settings, touch]);

  useEffect(() => {
    gameRef.current?.setPauseKeyEnabled(!mapOpen && panel === null);
  }, [mapOpen, panel]);

  const resume = () => {
    uiRef.current = { ...uiRef.current, pauseOpen: false, panel: null };
    setPauseOpen(false);
    setPanel(null);
    gameRef.current?.setPaused(false);
  };

  const openMap = (open: boolean) => {
    const game = gameRef.current;
    if (open) {
      returnToPause.current = pauseOpen;
      uiRef.current = { ...uiRef.current, mapOpen: true, pauseOpen: false };
      setPauseOpen(false);
      setMapOpen(true);
      game?.setPaused(true);
      return;
    }
    uiRef.current = {
      ...uiRef.current,
      mapOpen: false,
      pauseOpen: returnToPause.current,
    };
    setMapOpen(false);
    if (returnToPause.current) {
      returnToPause.current = false;
      setPauseOpen(true);
      return;
    }
    game?.setPaused(false);
  };

  return (
    <main className={`game-shell${touch ? " touch-play" : ""}`}>
      <canvas ref={canvasRef} />
      <LoadingScreen status={hud.status} error={hud.error} />
      {touch &&
      hud.status === "ready" &&
      !pauseOpen &&
      !mapOpen &&
      panel === null ? (
        <TouchControls controls={controls} />
      ) : null}
      <GameHUD
        hud={hud}
        roads={roads}
        areas={areas}
        places={places}
        filters={settings.map}
        touch={touch}
        portrait={portrait}
        showHud={settings.showHud}
        onPause={() => {
          uiRef.current = { ...uiRef.current, pauseOpen: true };
          setPauseOpen(true);
          gameRef.current?.setPaused(true);
        }}
        onLayer={(name, visible) => gameRef.current?.setLayer(name, visible)}
        onClock={(minutes, preset, automatic) =>
          onSettings({ ...settings, minutes, preset, automatic })
        }
        onFilters={(map: MapFilters) => onSettings({ ...settings, map })}
        mapOpen={mapOpen}
        onMap={openMap}
      />
      {pauseOpen && panel === null ? (
        <PauseMenu
          playerName={hud.playerName}
          onResume={resume}
          onMap={() => openMap(true)}
          onCharacter={() => setPanel("character")}
          onSettings={() => setPanel("settings")}
          onStreet={() => gameRef.current?.reset()}
          onMainMenu={() => setPanel("leave")}
        />
      ) : null}
      {panel === "character" ? (
        <CharacterScreen
          initial={profile}
          mode="edit"
          onSave={(next) => {
            onSaveProfile(next);
            void gameRef.current?.applyProfile(next);
            setPanel(null);
            setPauseOpen(true);
          }}
          onClose={() => {
            setPanel(null);
            setPauseOpen(true);
          }}
          onReset={onResetProfile}
        />
      ) : null}
      {panel === "settings" ? (
        <div className="pause-menu">
          <SettingsPanel
            settings={settings}
            onChange={onSettings}
            onClose={() => {
              setPanel(null);
              setPauseOpen(true);
            }}
          />
        </div>
      ) : null}
      {panel === "leave" ? (
        <div className="pause-menu">
          <div className="menu-card">
            <h2>Leave Veraval?</h2>
            <p>
              Your place on the street is saved. The city stays as you left it.
            </p>
            <div className="menu-nav">
              <button type="button" onClick={onMainMenu}>
                Main menu
              </button>
              <button type="button" onClick={() => setPanel(null)}>
                Keep playing
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
