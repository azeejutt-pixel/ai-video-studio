---
name: make-video
description: Produce a finished narrated, animated 1080p MP4 from a topic. Use when the user gives a topic or script and asks for a video, explainer, short, or voice-over.
---

# Make a video from a topic

The user is on an Android phone. They cannot move files between apps, so you do every step
and hand them the finished file.

1. **Set up (first use in a session):** `bash scripts/setup.sh` (idempotent, ~1-3 min the first time).
2. **Write the script.** Turn the topic into a job file `jobs/<slug>.json` (schema: `jobs/example.json`,
   or call the `studio_options` MCP tool):
   - 6-10 scenes, 60-120 s total (~150 spoken words per minute). Scene 1 `title`, last scene `outro`.
   - Narration: conversational, spoken English, short sentences, no lists/markdown/emoji. Write numbers
     the way they should be spoken ("five kilometres", "twenty twenty-four").
   - Vary visuals: `steps`, `stat`, `bullets`, `chart`, `compare`, `icons`, `quote`. On-screen text is
     short (≤ 5 words per item) and must match what the narration says in that scene.
   - Only state facts you are confident are true; if the topic needs current data, research it first.
   - Pick `theme` (midnight, sunset, ocean, forest, mono) and `music.mood` to suit the topic.
   - Voice: if `voices/me.wav` and `voices/me.txt` exist and the user wants their own voice, set
     `"voice": {"engine": "auto", "reference": "voices/me.wav", "reference_text": "<contents of me.txt>"}`.
3. **Produce.** Call the `produce_video` MCP tool with the job (or run
   `.venv/bin/python -m studio make jobs/<slug>.json`). It prints which voice engine it used.
   - If Hugging Face is unreachable here, the engine falls back to Kokoro. When the user wants Qwen3-TTS
     or their cloned voice, use `cloud_voice` (or `python3 scripts/cloud.py jobs/<slug>.json --mode voice`)
     to generate the narration on the GitHub Actions runner, then render here with
     `.venv/bin/python -m studio make jobs/<slug>.json --narration-from output/cloud-<id>`.
4. **Verify.** The result includes `verify.ok`; it must be true (1920x1080, H.264, audio present,
   A/V lengths match). Render a still or two (`node remotion/render.mjs output/<slug>/props.json x --still <frame> /tmp/f.png`)
   and look at them if you changed layouts.
5. **Deliver.** Send `output/<slug>/video.mp4` to the user with SendUserFile (also offer
   `narration.mp3`, `subtitles.srt`). Tell them which voice engine was used. Never claim Qwen3-TTS
   was used if the result says `kokoro`.

Never introduce a paid API or GPU without asking first (see README "Costs").

**Add-ons (optional).** A pixel-art effect can sit on top of any scene: `node scripts/pixelfx_overlay.mjs <effect-id>`
(after `bash scripts/skills_setup.sh fetch pixelfx`) gives a transparent `overlay.webm`. If the user asks for a named
art style use the `lemo-opuscar` skill instead; for a product or app promo use `video-shotcraft` (see `SKILLS_SETUP.md`).
