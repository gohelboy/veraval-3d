import { getSoundManager } from "../game/SoundManager.ts";
import { CityTitle } from "./CityTitle.tsx";
import { InstallActions } from "./InstallActions.tsx";

type PauseMenuProps = {
  playerName: string;
  onResume: () => void;
  onMap: () => void;
  onCharacter: () => void;
  onSettings: () => void;
  onStreet: () => void;
  onMainMenu: () => void;
};

export function PauseMenu({
  playerName,
  onResume,
  onMap,
  onCharacter,
  onSettings,
  onStreet,
  onMainMenu,
}: PauseMenuProps) {
  const click = (action: () => void) => () => {
    getSoundManager().uiClick();
    action();
  };

  return (
    <div className="pause-menu">
      <div className="menu-card">
        <p className="eyebrow">Paused</p>
        <CityTitle as="h2" size="panel" />
        <p className="player-name">{playerName}</p>
        <div className="menu-nav">
          <button type="button" onClick={click(onResume)}>
            Resume
          </button>
          <button type="button" onClick={click(onMap)}>
            Map
          </button>
          <button type="button" onClick={click(onCharacter)}>
            Character
          </button>
          <button type="button" onClick={click(onSettings)}>
            Settings
          </button>
          <button type="button" onClick={click(onStreet)}>
            Back to the street
          </button>
          <button type="button" onClick={click(onMainMenu)}>
            Main menu
          </button>
        </div>
        <InstallActions />
      </div>
    </div>
  );
}
