## Lesson

### What went wrong
A small directional-light shadow box turned building walls pure black once the player left the box, even though the materials were light.

### Why it happened
Meshes with `receiveShadow` were lit only inside a ±42 m shadow frustum. Faces outside that frustum were treated as fully shadowed.

### Prevention
Keep the shadow camera large enough to cover the visible street, and add a hemisphere light so faces outside the shadow map stay readable.

## Lesson

### What went wrong
The street the player was standing on kept the name of the spawn road after the character had walked into Nagarpalika Garden.

### Why it happened
When no named road was within 35 m, the HUD fell back to the spawn street instead of the place the player was actually in.

### Prevention
Prefer a named area the player is inside, then a nearby named road, and use a neutral place name when neither applies.

## Lesson

### What went wrong
The automatic clock advanced in the environment, but the on-screen time stayed frozen until the player moved.

### Why it happened
The frame loop wrote the new minute onto the HUD object and never published it. The HUD only re-rendered when position, heading, or movement changed.

### Prevention
Any HUD field that can change while the player stands still, including the clock, has to publish on that change.

## Lesson

### What went wrong
The phone map panel grew to about 810px on a 390px screen, so the map and its filter chips ran off the right edge.

### Why it happened
The panel is a grid item. Its default minimum size is the content width. A single row of filter chips refused to shrink, and the panel grew to fit them.

### Prevention
On a small screen, give the map panel `min-width: 0`, `max-width: 100%`, and `overflow: hidden`, and let the chip row scroll inside that width.

## Lesson

### What went wrong
Coastal ambience used filtered brown/white noise beds. Players heard it as annoying hiss, not atmosphere.

### Why it happened
Noise beds read as static on speakers and headphones, even when heavily filtered and quiet.

### Prevention
For cozy city ambience, prefer warm sine/triangle pads with slow pitch sway. Keep noise out of the ambient bed; use soft tonal thumps for footsteps.

## Lesson

### What went wrong
Constant background pads (and earlier noise beds) irritated the player even after switching to “cozy” tones.

### Why it happened
Any always-on ambient bed stays in the ear while walking Veraval. Soft still means continuous.

### Prevention
Default to no background music or ambient loop. Keep only short action sounds (footsteps, jump, UI). Add ambience later only behind an explicit opt-in.
