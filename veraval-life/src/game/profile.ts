export type CharacterType = "boy" | "girl";

export type PlayerProfile = {
  profileVersion: 1;
  playerName: string;
  characterType: CharacterType;
  characterModelId: "quaternius-man" | "quaternius-woman-casual";
};

const KEY = "veraval-life-profile";
const MAX_NAME = 24;

export function characterModelId(
  type: CharacterType,
): PlayerProfile["characterModelId"] {
  return type === "girl" ? "quaternius-woman-casual" : "quaternius-man";
}

export function validateName(value: string): string | null {
  const name = value.trim();
  if (!name) return "Enter a name.";
  if (name.length > MAX_NAME) return `Use ${MAX_NAME} characters or fewer.`;
  return null;
}

export function loadProfile(): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (parsed.profileVersion !== 1) return null;
    if (parsed.characterType !== "boy" && parsed.characterType !== "girl")
      return null;
    if (validateName(parsed.playerName ?? "")) return null;
    return {
      profileVersion: 1,
      playerName: (parsed.playerName ?? "").trim(),
      characterType: parsed.characterType,
      characterModelId: characterModelId(parsed.characterType),
    };
  } catch {
    return null;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  localStorage.setItem(KEY, JSON.stringify(profile));
}

export function clearProfile(): void {
  localStorage.removeItem(KEY);
}
