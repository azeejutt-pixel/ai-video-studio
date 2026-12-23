"""Voice generation engines.

Engines (selected with ``engine=`` or the STUDIO_TTS_ENGINE env var):

* ``qwen3``        Qwen3-TTS run locally with the ``qwen-tts`` package. Uses a GPU
                   when one is present, otherwise CPU (slow but free; this is what
                   the free GitHub Actions runner uses). Supports voice cloning.
* ``qwen3-remote`` Qwen3-TTS on a cloud GPU endpoint you deploy yourself
                   (see cloud/modal_qwen3_tts.py). POSTs to QWEN_TTS_ENDPOINT.
* ``qwen3-space``  Qwen3-TTS on a free Hugging Face ZeroGPU Space via gradio_client.
* ``kokoro``       Kokoro-82M (Apache-2.0) via ONNX on CPU. No cloning; used as a
                   fallback when Hugging Face is unreachable.
* ``auto``         qwen3-remote if QWEN_TTS_ENDPOINT is set, else qwen3 if the
                   Hugging Face hub is reachable, else kokoro.

Every engine returns mono float32 audio at its native sample rate; one engine
and one voice are used for the whole video so the voice identity never changes.
"""
from __future__ import annotations

import base64
import io
import os
import socket
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
MODELS = ROOT / "models"


@dataclass
class VoiceSpec:
    engine: str = "auto"
    # Voice cloning (Qwen3 Base models): a 5-15 s clean recording + its transcript.
    reference: str | None = None
    reference_text: str | None = None
    # Preset speaker (Qwen3 CustomVoice model) and optional style instruction.
    speaker: str = "Ryan"
    instruct: str | None = None
    language: str = "English"
    model_size: str = "0.6B"  # or 1.7B (better, needs more RAM/GPU)
    kokoro_voice: str = "am_michael"
    speed: float = 1.0
    seed: int = 1234
    extra: dict = field(default_factory=dict)

    @classmethod
    def from_dict(cls, d: dict | None) -> "VoiceSpec":
        d = dict(d or {})
        known = {k: d.pop(k) for k in list(d) if k in cls.__dataclass_fields__ and k != "extra"}
        return cls(**known, extra=d)


def _log(msg: str) -> None:
    print(f"[tts] {msg}", file=sys.stderr, flush=True)


def hf_reachable(timeout: float = 4.0) -> bool:
    try:
        import urllib.request

        urllib.request.urlopen("https://huggingface.co/api/models/Qwen/Qwen3-TTS-12Hz-0.6B-Base", timeout=timeout)
        return True
    except Exception:
        return False


def resolve_engine(spec: VoiceSpec) -> str:
    eng = os.environ.get("STUDIO_TTS_ENGINE") or spec.engine or "auto"
    if eng != "auto":
        return eng
    if os.environ.get("QWEN_TTS_ENDPOINT"):
        return "qwen3-remote"
    if hf_reachable():
        return "qwen3"
    _log("Hugging Face unreachable from this machine -> falling back to Kokoro")
    return "kokoro"


class Engine:
    name = "base"
    sample_rate = 24000

    deterministic = False  # True when re-running with a new seed cannot change the output

    def synth(self, chunks: list[str], seed_offset: int = 0) -> list[np.ndarray]:
        raise NotImplementedError


def max_tokens_for(text: str, codec_hz: int = 12) -> int:
    """Cap generation at the length of a slow (~95 wpm) reading plus 2 s, so a
    runaway generation cannot babble on for long."""
    words = max(1, len(text.split()))
    return int(codec_hz * (words / 1.6 + 2.0))


