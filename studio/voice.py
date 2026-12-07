"""Stage 1: narration generation.

``generate_narration`` turns a list of scene narrations into one consistent
voice track, exported as WAV + MP3, plus a JSON manifest with exact timings of
every scene and chunk (used later to sync visuals and subtitles).
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import numpy as np

from . import audio
from .textchunk import chunk_text
from .tts import VoiceSpec, load_engine, trim_silence

CHUNK_GAP = 0.28  # pause between chunks inside a scene (s)
SCENE_GAP = 0.55  # pause between scenes (s)


def generate_narration(scenes: list[str], voice: dict | VoiceSpec | None, outdir: Path, name: str = "narration", max_chars: int = 280) -> dict:
    outdir.mkdir(parents=True, exist_ok=True)
    spec = voice if isinstance(voice, VoiceSpec) else VoiceSpec.from_dict(voice)
    plan = [chunk_text(s, max_chars=max_chars) for s in scenes]
    flat = [c for p in plan for c in p]
    t0 = time.time()
    engine = load_engine(spec)
    raw = engine.synth(flat)
    sr = engine.sample_rate
    clips = [audio.resample(trim_silence(x, sr), sr) for x in raw]

    # Consistent loudness across chunks, then assemble with timings.
    clips = [audio.normalize(c, -20) for c in clips]
    pieces, t, k = [], 0.0, 0
    manifest_scenes = []
    for si, chunks in enumerate(plan):
        sc = {"index": si, "start": t, "chunks": []}
        for ci, text in enumerate(chunks):
            c = clips[k]
            k += 1
            sc["chunks"].append({"text": text, "start": round(t, 3), "end": round(t + len(c) / audio.SR, 3)})
            pieces.append(c)
            t += len(c) / audio.SR
            if ci < len(chunks) - 1:
                pieces.append(np.zeros(int(CHUNK_GAP * audio.SR), np.float32))
                t += CHUNK_GAP
        sc["end"] = round(t, 3)
        manifest_scenes.append(sc)
        if si < len(plan) - 1:
            pieces.append(np.zeros(int(SCENE_GAP * audio.SR), np.float32))
            t += SCENE_GAP
    track = audio.normalize(np.concatenate(pieces) if pieces else np.zeros(1, np.float32), -18)

    wav, mp3 = outdir / f"{name}.wav", outdir / f"{name}.mp3"
    audio.write_wav(wav, track)
    audio.wav_to_mp3(wav, mp3)
    manifest = {
        "engine": engine.name,
        "voice": {k: v for k, v in spec.__dict__.items() if k != "extra"},
        "sample_rate": audio.SR,
        "duration": round(len(track) / audio.SR, 3),
        "chunks": len(flat),
        "seconds_to_generate": round(time.time() - t0, 1),
        "wav": str(wav),
        "mp3": str(mp3),
        "scenes": manifest_scenes,
    }
    (outdir / f"{name}.json").write_text(json.dumps(manifest, indent=2))
    return manifest
