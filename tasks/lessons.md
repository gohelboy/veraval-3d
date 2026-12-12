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
