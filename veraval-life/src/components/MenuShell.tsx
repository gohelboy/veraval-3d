import { useEffect, useRef, useState } from "react";
import { MenuScene } from "../game/MenuScene.ts";
import type { PlayerProfile } from "../game/profile.ts";
import { getSoundManager } from "../game/SoundManager.ts";
import type { WorldSettings } from "../game/settings.ts";
import { AboutPanel } from "./AboutPanel.tsx";
import { CharacterScreen } from "./CharacterScreen.tsx";
import { CityTitle } from "./CityTitle.tsx";
import { CreatorCredit } from "./CreatorCredit.tsx";
import { InstallActions } from "./InstallActions.tsx";
import { SettingsPanel } from "./SettingsPanel.tsx";

type MenuScreen = "menu" | "new" | "character" | "settings" | "about";

type MenuShellProps = {
  screen: MenuScreen;
  profile: PlayerProfile | null;
  settings: WorldSettings;
  onContinue: () => void;
  onNew: () => void;
  onCharacter: () => void;
  onSettings: () => void;
  onAbout: () => void;
  onClose: () => void;
  onSaveProfile: (profile: PlayerProfile) => void;
  onResetProfile: () => void;
  onSaveSettings: (settings: WorldSettings) => void;
};

export function MenuShell({
  screen,
  profile,
  settings,
  onContinue,
  onNew,
  onCharacter,
  onSettings,
  onAbout,
  onClose,
  onSaveProfile,
  onResetProfile,
  onSaveSettings,
}: MenuShellProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MenuScene | null>(null);
  const [error, setError] = useState<string | null>(null);
  const settingsRef = useRef(settings);
  const profileRef = useRef(profile);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const scene = new MenuScene(
      canvas,
      settingsRef.current.minutes,
      profileRef.current?.characterType ?? "boy",
    );
    sceneRef.current = scene;
    const sound = getSoundManager();
    sound.setVolume(settingsRef.current.volume);
    sound.setMode("menu");
    let active = true;
    scene.start().catch((reason: unknown) => {
      if (active)
        setError(
          reason instanceof Error
            ? reason.message
            : "The street could not be shown.",
        );
    });
    return () => {
      active = false;
      sound.setMode("off");
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setMinutes(settings.minutes);
    getSoundManager().setVolume(settings.volume);
  }, [settings.minutes, settings.volume]);

  const click = (action: () => void) => () => {
    getSoundManager().uiClick();
    action();
  };

  return (
    <main className="menu-shell">
      <canvas ref={canvasRef} />
      <div className="menu-scrim">
        {error ? <p className="menu-error">{error}</p> : null}
        {screen === "menu" ? (
          <div className="menu-copy">
            <p className="eyebrow">Veraval, Gujarat</p>
            <CityTitle />
            <p className="menu-tag">One mapped kilometre of the coast.</p>
            <nav className="menu-nav" aria-label="Main menu">
              <button
                type="button"
                onClick={click(onContinue)}
                disabled={!profile}
              >
                Continue
              </button>
              <button type="button" onClick={click(onNew)}>
                New Game
              </button>
              <button
                type="button"
                onClick={click(onCharacter)}
                disabled={!profile}
              >
                Character
              </button>
              <button type="button" onClick={click(onSettings)}>
                Settings
              </button>
              <button type="button" onClick={click(onAbout)}>
                About
              </button>
            </nav>
            <InstallActions />
            <p className="menu-player">
              {profile
                ? `Continue as ${profile.playerName}`
                : "Create a character to walk Veraval."}
            </p>
            <CreatorCredit />
          </div>
        ) : null}
        {screen === "new" || screen === "character" ? (
          <CharacterScreen
            initial={screen === "character" ? profile : null}
            mode={screen === "character" ? "edit" : "create"}
            variant="panel"
            showPreview={false}
            saveLabel={
              screen === "character" ? "Save character" : "Enter Veraval"
            }
            onSave={onSaveProfile}
            onClose={onClose}
            onReset={screen === "character" ? onResetProfile : undefined}
            onKindChange={(kind) => sceneRef.current?.setCharacter(kind)}
          />
        ) : null}
        {screen === "settings" ? (
          <SettingsPanel
            settings={settings}
            onChange={(next) => {
              getSoundManager().setVolume(next.volume);
              onSaveSettings(next);
            }}
            onClose={click(onClose)}
          />
        ) : null}
        {screen === "about" ? <AboutPanel onClose={click(onClose)} /> : null}
      </div>
    </main>
  );
}
