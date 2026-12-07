"""OPTIONAL paid cloud-GPU endpoint for Qwen3-TTS on Modal (https://modal.com).

COST WARNING - read before deploying:
  * Modal bills GPU time per second. A T4/L4 GPU costs roughly $0.6-0.8 per hour
    of actual use (check modal.com/pricing for current numbers).
  * Modal's free Starter plan includes a monthly compute credit; staying within it
    costs nothing, beyond it you are charged. The container scales to zero when idle
    (no idle cost), but each cold start takes ~1-2 min of billed GPU time.
  * A 2-minute narration typically needs well under a minute of GPU time.
Nothing in this project deploys this automatically.

Deploy (from any machine with Python, or a GitHub Actions job with a MODAL_TOKEN secret):
    pip install modal && modal token new && modal deploy cloud/modal_qwen3_tts.py
Then set QWEN_TTS_ENDPOINT to the printed URL and use engine "qwen3-remote".

Request JSON:  {texts: [...], language, speaker, instruct, ref_audio_b64, ref_text, model_size, seed}
Response JSON: {wavs_b64: [...], sample_rate}
"""
import modal

image = (
    modal.Image.debian_slim(python_version="3.12")
    .apt_install("sox", "ffmpeg")
    .pip_install("qwen-tts==0.1.1", "fastapi[standard]", "soundfile")
)
app = modal.App("qwen3-tts", image=image)
cache = modal.Volume.from_name("hf-cache", create_if_missing=True)


@app.cls(gpu="L4", volumes={"/root/.cache/huggingface": cache}, scaledown_window=120, timeout=1800)
class TTS:
    @modal.enter()
    def load(self):
        self.models = {}

    def model(self, variant: str, size: str):
        key = f"{size}-{variant}"
        if key not in self.models:
            import torch
            from qwen_tts import Qwen3TTSModel

            self.models[key] = Qwen3TTSModel.from_pretrained(f"Qwen/Qwen3-TTS-12Hz-{size}-{variant}", device_map="cuda:0", dtype=torch.bfloat16)
        return self.models[key]

    @modal.fastapi_endpoint(method="POST")
    def synth(self, req: dict):
        import base64
        import io
        import tempfile

        import soundfile as sf
        import torch

        size = req.get("model_size", "1.7B")
        torch.manual_seed(int(req.get("seed", 1234)))
        texts = req["texts"]
        if req.get("ref_audio_b64"):
            m = self.model("Base", size)
            with tempfile.NamedTemporaryFile(suffix=".wav") as f:
                f.write(base64.b64decode(req["ref_audio_b64"]))
                f.flush()
                kw = {"ref_text": req["ref_text"]} if req.get("ref_text") else {"x_vector_only_mode": True}
                prompt = m.create_voice_clone_prompt(ref_audio=f.name, **kw)
            wavs, sr = m.generate_voice_clone(text=texts, language=[req.get("language", "English")] * len(texts), voice_clone_prompt=prompt * len(texts))
        else:
            m = self.model("CustomVoice", size)
            n = len(texts)
            wavs, sr = m.generate_custom_voice(text=texts, language=[req.get("language", "English")] * n, speaker=[req.get("speaker", "Ryan")] * n, instruct=[req.get("instruct") or ""] * n)
        out = []
        for w in wavs:
            buf = io.BytesIO()
            sf.write(buf, w, sr, format="WAV")
            out.append(base64.b64encode(buf.getvalue()).decode())
        return {"wavs_b64": out, "sample_rate": sr}
