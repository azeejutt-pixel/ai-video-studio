# AI Video Studio

Topic in, finished narrated and animated 1080p MP4 out. The owner works **only from an Android phone**
(Claude app / claude.ai/code). Never ask them to run commands, use a laptop, or move files between apps:
do it yourself and send the result with SendUserFile.

When the user gives a topic and asks for a video, follow `.claude/skills/make-video/SKILL.md`.

Three add-on skills (see `SKILLS_SETUP.md`); use them only when the request fits, otherwise `make-video` stays the default:
- `lemo-opuscar`: a film in one of ~99 art styles (watercolor, ukiyo-e, neon tubes, Swiss motion...), all made in code.
- `video-shotcraft`: cinematic product / app promo videos with Remotion shot cards and the Ink Press template.
- `pixelfx`: pixel-art effects (fire, portals, explosions, pickups); `node scripts/pixelfx_overlay.mjs <id>` makes a
  transparent overlay video for any of the pipelines.
Their libraries download into `vendor/` (git-ignored): `bash scripts/skills_setup.sh deps [lemo|pixelfx|shotcraft]`.

## Layout
- `studio/` Python pipeline: `textchunk.py` (long-script chunking), `tts.py` (Qwen3-TTS local / remote GPU /
  HF Space, Kokoro fallback), `voice.py` (narration -> WAV/MP3 + timing manifest), `audio.py` (music, SFX,
  ducking, export), `pipeline.py` (timeline, captions, mix, Remotion render, FFmpeg mux).
- `remotion/` React/Remotion composition (`src/Scenes.tsx` holds the 9 scene layouts).
- `mcp_server.py` stdlib MCP server (`.mcp.json`): generate_voice, produce_video, verify_video, cloud_voice, studio_options.
- `.github/workflows/cloud-job.yml` runs jobs on GitHub's runner (has Hugging Face access -> real Qwen3-TTS).
- `scripts/setup.sh` installs everything (idempotent). `scripts/cloud.py` sends a job to the runner and pulls results.
- `voices/` the owner's reference recording for cloning (`me.wav` + exact transcript `me.txt`).

## Commands
- Setup: `bash scripts/setup.sh`
- Video: `.venv/bin/python -m studio make jobs/<job>.json`
- Voice only: `.venv/bin/python -m studio voice "text"`
- Verify: `.venv/bin/python -m studio verify output/<slug>/video.mp4`

## Rules
- Report the voice engine actually used (`engine` in the result). Kokoro is a fallback, not Qwen3.
- No paid APIs, GPUs, or subscriptions without the owner's explicit OK.
- `output/`, `models/`, `.venv/` are not committed. Cloud sessions are temporary: deliver files before ending.
