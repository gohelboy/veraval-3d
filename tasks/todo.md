# Task

## Objective

Add soft, lifelike ambient and movement sound to Veraval City without shipping sample packs, and without harsh or inaudible levels.

## Understanding

- Settings already store `volume` (0–1). The settings panel said sound was not wired yet.
- The city is a coastal Veraval walk: idle, walk, run, jump, parks, water, day/night.
- Browser audio needs a user gesture before `AudioContext` can start.
- Prefer procedural Web Audio so we keep the bundle small and avoid copyrighted assets.

## Relevant Files

- `veraval-life/src/game/SoundManager.ts` (new)
- `veraval-life/src/game/Game.ts`
- `veraval-life/src/game/PlayerController.ts`
- `veraval-life/src/components/MenuShell.tsx`
- `veraval-life/src/components/PauseMenu.tsx`
- `veraval-life/src/components/SettingsPanel.tsx`

## Root Cause / Requirements

Players explore a quiet empty city. Soft coastal room tone, footsteps, and soft UI feedback make it feel alive. Sounds must stay clearly audible at default volume but never piercing, loop-clicky, or loud.

## Plan

- [x] Add a `SoundManager` with master gain, coastal ambience, day birds bed, water/park beds, footsteps, jump/land, and UI click
- [x] Drive it from the game tick (movement, clock, place, pause, volume)
- [x] Unlock audio on first pointer/key gesture; soft menu ambience + UI clicks
- [x] Update the settings volume note
- [x] Typecheck, lint, and check in the browser

## Verification

- [x] `npx tsc -b` and `npx oxlint src` pass
- [x] Settings volume copy updated; slider still present
- [x] Pause menu and settings open without errors after sound wiring
- [ ] Ear check on a real device (agent browser cannot judge loudness)

## Review

### Changes
- Procedural `SoundManager` uses warm sine/triangle pads (no noise beds): coastal drone, water/park/evening pads, soft tonal footsteps, jump/land, rare sparkle notes, menu/pause clicks.
- Game loop feeds movement, park/water proximity, night amount, pause, and master volume.
- Menu starts the same cozy pad bed; master volume ducks everything, including silence at 0.

### Verification
- Typecheck and oxlint passed in `veraval-life`.
- Browser at http://localhost:5173/ loaded the city, opened pause and settings; volume help text shows the new copy. Loudness is for the player to judge locally.

### Remaining Limitations
- Sounds are synthesised, not field recordings, so they feel gentle rather than photoreal.
- Audio starts only after the first click or key press (browser policy).

### Risks
- Very quiet headphone setups may want the master volume near 100; laptop speakers may want it lower. The slider covers both.
