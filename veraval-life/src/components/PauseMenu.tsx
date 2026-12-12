import { CityTitle } from './CityTitle.tsx'

type PauseMenuProps = {
  playerName: string
  onResume: () => void
  onMap: () => void
  onCharacter: () => void
  onSettings: () => void
  onStreet: () => void
  onMainMenu: () => void
}

export function PauseMenu({ playerName, onResume, onMap, onCharacter, onSettings, onStreet, onMainMenu }: PauseMenuProps) {
  return (
    <div className="pause-menu">
      <div className="menu-card">
        <p className="eyebrow">Paused</p>
        <CityTitle as="h2" size="panel" />
        <p className="player-name">{playerName}</p>
        <div className="menu-nav">
          <button type="button" onClick={onResume}>Resume</button>
          <button type="button" onClick={onMap}>Map</button>
          <button type="button" onClick={onCharacter}>Character</button>
          <button type="button" onClick={onSettings}>Settings</button>
          <button type="button" onClick={onStreet}>Back to the street</button>
          <button type="button" onClick={onMainMenu}>Main menu</button>
        </div>
      </div>
    </div>
  )
}
