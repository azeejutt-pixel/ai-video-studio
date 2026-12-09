---
name: pixelfx
description: Make pixel art effects and sprite animations in code with the pixelfx library, which has 244 ready-made ones (fire, explosions, water, ice, lightning, sci-fi, melee, impacts, projectiles, spawn and death, arcane, holy, shadow, status, nature, weather, UI, pickups, transitions, critters) to recolor, export as sprite sheets, GIF/MP4 or transparent overlays, or remix, plus a draft, render, look, refine loop for new ones. Use when someone wants pixel art VFX, sprite animations or sheets, game juice, a specific effect ("a frost nova", "a coin pickup sparkle"), or a pixel effect/overlay for a video.
license: MIT
compatibility: Node 18 or newer. ffmpeg is optional (GIF and MP4 previews).
---

# pixelfx (ai-video-studio wrapper)

Upstream: github.com/patch-gg/pixelfx (MIT, by Patch), pinned in `scripts/skills_setup.sh`.

1. **Get the library:** `bash scripts/skills_setup.sh fetch pixelfx` (from the repo root). It puts a pinned checkout
   in `vendor/pixelfx/`. No packages are needed: the tools use plain Node.
2. **Follow the upstream skill:** read `vendor/pixelfx/skills/pixelfx/SKILL.md` in full and do what it says.
   Its "pixelfx checkout" is `vendor/pixelfx`: run its tools from there (`cd vendor/pixelfx && node tools/render.mjs fire/torch`).
   Look at every contact sheet you render with the Read tool before choosing or changing an effect.
3. **Using effects in this project's videos:** render the effect, then turn its frames into a video overlay:
   - `node tools/render.mjs <id> --sheet` gives a transparent sprite sheet + JSON (fps, frame size, pivot).
   - For a Remotion scene (`remotion/` here, or a video-shotcraft / Lemo-Opuscar project), import the effect's
     JS directly and draw it into a `<canvas>` per frame (`fx.update(1/fps)` per video frame, `image-rendering: pixelated`),
     or play the sprite sheet frame by frame. Scale by whole numbers only (e.g. 320x180 → ×6 = 1920x1080).
   - New effects go in `vendor/pixelfx/src/fx/<category>/<name>.js` while drafting; copy finished ones into the video
     project that uses them so nothing depends on `vendor/` at render time.
4. Deliver previews (contact PNG, GIF or MP4) to the owner with SendUserFile; they are on a phone.
