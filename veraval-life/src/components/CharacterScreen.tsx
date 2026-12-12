import { useEffect, useState } from "react";
import { CharacterPreview } from "./CharacterPreview.tsx";
import { CityTitle } from "./CityTitle.tsx";
import {
  characterModelId,
  validateName,
  type CharacterType,
  type PlayerProfile,
} from "../game/profile.ts";

type CharacterScreenProps = {
  initial: PlayerProfile | null;
  mode: "create" | "welcome" | "edit";
  variant?: "page" | "panel";
  showPreview?: boolean;
  saveLabel?: string;
  onSave: (profile: PlayerProfile) => void;
  onContinue?: () => void;
  onReset?: () => void;
  onClose?: () => void;
  onKindChange?: (kind: CharacterType) => void;
};

export function CharacterScreen({
  initial,
  mode,
  variant = "page",
  showPreview = true,
  saveLabel,
  onSave,
  onContinue,
  onReset,
  onClose,
  onKindChange,
}: CharacterScreenProps) {
  const [kind, setKind] = useState<CharacterType>(
    initial?.characterType ?? "boy",
  );
  const [name, setName] = useState(initial?.playerName ?? "");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(mode !== "welcome");

  useEffect(() => {
    onKindChange?.(kind);
  }, [kind, onKindChange]);

  const save = () => {
    const problem = validateName(name);
    setError(problem);
    if (problem) return;
    onSave({
      profileVersion: 1,
      playerName: name.trim(),
      characterType: kind,
      characterModelId: characterModelId(kind),
    });
  };

  return (
    <section
      className={
        variant === "panel"
          ? "menu-card character-panel"
          : mode === "edit"
            ? "character-screen overlay"
            : "character-screen"
      }
    >
      <div className="panel-head">
        <p className="eyebrow">Veraval, Gujarat</p>
        {onClose ? (
          <button type="button" onClick={onClose}>
            Back
          </button>
        ) : null}
      </div>
      <CityTitle as="h1" size="panel" />
      <p className="character-lead">
        {editing
          ? "Create your character"
          : `Welcome back, ${initial?.playerName ?? ""}`}
      </p>
      <div className="character-layout">
        {showPreview ? <CharacterPreview kind={kind} /> : null}
        <div className="character-form">
          <div
            className="character-choices"
            role="group"
            aria-label="Character"
          >
            <button
              type="button"
              className={kind === "boy" ? "selected" : ""}
              onClick={() => setKind("boy")}
              disabled={!editing && mode === "welcome"}
            >
              Boy
            </button>
            <button
              type="button"
              className={kind === "girl" ? "selected" : ""}
              onClick={() => setKind("girl")}
              disabled={!editing && mode === "welcome"}
            >
              Girl
            </button>
          </div>
          <label htmlFor="player-name">Character name</label>
          <input
            id="player-name"
            type="text"
            value={name}
            maxLength={24}
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="done"
            disabled={!editing && mode === "welcome"}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && editing) save();
            }}
          />
          {error ? <p className="character-error">{error}</p> : null}
          <p className="character-note">
            {kind === "girl"
              ? "Woman Casual, a separate rigged model."
              : "Man, a separate rigged model."}
          </p>
          {editing ? (
            <button type="button" className="character-start" onClick={save}>
              {saveLabel ??
                (mode === "edit" ? "Save character" : "Enter Veraval")}
            </button>
          ) : (
            <div className="character-actions">
              <button
                type="button"
                className="character-start"
                onClick={onContinue}
              >
                Continue
              </button>
              <button type="button" onClick={() => setEditing(true)}>
                Change character
              </button>
              <button type="button" onClick={() => setEditing(true)}>
                Change name
              </button>
            </div>
          )}
          {onReset && initial ? (
            <button type="button" onClick={onReset}>
              Reset profile
            </button>
          ) : null}
          <p className="character-credit">
            Characters by Quaternius, public domain (CC0), stored locally.
          </p>
        </div>
      </div>
    </section>
  );
}
