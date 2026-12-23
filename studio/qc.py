"""Quality control for generated speech.

Autoregressive TTS (Qwen3-TTS included) occasionally "runs away": it keeps
producing speech-like babble after the sentence, or skips words. Each chunk is
checked and, if it fails, regenerated with a different seed.

Checks:
  * duration plausibility from the word count (always available)
  * transcription with faster-whisper vs. the script text (when the Whisper model
    can be downloaded, i.e. Hugging Face is reachable - e.g. on the GitHub runner)
"""
from __future__ import annotations

import re
import sys
from functools import lru_cache

import numpy as np


def _log(m: str) -> None:
    print(f"[qc] {m}", file=sys.stderr, flush=True)


def _norm(t: str) -> list[str]:
    return re.sub(r"[^a-z0-9' ]+", " ", t.lower()).split()


def wer(ref: str, hyp: str) -> float:
    r, h = _norm(ref), _norm(hyp)
    if not r:
        return 0.0
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            cur = min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
            prev, d[j] = d[j], cur
    return d[len(h)] / len(r)


def expected_seconds(text: str) -> float:
    return len(text.split()) / (2.5 if text.isascii() else 2.8)  # ~150 words per minute


def duration_ok(seconds: float, text: str) -> bool:
    e = expected_seconds(text)
    return 0.45 * e <= seconds <= 1.6 * e + 1.2


@lru_cache(maxsize=1)
def _asr():
    try:
        from faster_whisper import WhisperModel

        m = WhisperModel("base.en", device="cpu", compute_type="int8")
        _log("Whisper base.en loaded for transcription checks")
        return m
    except Exception as e:  # not installed or model unreachable -> duration check only
        _log(f"transcription check unavailable ({type(e).__name__}); using duration check only")
        return None


def transcribe(audio: np.ndarray, sr: int) -> str | None:
    m = _asr()
    if m is None:
        return None
    if sr != 16000:
        n = int(len(audio) * 16000 / sr)
        audio = np.interp(np.linspace(0, len(audio) - 1, n), np.arange(len(audio)), audio)
    segs, _ = m.transcribe(audio.astype(np.float32), language="en", beam_size=1, vad_filter=False)
    return " ".join(s.text.strip() for s in segs)


def assess(audio: np.ndarray, sr: int, text: str, max_wer: float = 0.3) -> dict:
    dur = len(audio) / sr
    res = {"seconds": round(dur, 2), "expected": round(expected_seconds(text), 2), "duration_ok": duration_ok(dur, text)}
    hyp = transcribe(audio, sr) if text.isascii() else None  # English-only Whisper model
    if hyp is not None:
        res["transcript"] = hyp
        res["wer"] = round(wer(text, hyp), 3)
    res["ok"] = res["duration_ok"] and res.get("wer", 0.0) <= max_wer
    # lower is better: used to pick the best take if every attempt fails
    res["score"] = res.get("wer", 0.0) + abs(dur - res["expected"]) / max(1.0, res["expected"])
    return res
