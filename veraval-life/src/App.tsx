import { lazy, Suspense, useState } from "react";
import { LoadingScreen } from "./components/LoadingScreen.tsx";
import { MenuShell } from "./components/MenuShell.tsx";
import {
  clearProfile,
  loadProfile,
  saveProfile,
  type PlayerProfile,
} from "./game/profile.ts";
import { clearSession, loadSession } from "./game/session.ts";
import {
  loadSettings,
  saveSettings,
  type WorldSettings,
} from "./game/settings.ts";

const GameCanvas = lazy(() =>
  import("./components/GameCanvas.tsx").then((module) => ({
    default: module.GameCanvas,
  })),
);

type Screen = "menu" | "new" | "character" | "settings" | "about" | "play";

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile | null>(() =>
    loadProfile(),
  );
  const [settings, setSettings] = useState<WorldSettings>(() => loadSettings());
  const [screen, setScreen] = useState<Screen>("menu");
  const [confirmNew, setConfirmNew] = useState(false);
  const [resume, setResume] = useState(true);

  const updateSettings = (next: WorldSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const resetProfile = () => {
    clearProfile();
    clearSession();
    setProfile(null);
    setScreen("menu");
  };

  const startNew = (next: PlayerProfile) => {
    clearSession();
    saveProfile(next);
    setProfile(next);
    setResume(false);
    setConfirmNew(false);
    setScreen("play");
  };

  return (
    <>
      {screen === "play" && profile ? (
        <Suspense
          fallback={
            <main className="game-shell">
              <LoadingScreen status="loading" error={null} />
            </main>
          }
        >
          <GameCanvas
            profile={profile}
            settings={settings}
            resumeAt={resume ? loadSession() : null}
            onSettings={updateSettings}
            onSaveProfile={(next) => {
              saveProfile(next);
              setProfile(next);
            }}
            onResetProfile={resetProfile}
            onMainMenu={() => setScreen("menu")}
            onGame={() => {}}
          />
        </Suspense>
      ) : (
        <MenuShell
          screen={screen === "play" ? "menu" : screen}
          profile={profile}
          settings={settings}
          onContinue={() => {
            setResume(true);
            setScreen("play");
          }}
          onNew={() => {
            if (profile) setConfirmNew(true);
            else setScreen("new");
          }}
          onCharacter={() => setScreen("character")}
          onSettings={() => setScreen("settings")}
          onAbout={() => setScreen("about")}
          onClose={() => setScreen("menu")}
          onSaveProfile={(next) => {
            if (screen === "new") startNew(next);
            else {
              saveProfile(next);
              setProfile(next);
              setScreen("menu");
            }
          }}
          onResetProfile={resetProfile}
          onSaveSettings={(next) => {
            updateSettings(next);
          }}
        />
      )}
      {confirmNew && profile ? (
        <div className="pause-menu">
          <div className="menu-card">
            <h2>Start a new game?</h2>
            <p>
              This replaces {profile.playerName} and begins again on the street.
            </p>
            <div className="menu-nav">
              <button
                type="button"
                onClick={() => {
                  setConfirmNew(false);
                  setScreen("new");
                }}
              >
                New character
              </button>
              <button type="button" onClick={() => setConfirmNew(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
