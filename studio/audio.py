"""Audio utilities: resampling, loudness, WAV/MP3 export, and procedurally
synthesised background music and sound effects (no samples, no licences)."""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000


def resample(x: np.ndarray, sr_in: int, sr_out: int = SR) -> np.ndarray:
    if sr_in == sr_out or len(x) == 0:
        return x.astype(np.float32)
    n = int(round(len(x) * sr_out / sr_in))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def rms_db(x: np.ndarray) -> float:
    return 20 * np.log10(np.sqrt(np.mean(x**2)) + 1e-9)


def normalize(x: np.ndarray, target_db: float = -20.0, peak: float = 0.95) -> np.ndarray:
    if not len(x):
        return x
    y = x * 10 ** ((target_db - rms_db(x)) / 20)
    m = np.max(np.abs(y))
    return (y * (peak / m) if m > peak else y).astype(np.float32)


def write_wav(path: Path, x: np.ndarray, sr: int = SR) -> None:
    sf.write(str(path), x, sr, subtype="PCM_16")


def wav_to_mp3(wav: Path, mp3: Path, bitrate: str = "192k") -> None:
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", bitrate, str(mp3)], check=True)


def fade(x: np.ndarray, fin: float, fout: float, sr: int = SR) -> np.ndarray:
    x = x.copy()
    a, b = int(fin * sr), int(fout * sr)
    if a:
        x[:a] *= np.linspace(0, 1, a)[:, None] if x.ndim == 2 else np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)[:, None] if x.ndim == 2 else np.linspace(1, 0, b)
    return x


# --------------------------------------------------------------------------- sound effects
def _noise(n: int, rng) -> np.ndarray:
    return rng.standard_normal(n).astype(np.float32)


def _lowpass(x: np.ndarray, cutoff: np.ndarray | float, sr: int = SR) -> np.ndarray:
    """One-pole low-pass with (optionally) time-varying cutoff."""
    c = np.broadcast_to(np.asarray(cutoff, dtype=np.float32), x.shape)
    a = 1 - np.exp(-2 * np.pi * c / sr)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += a[i] * (x[i] - acc)
        y[i] = acc
    return y


def sfx(kind: str, seed: int = 0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    if kind == "whoosh":
        d = 0.7
        n = int(d * SR)
        t = np.linspace(0, 1, n)
        env = np.sin(np.pi * t) ** 2
        cut = 300 + 5000 * np.sin(np.pi * t) ** 3
        y = _lowpass(_noise(n, rng), cut) * env
        y -= _lowpass(y, 150.0)  # remove rumble
    elif kind == "pop":
        n = int(0.12 * SR)
        t = np.arange(n) / SR
        f = 900 * np.exp(-t * 30) + 300
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 35)
    elif kind == "ding":
        n = int(1.2 * SR)
        t = np.arange(n) / SR
        y = sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t * k) for f, a, k in [(1318.5, 1, 4), (2637, 0.35, 6), (1975.5, 0.25, 5)])
    elif kind == "impact":
        n = int(1.0 * SR)
        t = np.arange(n) / SR
        y = np.sin(2 * np.pi * (55 + 80 * np.exp(-t * 18)) * t) * np.exp(-t * 5) + 0.3 * _lowpass(_noise(n, rng), 1200.0) * np.exp(-t * 14)
    elif kind == "rise":
        n = int(1.5 * SR)
        t = np.linspace(0, 1, n)
        y = _lowpass(_noise(n, rng), 200 + 6000 * t**2) * t**2 * 0.8 + 0.2 * np.sin(2 * np.pi * np.cumsum(200 + 600 * t**2) / SR) * t
    elif kind == "click":
        n = int(0.04 * SR)
        t = np.arange(n) / SR
        y = _noise(n, rng) * np.exp(-t * 200)
    else:
        return np.zeros(1, np.float32)
    return normalize(np.asarray(y, np.float32), -14)


# --------------------------------------------------------------------------- music
_MOODS = {
    # progression as semitone offsets of chord roots from the key, chord quality, tempo, has_beat
    "calm": ([0, -4, -7, -2], ["maj7", "maj7", "maj7", "add9"], 72, False),
    "upbeat": ([0, -3, 5, 7], ["maj", "min7", "maj7", "maj"], 112, True),
    "inspiring": ([0, 7, -3, 5], ["add9", "maj", "min7", "maj7"], 96, True),
    "dramatic": ([0, -4, -7, -5], ["min", "maj", "maj", "maj"], 84, True),
    "tech": ([0, -2, -4, -5], ["min7", "maj7", "maj7", "min7"], 104, True),
}
_CHORDS = {"maj": [0, 4, 7], "min": [0, 3, 7], "maj7": [0, 4, 7, 11], "min7": [0, 3, 7, 10], "add9": [0, 4, 7, 14]}


