# Add-on skills: Lemo-Opuscar, pixelfx, video-shotcraft

Three open-source Claude Code skills added next to this project's own `make-video` skill. You use them by
talking to Claude in a session on this repo; Claude does the setup itself.

| Skill | Official source (verified) | Licence | What it makes |
|---|---|---|---|
| `lemo-opuscar` | [lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar) | Code MIT, guides CC BY-NC 4.0 (films you make are yours, commercial use included) | Short films in ~99 art styles, drawn, animated, scored and mixed entirely in code |
| `pixelfx` | [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) | MIT | 244 pixel-art effects (fire, ice, explosions, portals, pickups, weather, UI) as code; sprite sheets, GIF/MP4, overlays |
| `video-shotcraft` | [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) | Apache-2.0 | Cinematic product / app promo videos in Remotion: 100+ shot recipe cards, the Ink Press template, beat sync, SFX |

All three are free. None needs an API key, a paid service or a GPU.

## How they are installed

- `.claude/skills/<name>/SKILL.md` is committed, so every new Claude Code session on this repo discovers the skills.
  - `lemo-opuscar/` is the upstream skill folder unchanged, plus a short "ai-video-studio notes" block at the top.
  - `pixelfx/` and `video-shotcraft/` are small wrappers that point Claude at the upstream `SKILL.md` inside `vendor/`
    and add this project's rules (phone delivery, no paid services, headless rendering flags).
- `scripts/skills_setup.sh` downloads the libraries into `vendor/` (git-ignored, ~200 MB in total), so the repo stays small:
  pixelfx and video-shotcraft are pinned to the commits that were tested; Lemo-Opuscar's own script keeps its library on upstream `main`.
  It also fetches a free static **ffmpeg 8.1 + ffprobe** into `vendor/ffmpeg7/` because Lemo-Opuscar needs ffmpeg 7+ and
  Ubuntu 24.04 ships 6.1. The system ffmpeg that `make-video` uses is not touched.
- `scripts/pixelfx_overlay.mjs` is the bridge between pixelfx and the video pipelines (see below).
- Nothing in `studio/`, `remotion/`, `jobs/`, the MCP server or the GitHub workflow was changed.

Setup commands (Claude runs these; cloud sessions are temporary, so it re-runs them in a new session, ~30 s):

```
bash scripts/skills_setup.sh deps            # all three + their packages
bash scripts/skills_setup.sh deps lemo       # or one: lemo | pixelfx | shotcraft
bash scripts/skills_setup.sh check           # what is installed
```

## What each skill does and how to ask for it

Skills load automatically when your request matches; you can also name them (`/lemo-opuscar`, `/pixelfx`,
`/video-shotcraft`).

### Lemo-Opuscar (styled films)
Pick a style (watercolor, ukiyo-e, impasto oil, neon tubes, Swiss motion, 1920s newsreel, blueprint, pixel RPG, LiDAR survey,
satellite briefing, teardown...) and Claude directs and builds a film in it: story, frame-by-frame canvas/WebGL animation,
score from free sample libraries, narration, mix. Full list: `vendor/lemo-opuscar/styles/README.md` (ask Claude to list them).

- "Make a 45-second film in the watercolor style about how a cotton plant becomes a T-shirt."
- "Which Lemo styles would suit a video about the history of Karachi? Suggest three and make the best one."
- "Make a 30-second Swiss Motion film that explains our five safety rules, no narration, just music."

### pixelfx (pixel-art effects)
- "Show me pixel fire effects and pick one for a campfire scene." (Claude sends contact sheets to look at.)
- "Make a blue frost nova effect and give me it as a GIF."
- "Add a coin-pickup sparkle overlay to the outro of my last video."
- Bridge: `node scripts/pixelfx_overlay.mjs <effect-id> [--scale 6] [--loops 3] [--opts '{"palette":[...]}']` writes
  `output/fx/<id>/overlay.webm` (VP9 with alpha), `overlay.mov` (ProRes 4444 with alpha, for CapCut/Premiere/DaVinci),
  `frames/*.png` and `overlay.json` (fps, size, pivot).

