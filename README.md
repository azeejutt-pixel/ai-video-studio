# AI Video Studio (phone-operated)

Type a topic to Claude on your Android phone and get back a finished **1080p MP4**: a script written by
Claude, a natural voice-over, animated scenes, word-highlighted subtitles, transitions, sound effects
and background music, all synchronised automatically. No laptop is needed.

```
Phone (Claude app → Claude Code)                 GitHub (free)
 "Make a 90 s video about X"                      ┌──────────────────────────────┐
        │                                         │ Actions runner (open internet)│
        ▼                                         │  Qwen3-TTS (CPU) + render     │
 Claude cloud session ── MCP tools ──┐            └──────────▲───────────────────┘
   1 writes script (jobs/x.json)     │  cloud_voice (git push │ / pull results)
   2 narration: Qwen3-TTS / Kokoro ◄─┘───────────────────────┘
   3 Remotion animation + captions
   4 music + SFX mix, FFmpeg mux → video.mp4  ──► sent to your phone
```

## Use it from your phone

1. Open **claude.ai/code** (or the Claude app → Code) and start a session on this repository.
2. Say: *"Make a video about how volcanoes work, upbeat, about 90 seconds."*
3. Claude runs `/make-video`: it writes the script, generates the voice, renders, verifies the
   MP4 and sends it to you. Tap to play or save.

**Without Claude:** GitHub → this repo → *Actions* → *cloud-job* → *Run workflow*. Pick a job file or
type a quick script (`Title || first narration || second narration ...`). When the run finishes, the MP4,
MP3 and WAV appear under *Releases* and can be played on the phone.

## Your own voice (cloning)

Record 10-15 seconds of clean speech on your phone (quiet room, phone ~20 cm away), then on GitHub
(phone browser) use *Add file → Upload files* to put it in `voices/` as `me.wav` (or `me.m4a`; Claude
can convert it). Also create `voices/me.txt` with the **exact words** you said. Then ask
*"use my voice"*. Cloning uses Qwen3-TTS (Base model). One clone prompt is built once and reused for every
chunk, so the voice stays consistent. ⚠️ In a **public** repo your recording is public, and anyone could clone
your voice. Keep the repo **private** if you upload it.

## Voice engines

| Engine | Where it runs | Cost | Cloning | Notes |
|---|---|---|---|---|
| `qwen3` | GitHub Actions runner (CPU) or any session that can reach Hugging Face | Free | ✅ | Primary. **Verified**: a 44 s video took ~6 min on the runner, render included. 0.6B by default (`model_size: "1.7B"` for best quality, slower) |
| `qwen3-space` | Hugging Face ZeroGPU Space | Free, daily GPU quota | ✅ | Set `HF_TOKEN` secret for a bigger quota. Endpoint auto-discovered |
| `qwen3-remote` | Your own GPU endpoint (`cloud/modal_qwen3_tts.py`) | **Paid beyond free credits** | ✅ | Fastest. Not deployed; only if you choose to |
| `kokoro` | Anywhere (CPU, ~4× faster than real time) | Free | ❌ | Fallback when Hugging Face is blocked. Apache-2.0 |

`auto` picks: `qwen3-remote` if `QWEN_TTS_ENDPOINT` is set → `qwen3` if Hugging Face is reachable → `kokoro`.

Quality control: autoregressive TTS sometimes "runs away" into babble. Every chunk is length-capped,
checked against its word count, and (where Whisper can be downloaded, e.g. on the runner) transcribed and
compared with the script. Failing chunks are regenerated with a new seed (up to 4 tries). The per-chunk
report is saved in `narration.json`.

Long scripts: narration is split at sentence boundaries into chunks of ≤ 280 characters (long sentences at
commas, short ones merged), each chunk is loudness-matched, and chunks are joined with natural pauses.

## Costs (nothing paid is used unless you add it)

| Component | Cost |
|---|---|
| Claude Code on the web | included in Claude Pro (usage limits apply) |
| Qwen3-TTS, Kokoro, Remotion, FFmpeg, music/SFX synthesis | free / open source (Remotion is free for individuals and companies of ≤ 3 people) |
| GitHub Actions | public repo: free and unlimited; private repo: 2,000 free minutes/month |
| Hugging Face ZeroGPU Space | free with a daily quota |
| **Paid, optional:** Modal GPU (`cloud/modal_qwen3_tts.py`) | billed per GPU-second beyond Modal's monthly free credit (~$0.6-0.8/h on L4/T4) |
| **Paid, optional:** Hugging Face Inference Endpoints / RunPod | hourly GPU billing. Not integrated |

## What's in the box

- `studio/`: Python pipeline (chunking, TTS engines, music/SFX synthesis, ducking, timeline, captions, mux)
- `remotion/`: Remotion composition with 9 animated scene types: `title, bullets, steps, stat, chart,
  compare, icons, quote, outro`, plus an animated background, transitions and karaoke subtitles
- `mcp_server.py` + `.mcp.json`: MCP tools `generate_voice`, `produce_video`, `verify_video`,
  `cloud_voice`, `studio_options` (standard library only, so it starts instantly)
- `.github/workflows/cloud-job.yml`: runs jobs on GitHub's runner (real Qwen3-TTS)
- `scripts/setup.sh` (idempotent install), `scripts/cloud.py` (send job to runner and pull results back)

Outputs per video (`output/<slug>/`): `video.mp4` (1920×1080, H.264/AAC), `narration.wav`, `narration.mp3`,
`soundtrack.wav/.mp3` (voice + music + SFX), `subtitles.srt`, `thumbnail.jpg`, `props.json`, `result.json`.