def _mtof(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def music(duration: float, mood: str = "calm", seed: int = 7, key: int = 57) -> np.ndarray:
    """Stereo ambient/electronic bed: evolving pads + sub bass + arpeggio (+ soft beat)."""
    roots, quals, bpm, beat = _MOODS.get(mood, _MOODS["calm"])
    rng = np.random.default_rng(seed)
    n = int(duration * SR)
    t = np.arange(n) / SR
    bar = 4 * 60 / bpm
    L = np.zeros(n, np.float32)
    R = np.zeros(n, np.float32)
    nbars = int(np.ceil(duration / bar)) + 1
    for b in range(nbars):
        a0, a1 = int(b * bar * SR), min(n, int((b + 1) * bar * SR + 0.5 * SR))
        if a0 >= n:
            break
        seg = t[a0:a1] - b * bar
        env = np.minimum(1, seg / 0.6) * np.minimum(1, np.maximum(0, (bar + 0.5 - seg) / 0.8))
        root = key + roots[b % len(roots)]
        notes = [root + iv for iv in _CHORDS[quals[b % len(quals)]]]
        for j, m in enumerate(notes):
            f = _mtof(m)
            det = 1 + 0.003 * (j + 1)
            voice = (np.sin(2 * np.pi * f * seg) + 0.5 * np.sin(2 * np.pi * f * det * seg + 1) + 0.25 * np.sin(2 * np.pi * 2 * f * seg)) * env * 0.09
            pan = 0.5 + 0.35 * np.sin(j * 1.7)
            L[a0:a1] += voice * (1 - pan)
            R[a0:a1] += voice * pan
        bass = np.sin(2 * np.pi * _mtof(root - 24) * seg) * env * 0.22
        L[a0:a1] += bass
        R[a0:a1] += bass
        # arpeggio: 8th notes
        step = bar / 8
        for k in range(8):
            s0 = a0 + int(k * step * SR)
            s1 = min(n, s0 + int(step * 0.9 * SR))
            if s0 >= n:
                break
            m = notes[(k * 2 + b) % len(notes)] + 12 * (1 + (k % 3 == 2))
            tt = np.arange(s1 - s0) / SR
            note = np.sin(2 * np.pi * _mtof(m) * tt) * np.exp(-tt * 9) * 0.05
            p = 0.5 + 0.4 * np.sin(k)
            L[s0:s1] += note * (1 - p)
            R[s0:s1] += note * p
        if beat:
            beat_len = 60 / bpm
            for k in range(4):
                s0 = a0 + int(k * beat_len * SR)
                if s0 >= n:
                    break
                kn = min(n - s0, int(0.35 * SR))
                tt = np.arange(kn) / SR
                kick = np.sin(2 * np.pi * (45 + 90 * np.exp(-tt * 30)) * tt) * np.exp(-tt * 9) * 0.32
                L[s0 : s0 + kn] += kick
                R[s0 : s0 + kn] += kick
                h0 = s0 + int(beat_len / 2 * SR)
                if h0 < n:
                    hn = min(n - h0, int(0.05 * SR))
                    hat = rng.standard_normal(hn) * np.exp(-np.arange(hn) / SR * 90) * 0.035
                    hat -= np.convolve(hat, np.ones(8) / 8, mode="same")
                    L[h0 : h0 + hn] += hat * 0.8
                    R[h0 : h0 + hn] += hat
    st = np.stack([L, R], axis=1)
    # simple stereo "room": short feedback delay
    d = int(0.23 * SR)
    for _ in range(3):
        st[d:] += 0.25 * st[:-d][:, ::-1]
    st = fade(st, 1.5, 3.0)
    peak = np.max(np.abs(st)) + 1e-9
    return (st / peak * 0.8).astype(np.float32)


def duck(music_st: np.ndarray, voice: np.ndarray, amount_db: float = -10.0, attack: float = 0.08, release: float = 0.5) -> np.ndarray:
    """Side-chain duck the music under the narration envelope."""
    n = min(len(music_st), len(voice))
    win = int(0.05 * SR)
    env = np.sqrt(np.convolve(voice[:n] ** 2, np.ones(win) / win, mode="same"))
    active = (env > 0.01).astype(np.float32)
    # smooth with asymmetric attack/release
    g = np.empty(n, np.float32)
    acc = 0.0
    a_up, a_dn = 1 - np.exp(-1 / (attack * SR)), 1 - np.exp(-1 / (release * SR))
    for i in range(0, n, 64):  # control-rate for speed
        tgt = active[i]
        acc += (a_up if tgt > acc else a_dn) * 64 * (tgt - acc)
        acc = min(1.0, max(0.0, acc))
        g[i : i + 64] = acc
    gain = 10 ** (amount_db * g / 20)
    out = music_st.copy()
    out[:n] *= gain[:, None]
    return out