### video-shotcraft (product promos and single shots)
- "Make a 30-second promo video for our Fabric Finder web app using the Ink Press template."
- "Make a cinematic feature video for this webpage: <url>. Choose the shots yourself."
- "Use the deck-deal-flyin and spotlight-hero-card shot cards to show these three product screenshots." (attach them)
- "Find sound effects that fit the whoosh at 0:04 in this video."

## Using all three together

```
idea ─┬─ explainer / narrated topic ──────► make-video (Qwen3/Kokoro voice, 9 scene layouts)
      ├─ a named art style or "cinematic film" ► lemo-opuscar
      └─ product / app / website promo ───────► video-shotcraft
                         ▲
   pixelfx effects ──────┘  scripts/pixelfx_overlay.mjs → transparent overlay.webm / frames, usable by all three
   narration for any of them: .venv/bin/python -m studio voice "..." (free; your cloned voice via the GitHub runner)
```

Example combined prompts:
- "Make a 60-second ukiyo-e style film about a samurai's last stand, narrated in my own voice, with a pixel lightning
  strike at the climax." (Lemo-Opuscar film, narration from this repo's Qwen3 voice clone, pixelfx overlay.)
- "Make a promo for our new app with video-shotcraft, and add a pixelfx level-up burst on the final logo."
- "Make my usual explainer about volcanoes, but add a pixel explosion overlay on the eruption scene."

## Dependencies

| | Lemo-Opuscar | pixelfx | video-shotcraft |
|---|---|---|---|
| Node | 20+ (have 22) | 18+ | yes (Remotion 4.0.484 in its own `template/`) |
| ffmpeg | **7+ and ffprobe** (vendored 8.1) | optional, GIF/MP4 only | yes, with ffprobe |
| Python | 3.11+ venv in `vendor/lemo-opuscar/.venv` (numpy, scipy, soundfile, pillow...) | no | optional (`uv`, beat analysis) |
| Browser | Playwright chrome-headless-shell (installed by its setup) | no | local chrome-headless-shell (`/opt/pw-browsers/...`) |
| Optional tiers | `deps voice` (Kokoro offline TTS, Whisper check), `deps music` (numba) | | puppeteer for page capture (auto-installed) |

## Limitations (tested 2026-12-09 in a Claude cloud session)

- **Verified working here:** pixelfx renders (all 244 effects pass its own check), sprite sheets, GIFs, the overlay bridge
  (transparent WebM/MOV, composited test frame checked); video-shotcraft template stills at 1080p; Lemo-Opuscar stills and a full
  44-second demo video render (Swiss Motion).
- **Network blocks in Claude cloud sessions:** Freesound (video-shotcraft SFX search), Google Fonts (some Lemo styles' Chinese
  font subsets) and remotion.media (Remotion's browser download; the wrappers pass a local browser instead) are not reachable.
  They work on the GitHub Actions runner or a normal computer. In a cloud session Claude uses bundled BGM, this repo's music/SFX,
  and fonts from GitHub.
- **No GPU here:** WebGL renders in software. 2D styles are fast (the 44 s demo took 18 s at 960x540); heavy 3D styles
  (CRT, lidar, glass) will be slow, roughly 30-60 minutes per film including Claude's directing time.
- **Three Lemo styles need an image generator** (Manga Panels, Text Flash Cuts, Comic History Cartoon, marked ✦). Not set up,
  because the options are paid; Claude will ask before using one.
- **Lemo narration:** its Chinese voice uses edge-tts (an online Microsoft service, free but not offline). For English use
  Lemo's Kokoro tier or this repo's Qwen3/Kokoro voice.
- **video-shotcraft's SKILL.md is in Chinese** (Claude reads it fine and replies in English). Its "publish" and JianYing export
  steps are skipped unless you ask.
- **Licences to keep in mind:** films and videos you make are yours. Lemo's guide text is CC BY-NC (you may use it to make
  commercial films, not resell the guides). Freesound sounds and bundled BGM carry their own licences; keep the credits files.
- Skills appear in new sessions only; a session that was already open before they were added won't list them.