# --------------------------------------------------------------------------- Qwen3 local
class Qwen3Local(Engine):
    name = "qwen3"

    def __init__(self, spec: VoiceSpec):
        import torch
        from qwen_tts import Qwen3TTSModel

        self.spec = spec
        self.clone = bool(spec.reference)
        variant = "Base" if self.clone else "CustomVoice"
        repo = os.environ.get("QWEN_TTS_MODEL") or f"Qwen/Qwen3-TTS-12Hz-{spec.model_size}-{variant}"
        cuda = torch.cuda.is_available()
        kwargs = {"device_map": "cuda:0" if cuda else "cpu", "dtype": torch.bfloat16 if cuda else torch.float32}
        _log(f"loading {repo} on {'GPU' if cuda else 'CPU'}")
        torch.manual_seed(spec.seed)
        self.model = Qwen3TTSModel.from_pretrained(repo, **kwargs)
        self.prompt = None
        if self.clone:
            ref = str(Path(spec.reference) if Path(spec.reference).is_absolute() else ROOT / spec.reference)
            if spec.reference_text:
                self.prompt = self.model.create_voice_clone_prompt(ref_audio=ref, ref_text=spec.reference_text)
            else:  # no transcript: speaker-embedding-only cloning
                self.prompt = self.model.create_voice_clone_prompt(ref_audio=ref, x_vector_only_mode=True)
            _log("voice-clone prompt built once; reused for every chunk (consistent identity)")

    def synth(self, chunks: list[str], seed_offset: int = 0) -> list[np.ndarray]:
        import torch

        out = []
        for i, text in enumerate(chunks):
            torch.manual_seed(self.spec.seed + i + seed_offset)
            cap = {"max_new_tokens": max_tokens_for(text)}
            if self.clone:
                wavs, sr = self.model.generate_voice_clone(text=text, language=self.spec.language, voice_clone_prompt=self.prompt, **cap)
            else:
                wavs, sr = self.model.generate_custom_voice(
                    text=text, language=self.spec.language, speaker=self.spec.speaker, instruct=self.spec.instruct or "", **cap
                )
            self.sample_rate = sr
            out.append(np.asarray(wavs[0], dtype=np.float32))
            _log(f"chunk {i + 1}/{len(chunks)} -> {len(out[-1]) / sr:.1f}s")
        return out


