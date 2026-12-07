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
from . import qc
from .tts import VoiceSpec, load_engine, trim_silence

MAX_TRIES = 4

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
    raw = [trim_silence(x, sr) for x in raw]

    # Quality control: re-generate chunks that ran away or dropped words.
    qc_report = []
    for i, text in enumerate(flat):
        best = qc.assess(raw[i], sr, text)
        best["attempts"] = 1
        attempt = 1
        while not best["ok"] and not engine.deterministic and attempt < MAX_TRIES:
            attempt += 1
            qc._log(f"chunk {i + 1} failed QC ({best['seconds']}s vs ~{best['expected']}s, wer={best.get('wer')}); retry {attempt}/{MAX_TRIES}")
            x = trim_silence(engine.synth([text], seed_offset=1000 * attempt + i)[0], sr)
            r = qc.assess(x, sr, text)
            if r["ok"] or r["score"] < best["score"]:
                raw[i], best = x, r
            best["attempts"] = attempt
        if not best["ok"]:
            qc._log(f"chunk {i + 1}: no attempt passed QC; kept the best take")
        qc_report.append(best)
    clips = [audio.resample(x, sr) for x in raw]

    # Consistent loudness across chunks, then assemble with timings.
    clips = [audio.normalize(c, -20) for c in clips]
    pieces, t, k = [], 0.0, 0
    manifest_scenes = []
    for si, chunks in enumerate(plan):
        sc = {"index": si, "start": t, "chunks": []}
        for ci, text in enumerate(chunks):
            c = clips[k]
            k += 1
            sc["chunks"].append({"text": text, "start": round(t, 3), "end": round(t + len(c) / audio.SR, 3), "qc": qc_report[k - 1]})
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
        "qc_passed": sum(r["ok"] for r in qc_report),
        "seconds_to_generate": round(time.time() - t0, 1),
        "wav": str(wav),
        "mp3": str(mp3),
        "scenes": manifest_scenes,
    }
    (outdir / f"{name}.json").write_text(json.dumps(manifest, indent=2))
    return manifest
