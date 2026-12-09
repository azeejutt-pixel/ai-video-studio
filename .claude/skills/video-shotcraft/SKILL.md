---
name: video-shotcraft
description: Create cinematic product videos and single motion shots with Remotion using the video-shotcraft library - real page captures, 100+ shot recipe cards (2.5D camera moves, fly-ins, spotlight cards, deck deals), the Ink Press promo template, beat sync and Freesound SFX. Use for product promos, launch or feature videos, reproducing the Ink Press template, building a named shot card into any video, or finding/aligning sound effects for an existing video or shot. 用真实页面、镜头卡与 Ink Press 模板制作产品宣传片。
---

# video-shotcraft (ai-video-studio wrapper)

Upstream: github.com/Vincentwei1021/video-shotcraft (Apache-2.0, by Vincentwei1021), pinned in `scripts/skills_setup.sh`.

1. **Get the library:** `bash scripts/skills_setup.sh deps shotcraft` (from the repo root): pinned checkout in
   `vendor/video-shotcraft/` plus the template's Remotion packages.
2. **Follow the upstream skill:** read `vendor/video-shotcraft/SKILL.md` in full and follow it. Every relative path it
   names (`references/…`, `template/…`, `assets/…`, `demos/…`, `gallery/…`) is under `vendor/video-shotcraft/`.
   It is written in Chinese; reply to the owner in English.
3. **Project rules that override upstream:**
   - Copy the template to `output/shotcraft/<name>/` and work there; never edit `vendor/` in place.
   - Headless cloud sessions can't reach remotion.media, so always pass the local browser (verified working):
     `npx remotion still src/index.ts AiflPromo out/f.png --frame=300 --concurrency=1 --gl=swangle --browser-executable=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`
     (same flags for `remotion render`). If that path is gone, use `ls /opt/pw-browsers` or `$REMOTION_BROWSER`.
   - Freesound is blocked from Claude cloud sessions (works on the GitHub Actions runner and on normal machines).
     In a cloud session use the bundled BGM in `assets/audio/bgm/` (check `assets/audio/ATTRIBUTION.md` before publishing) or this repo's `studio/audio.py` music and SFX.
   - Pixel-art effects: `node scripts/pixelfx_overlay.mjs <effect-id>` gives a transparent `overlay.webm`;
     put it in the project's `public/` and use `<OffthreadVideo src={staticFile("overlay.webm")} transparent />`.
   - The owner is on a phone: don't send them to the online gallery to pick shots. Choose cards yourself from
     `references/shots/`, tell them which ones you used, and send stills or the MP4 with SendUserFile.
   - Narration, if wanted: this repo's TTS (`.venv/bin/python -m studio voice "..."`, free). SFX come from Freesound
     (no API key; CC licences, keep the generated `FREESOUND-CREDITS.md`). No paid services without asking.
   - Skip the upstream "publish/upload-post" and JianYing (剪映) export steps unless the owner asks.