# --------------------------------------------------------------------------- Qwen3 remote GPU
class Qwen3Remote(Engine):
    """Client for cloud/modal_qwen3_tts.py (or any endpoint with the same JSON contract)."""

    name = "qwen3-remote"

    def __init__(self, spec: VoiceSpec):
        self.spec = spec
        self.url = os.environ["QWEN_TTS_ENDPOINT"].rstrip("/")
        self.ref_b64 = None
        if spec.reference:
            ref = Path(spec.reference) if Path(spec.reference).is_absolute() else ROOT / spec.reference
            self.ref_b64 = base64.b64encode(ref.read_bytes()).decode()

    def synth(self, chunks: list[str], seed_offset: int = 0) -> list[np.ndarray]:
        import json
        import urllib.request

        body = {
            "texts": chunks,
            "language": self.spec.language,
            "speaker": self.spec.speaker,
            "instruct": self.spec.instruct,
            "ref_audio_b64": self.ref_b64,
            "ref_text": self.spec.reference_text,
            "model_size": self.spec.model_size,
            "seed": self.spec.seed + seed_offset,
        }
        req = urllib.request.Request(self.url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        token = os.environ.get("QWEN_TTS_TOKEN")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        with urllib.request.urlopen(req, timeout=1800) as r:
            res = json.load(r)
        out = []
        for b in res["wavs_b64"]:
            data, sr = sf.read(io.BytesIO(base64.b64decode(b)), dtype="float32")
            self.sample_rate = sr
            out.append(data if data.ndim == 1 else data.mean(axis=1))
        return out


# --------------------------------------------------------------------------- Qwen3 HF Space
class Qwen3Space(Engine):
    """Free ZeroGPU Hugging Face Space. The endpoint is discovered at runtime from
    the Space's API description, so a renamed parameter does not break it.
    Set HF_TOKEN for a larger free GPU quota."""

    name = "qwen3-space"

    def __init__(self, spec: VoiceSpec):
        from gradio_client import Client

        self.spec = spec
        space = os.environ.get("QWEN_TTS_SPACE", "Qwen/Qwen3-TTS")
        self.client = Client(space, hf_token=os.environ.get("HF_TOKEN"))
        api = self.client.view_api(return_format="dict", print_info=False)
        want_clone = bool(spec.reference)
        best = None
        for name, ep in api.get("named_endpoints", {}).items():
            labels = " ".join((p.get("label") or p.get("parameter_name") or "").lower() for p in ep["parameters"])
            is_clone = "ref" in labels or "reference" in labels or "prompt audio" in labels
            is_speaker = "speaker" in labels
            if want_clone and is_clone or (not want_clone and is_speaker and not is_clone):
                best = (name, ep)
                break
        if not best:
            raise RuntimeError(f"no suitable endpoint on Space {space}: {list(api.get('named_endpoints', {}))}")
        self.endpoint, self.params = best[0], best[1]["parameters"]
        _log(f"using Space {space} endpoint {self.endpoint}")

    def _args(self, text: str) -> dict:
        from gradio_client import handle_file

        kw = {}
        for p in self.params:
            key = p["parameter_name"]
            lab = f"{key} {p.get('label', '')}".lower()
            if "audio" in lab and self.spec.reference:
                kw[key] = handle_file(str(ROOT / self.spec.reference))
            elif ("ref" in lab or "prompt" in lab) and "text" in lab:
                kw[key] = self.spec.reference_text or ""
            elif "text" in lab:
                kw[key] = text
            elif "lang" in lab:
                kw[key] = self.spec.language
            elif "speaker" in lab:
                kw[key] = self.spec.speaker
            elif "instruct" in lab or "style" in lab:
                kw[key] = self.spec.instruct or ""
        return kw

    def synth(self, chunks: list[str], seed_offset: int = 0) -> list[np.ndarray]:
        out = []
        for i, text in enumerate(chunks):
            res = self.client.predict(api_name=self.endpoint, **self._args(text))
            path = res[0] if isinstance(res, (list, tuple)) else res
            if isinstance(path, dict):
                path = path.get("path") or path.get("value")
            data, sr = sf.read(path, dtype="float32")
            self.sample_rate = sr
            out.append(data if data.ndim == 1 else data.mean(axis=1))
            _log(f"chunk {i + 1}/{len(chunks)} -> {len(out[-1]) / sr:.1f}s")
        return out


# --------------------------------------------------------------------------- Kokoro fallback
class Kokoro(Engine):
    name = "kokoro"
    deterministic = True

    def __init__(self, spec: VoiceSpec):
        from kokoro_onnx import Kokoro as K

        self.spec = spec
        model, voices = MODELS / "kokoro-v1.0.onnx", MODELS / "voices-v1.0.bin"
        if not model.exists():
            _fetch_kokoro()
        self.k = K(str(model), str(voices))
        if spec.reference:
            _log("NOTE: Kokoro cannot clone voices; using preset voice " + spec.kokoro_voice)

    def synth(self, chunks: list[str], seed_offset: int = 0) -> list[np.ndarray]:
        out = []
        for i, text in enumerate(chunks):
            audio, sr = self.k.create(text, voice=self.spec.kokoro_voice, speed=self.spec.speed, lang="en-us")
            self.sample_rate = sr
            out.append(np.asarray(audio, dtype=np.float32))
            _log(f"chunk {i + 1}/{len(chunks)} -> {len(out[-1]) / sr:.1f}s")
        return out


def _fetch_kokoro() -> None:
    import urllib.request

    MODELS.mkdir(exist_ok=True)
    base = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
    for f in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
        _log(f"downloading {f}")
        urllib.request.urlretrieve(base + f, MODELS / f)


# --------------------------------------------------------------------------- Microsoft Edge neural voices
class EdgeTTS(Engine):
    """Free Microsoft Edge read-aloud voices (no key). Covers languages Qwen3 lacks, e.g. Urdu:
    ur-PK-AsadNeural (male), ur-PK-UzmaNeural (female). Set voice.edge_voice in the job."""

    name = "edge"
    deterministic = True
    sample_rate = 24000

    def __init__(self, spec: VoiceSpec):
        self.spec = spec
        self.voice = spec.extra.get("edge_voice", "ur-PK-AsadNeural")
        self.rate = spec.extra.get("edge_rate", "+0%")

    def _one(self, text: str) -> np.ndarray:
        import asyncio
        import subprocess
        import tempfile

        import edge_tts

        proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
        with tempfile.TemporaryDirectory() as td:
            mp3 = Path(td) / "c.mp3"
            for attempt in range(4):
                try:
                    asyncio.run(edge_tts.Communicate(text, self.voice, rate=self.rate, proxy=proxy).save(str(mp3)))
                    break
                except Exception as e:
                    if attempt == 3:
                        raise
                    _log(f"edge-tts retry ({type(e).__name__})")
            pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", str(mp3), "-ac", "1", "-ar", str(self.sample_rate), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        return np.frombuffer(pcm, dtype=np.float32).copy()

    def synth(self, chunks: list[str], seed_offset: int = 0) -> list[np.ndarray]:
        out = []
        for i, text in enumerate(chunks):
            out.append(self._one(text))
            _log(f"chunk {i + 1}/{len(chunks)} -> {len(out[-1]) / self.sample_rate:.1f}s ({self.voice})")
        return out


ENGINES = {"qwen3": Qwen3Local, "qwen3-remote": Qwen3Remote, "qwen3-space": Qwen3Space, "kokoro": Kokoro, "edge": EdgeTTS}


def load_engine(spec: VoiceSpec) -> Engine:
    name = resolve_engine(spec)
    _log(f"engine: {name}")
    return ENGINES[name](spec)


def trim_silence(x: np.ndarray, sr: int, thresh_db: float = -45.0, pad: float = 0.05) -> np.ndarray:
    if len(x) == 0:
        return x
    win = max(1, int(sr * 0.01))
    env = np.sqrt(np.convolve(x**2, np.ones(win) / win, mode="same") + 1e-12)
    idx = np.where(20 * np.log10(env) > thresh_db)[0]
    if len(idx) == 0:
        return x
    a, b = max(0, idx[0] - int(pad * sr)), min(len(x), idx[-1] + int(pad * sr))
    return x[a:b]
