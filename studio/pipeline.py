"""Stage 2+3: script JSON -> narrated, animated, subtitled, scored 1080p MP4.

Job file schema (see jobs/example.json):
{
  "title": "...",
  "format": "landscape" | "vertical" (1080x1920 reel/short),
  "theme": "midnight" | "sunset" | "ocean" | "forest" | "mono" | {bg1,bg2,accent,accent2,text,muted},
  "voice": {"engine": "auto", "reference": "voices/me.wav", "reference_text": "...", ...},
  "music": {"mood": "calm|upbeat|inspiring|dramatic|tech|none", "volume": 0.16},
  "captions": true,
  "scenes": [
    {"narration": "...", "caption": "optional on-screen text if different (e.g. Roman Urdu)", "visual": {"type": "title", ...}, "transition": "fade|slide|wipe", "sfx": "auto|none|whoosh|ding|..."}
  ]
}
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

from . import audio
from .voice import generate_narration

ROOT = Path(__file__).resolve().parent.parent
REMOTION = ROOT / "remotion"
FPS = 30
LEAD = 0.8  # seconds before narration starts
TAIL = 1.8  # seconds after narration ends
TRANS = 18  # transition length (frames)

THEMES = {
    "midnight": {"bg1": "#0b1026", "bg2": "#1b1046", "accent": "#5eead4", "accent2": "#a78bfa", "text": "#f8fafc", "muted": "#94a3b8"},
    "sunset": {"bg1": "#2a0f1f", "bg2": "#5a1e1e", "accent": "#fbbf24", "accent2": "#fb7185", "text": "#fff7ed", "muted": "#fdba74"},
    "ocean": {"bg1": "#03203c", "bg2": "#06486b", "accent": "#38bdf8", "accent2": "#34d399", "text": "#f0f9ff", "muted": "#93c5fd"},
    "forest": {"bg1": "#06200f", "bg2": "#14402a", "accent": "#a3e635", "accent2": "#fde047", "text": "#f7fee7", "muted": "#86efac"},
    "mono": {"bg1": "#0a0a0a", "bg2": "#262626", "accent": "#f97316", "accent2": "#e5e5e5", "text": "#fafafa", "muted": "#a3a3a3"},
}
ITEM_KEYS = {"bullets": "items", "steps": "steps", "icons": "items", "chart": "bars"}


def log(msg: str) -> None:
    print(f"[studio] {msg}", file=sys.stderr, flush=True)


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60] or "video"


def f(sec: float) -> int:
    return int(round(sec * FPS))


# ------------------------------------------------------------------ captions
def _wweights(toks: list[str]) -> np.ndarray:
    return np.array([len(re.sub(r"\W", "", w)) + 2 + (4 if re.search(r"[.,;:!?]$", w) else 0) for w in toks], float)


def _caption_words(text: str, chunks: list[dict]) -> list[dict]:
    """Spread on-screen caption text (e.g. Roman Urdu for an Urdu voice) over a scene's spoken chunks,
    skipping the pauses between chunks."""
    toks = text.split()
    spans = [(c["start"], c["end"]) for c in chunks]
    lens = np.array([b - a for a, b in spans])
    axis = np.concatenate([[0], np.cumsum(lens)])  # speech-only time axis

    def to_abs(t: float) -> float:
        k = min(int(np.searchsorted(axis, t, side="right")) - 1, len(spans) - 1)
        return spans[k][0] + (t - axis[k])

    w = _wweights(toks)
    edges = np.concatenate([[0], np.cumsum(w)]) / w.sum() * axis[-1]
    return [{"text": t, "start": f(LEAD + to_abs(edges[i])), "end": f(LEAD + to_abs(min(edges[i + 1], axis[-1] - 1e-6)))} for i, t in enumerate(toks)]


def build_captions(narr: dict, max_words: int = 7, texts: list[str | None] | None = None) -> list[dict]:
    words = []
    for si, sc in enumerate(narr["scenes"]):
        if texts and si < len(texts) and texts[si]:
            words += _caption_words(texts[si], sc["chunks"])
            continue
        for ch in sc["chunks"]:
            toks = ch["text"].split()
            weights = np.array([len(re.sub(r"\W", "", w)) + 2 + (4 if re.search(r"[.,;:!?]$", w) else 0) for w in toks], float)
            edges = np.concatenate([[0], np.cumsum(weights)]) / weights.sum()
            span = ch["end"] - ch["start"]
            for i, w in enumerate(toks):
                words.append({"text": w, "start": f(LEAD + ch["start"] + edges[i] * span), "end": f(LEAD + ch["start"] + edges[i + 1] * span)})
    pages, cur = [], []
    for i, w in enumerate(words):
        cur.append(w)
        nxt = words[i + 1] if i + 1 < len(words) else None
        brk = len(cur) >= max_words or re.search(r"[.!?]$", w["text"]) or (re.search(r"[,;:]$", w["text"]) and len(cur) >= 4) or (nxt and nxt["start"] - w["end"] > 6)
        if brk or nxt is None:
            pages.append({"start": cur[0]["start"], "end": cur[-1]["end"] + 8, "words": cur})
            cur = []
    for a, b in zip(pages, pages[1:]):
        a["end"] = min(a["end"], b["start"])
    return pages


def write_srt(pages: list[dict], path: Path) -> None:
    def ts(fr: int) -> str:
        ms = int(fr * 1000 / FPS)
        return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"

    lines = [f"{i + 1}\n{ts(p['start'])} --> {ts(p['end'])}\n{' '.join(w['text'] for w in p['words'])}\n" for i, p in enumerate(pages)]
    path.write_text("\n".join(lines))


# ------------------------------------------------------------------ timeline
def build_timeline(job: dict, narr: dict) -> tuple[list[dict], int, list[tuple[int, str]]]:
    scenes = job["scenes"]
    ns = narr["scenes"]
    total = f(LEAD + narr["duration"] + TAIL)
    bounds = [0] + [f(LEAD + (ns[i - 1]["end"] + ns[i]["start"]) / 2) for i in range(1, len(ns))]
    starts = [0] + [b - TRANS // 2 for b in bounds[1:]]
    out, cues = [], []
    for i, sc in enumerate(scenes):
        end = starts[i + 1] + TRANS if i + 1 < len(scenes) else total
        dur = end - starts[i]
        sp0, sp1 = f(LEAD + ns[i]["start"]), f(LEAD + ns[i]["end"])
        vis = sc.get("visual") or {"type": "bullets", "heading": job.get("title", ""), "items": []}
        out.append({"from": starts[i], "durationInFrames": dur, "transition": sc.get("transition", "fade" if i % 3 else "slide"), "visual": vis, "speechStart": sp0, "speechEnd": sp1})

        # sound-effect cues (absolute frames), mirroring the reveal timing in Scenes.tsx
        want = sc.get("sfx", "auto")
        if want == "none":
            continue
        if want != "auto":
            cues.append((max(0, sp0 - 6), want))
            continue
        if i > 0:
            cues.append((bounds[i] - 14, "whoosh"))
        t = vis.get("type")
        if t == "title":
            cues += [(4, "rise"), (40, "impact")] if i == 0 else [(starts[i] + 10, "impact")]
        elif t == "stat":
            cues.append((sp0 + 46, "ding"))
        elif t == "outro":
            cues.append((starts[i] + 14, "ding"))
        elif t in ITEM_KEYS:
            n = len(vis.get(ITEM_KEYS[t], []))
            s0, s1 = sp0 - starts[i], sp1 - starts[i]
            for k in range(n):
                cues.append((starts[i] + round(s0 + 6 + (s1 - s0) * 0.75 * k / max(1, n)), "pop"))
        elif t == "compare":
            cues += [(sp0, "click"), (sp0 + round((sp1 - sp0) * 0.4), "click")]
    return out, total, cues


# ------------------------------------------------------------------ audio mix
def mix_soundtrack(job: dict, narr_wav: Path, total_frames: int, cues: list[tuple[int, str]], outdir: Path) -> Path:
    import soundfile as sf

    n = int(total_frames / FPS * audio.SR)
    voice, sr = sf.read(str(narr_wav), dtype="float32")
    voice = audio.resample(voice, sr)
    vtrack = np.zeros(n, np.float32)
    off = int(LEAD * audio.SR)
    vtrack[off : off + len(voice)] = voice[: n - off]
    mix = np.stack([vtrack, vtrack], axis=1)

    m = job.get("music", {}) or {}
    if m.get("mood", "calm") != "none":
        log(f"composing music ({m.get('mood', 'calm')})")
        bed = audio.music(n / audio.SR, m.get("mood", "calm"), seed=m.get("seed", 7))[:n]
        bed = audio.duck(bed, vtrack, amount_db=m.get("duck_db", -9))
        mix[: len(bed)] += bed * float(m.get("volume", 0.16))

    sfx_vol = float(job.get("sfx_volume", 0.32))
    cache: dict[str, np.ndarray] = {}
    for k, (fr, kind) in enumerate(cues):
        if kind not in cache:
            cache[kind] = audio.sfx(kind, seed=k)
        s = cache[kind]
        a = int(max(0, fr) / FPS * audio.SR)
        b = min(n, a + len(s))
        if a < n:
            vol = sfx_vol * (0.55 if kind in ("pop", "click") else 1.0)
            mix[a:b] += (s[: b - a] * vol)[:, None]

    peak = np.max(np.abs(mix))
    if peak > 0.98:
        mix *= 0.98 / peak
    path = outdir / "soundtrack.wav"
    audio.write_wav(path, mix)
    audio.wav_to_mp3(path, outdir / "soundtrack.mp3")
    return path


# ------------------------------------------------------------------ render
def render(props_path: Path, out_mp4: Path) -> None:
    if not (REMOTION / "node_modules").exists():
        subprocess.run(["npm", "ci" if (REMOTION / "package-lock.json").exists() else "install"], cwd=REMOTION, check=True)
    subprocess.run(["node", "render.mjs", str(props_path), str(out_mp4)], cwd=REMOTION, check=True)


def mux(video: Path, soundtrack: Path, out: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(video), "-i", str(soundtrack), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(out)],
        check=True,
    )


def produce(job: dict, outdir: Path | None = None, skip_render: bool = False) -> dict:
    t0 = time.time()
    title = job.get("title", "Untitled")
    outdir = Path(outdir or ROOT / "output" / slugify(title)).resolve()
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / "job.json").write_text(json.dumps(job, indent=2))

    src = job.get("narration_from")
    if src:  # reuse narration made elsewhere (e.g. Qwen3-TTS on the GitHub runner)
        src = Path(src) if Path(src).is_absolute() else ROOT / src
        narr = json.loads((src / "narration.json").read_text())
        if len(narr["scenes"]) != len(job["scenes"]):
            raise ValueError(f"narration in {src} has {len(narr['scenes'])} scenes, job has {len(job['scenes'])}")
        for ext in ("wav", "mp3", "json"):
            if (src / f"narration.{ext}").resolve() != (outdir / f"narration.{ext}"):
                shutil.copy(src / f"narration.{ext}", outdir / f"narration.{ext}")
        narr["wav"], narr["mp3"] = str(outdir / "narration.wav"), str(outdir / "narration.mp3")
        log(f"stage 1/4: reusing {narr['engine']} narration from {src}")
    else:
        log("stage 1/4: narration")
        narr = generate_narration([s["narration"] for s in job["scenes"]], job.get("voice"), outdir)

    log("stage 2/4: timeline, captions, sound design")
    scenes, total, cues = build_timeline(job, narr)
    captions = build_captions(narr, texts=[sc.get("caption") for sc in job["scenes"]])
    write_srt(captions, outdir / "subtitles.srt")
    theme = job.get("theme", "midnight")
    width, height = (1080, 1920) if job.get("format") in ("vertical", "reel", "9:16") else (1920, 1080)
    props = {
        "title": title,
        "fps": FPS,
        "width": width,
        "height": height,
        "durationInFrames": total,
        "transitionFrames": TRANS,
        "theme": THEMES.get(theme, THEMES["midnight"]) if isinstance(theme, str) else theme,
        "scenes": scenes,
        "captions": captions,
        "showCaptions": job.get("captions", True),
    }
    props_path = outdir / "props.json"
    props_path.write_text(json.dumps(props))
    soundtrack = mix_soundtrack(job, Path(narr["wav"]), total, cues, outdir)

    result = {"title": title, "outdir": str(outdir), "duration": round(total / FPS, 2), "engine": narr["engine"], "narration_wav": narr["wav"], "narration_mp3": narr["mp3"], "soundtrack": str(soundtrack), "subtitles": str(outdir / "subtitles.srt")}
    if not skip_render:
        log(f"stage 3/4: rendering {total} frames at {width}x{height}")
        silent = outdir / "video_silent.mp4"
        render(props_path, silent)
        log("stage 4/4: muxing audio")
        final = outdir / "video.mp4"
        mux(silent, soundtrack, final)
        silent.unlink(missing_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(min(3, total / FPS / 2)), "-i", str(final), "-frames:v", "1", str(outdir / "thumbnail.jpg")], check=True)
        result["video"] = str(final)
        result["thumbnail"] = str(outdir / "thumbnail.jpg")
    result["seconds"] = round(time.time() - t0, 1)
    (outdir / "result.json").write_text(json.dumps(result, indent=2))
    log(f"done in {result['seconds']}s -> {outdir}")
    return result
