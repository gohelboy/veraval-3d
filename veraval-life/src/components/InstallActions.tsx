import { useEffect, useState } from "react";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function runningInstalled(): boolean {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches;
  const iosStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || iosStandalone;
}

function iosBrowser(): boolean {
  const agent = navigator.userAgent;
  const iphone = /iPhone|iPad|iPod/i.test(agent);
  const ipadDesktop =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return (iphone || ipadDesktop) && !runningInstalled();
}

export function InstallActions() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(runningInstalled);
  const [hint, setHint] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(
    () => document.fullscreenElement != null,
  );
  const canFullscreen =
    typeof document.documentElement.requestFullscreen === "function";

  useEffect(() => {
    const onFullscreen = () =>
      setFullscreen(document.fullscreenElement != null);
    const onInstallPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
      setHint(null);
    };
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("beforeinstallprompt", onInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = () => {
    if (prompt) {
      const pending = prompt;
      setPrompt(null);
      void pending
        .prompt()
        .then(() => pending.userChoice)
        .then((choice) => {
          if (choice.outcome === "dismissed") setHint(null);
        });
      return;
    }
    if (iosBrowser()) setHint("In Safari, tap Share, then Add to Home Screen.");
  };

  const toggleFullscreen = () => {
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    void action.catch(() => setHint("This browser kept the window."));
  };

  const showInstall = !installed && (prompt != null || iosBrowser());
  if (!showInstall && !canFullscreen && !hint) return null;

  return (
    <div className="install-actions">
      {showInstall ? (
        <button type="button" onClick={install}>
          Install
        </button>
      ) : null}
      {canFullscreen ? (
        <button type="button" onClick={toggleFullscreen}>
          {fullscreen ? "Window" : "Full screen"}
        </button>
      ) : null}
      {hint ? <p className="menu-player">{hint}</p> : null}
    </div>
  );
}
