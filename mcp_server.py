#!/usr/bin/env python3
"""Video Studio MCP server (stdio, JSON-RPC 2.0, standard library only).

Gives Claude direct tools for the production pipeline:
  generate_voice   - narration -> WAV + MP3 (Qwen3-TTS, or Kokoro fallback)
  produce_video    - script JSON -> narrated, animated, subtitled 1080p MP4
  verify_video     - ffprobe checks: 1080p, H.264, audio present, A/V length
  cloud_voice      - run Qwen3-TTS on the free GitHub Actions runner and pull the audio back
  studio_options   - scene types, themes, music moods, engines, voices

Stdlib-only so it starts instantly in a fresh cloud session; the heavy
dependencies are installed on first use by scripts/setup.sh.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = ROOT / ".venv" / "bin" / "python"
PROTOCOL = "2025-06-18"


def ensure_setup() -> None:
    if PY.exists() and (ROOT / "remotion" / "node_modules").exists():
        return
    r = subprocess.run(["bash", str(ROOT / "scripts" / "setup.sh")], cwd=ROOT, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError("setup failed:\n" + r.stdout[-2000:] + r.stderr[-2000:])


def run_cli(*args: str, timeout: int = 3600) -> dict:
    ensure_setup()
    r = subprocess.run([str(PY), "-m", "studio", *args], cwd=ROOT, capture_output=True, text=True, timeout=timeout)
    if r.returncode:
        raise RuntimeError(r.stderr[-3000:] or r.stdout[-3000:])
    out = r.stdout
    return json.loads(out[out.index("{") :])


# ------------------------------------------------------------------ tools
def t_generate_voice(a: dict) -> dict:
    args = ["voice", a["text"], "--engine", a.get("engine", "auto"), "--out", a.get("out_dir", str(ROOT / "output" / "voice"))]
    for k, flag in (("reference", "--ref"), ("reference_text", "--ref-text"), ("speaker", "--speaker"), ("instruct", "--instruct")):
        if a.get(k):
            args += [flag, a[k]]
    return run_cli(*args)


def t_produce_video(a: dict) -> dict:
    job = a["job"] if isinstance(a["job"], dict) else json.loads(a["job"])
    if a.get("engine"):
        job.setdefault("voice", {})["engine"] = a["engine"]
    jobs = ROOT / "jobs"
    jobs.mkdir(exist_ok=True)
    fd, p = tempfile.mkstemp(suffix=".json", dir=jobs, prefix="mcp-")
    os.close(fd)
    Path(p).write_text(json.dumps(job, indent=2))
    args = ["make", p] + (["--no-render"] if a.get("audio_only") else [])
    if a.get("narration_dir"):
        args += ["--out", a["narration_dir"]]
    return run_cli(*args)


def t_verify_video(a: dict) -> dict:
    ensure_setup()
    r = subprocess.run([str(PY), "-m", "studio", "verify", a["path"]], cwd=ROOT, capture_output=True, text=True)
    return json.loads(r.stdout)


def t_cloud_voice(a: dict) -> dict:
    cmd = [sys.executable, str(ROOT / "scripts" / "cloud.py"), a["job_path"], "--mode", a.get("mode", "voice"), "--timeout", str(a.get("timeout_minutes", 60))]
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=a.get("timeout_minutes", 60) * 60 + 120)
    if r.returncode:
        raise RuntimeError(r.stderr[-3000:] or r.stdout[-3000:])
    return json.loads(r.stdout[r.stdout.index("{") :])


def t_options(_: dict) -> dict:
    return {
        "scene_types": {
            "title": {"title": "str", "subtitle": "str?", "kicker": "str?"},
            "bullets": {"heading": "str", "items": ["2-5 short str"]},
            "stat": {"value": "number", "prefix": "str?", "suffix": "str? e.g. % or ' km'", "decimals": "int?", "label": "str", "caption": "str?"},
            "quote": {"text": "str", "author": "str?"},
            "steps": {"heading": "str", "steps": ["2-5 short str"]},
            "compare": {"heading": "str?", "left": {"title": "str", "points": ["str"]}, "right": {"title": "str", "points": ["str"]}},
            "chart": {"heading": "str", "unit": "str?", "bars": [{"label": "str", "value": "number"}]},
            "icons": {"heading": "str", "items": [{"icon": "bolt|brain|globe|shield|rocket|heart|star|clock|chart|leaf|gear|users|idea|check|money|chat", "label": "str"}]},
            "outro": {"title": "str", "subtitle": "str?"},
        },
        "transitions": ["fade", "slide", "wipe"],
        "themes": ["midnight", "sunset", "ocean", "forest", "mono"],
        "music_moods": ["calm", "upbeat", "inspiring", "dramatic", "tech", "none"],
        "sfx": ["auto", "none", "whoosh", "pop", "ding", "impact", "rise", "click"],
        "engines": {
            "auto": "qwen3-remote if QWEN_TTS_ENDPOINT set, else qwen3 if Hugging Face reachable, else kokoro",
            "qwen3": "Qwen3-TTS locally (GPU if present, else CPU). Cloning via voice.reference + reference_text",
            "qwen3-remote": "your own cloud GPU endpoint (cloud/modal_qwen3_tts.py) - may cost money",
            "qwen3-space": "free Hugging Face ZeroGPU Space (quota-limited)",
            "kokoro": "Kokoro-82M on CPU, preset voices only, works without Hugging Face",
        },
        "qwen3_speakers_english": ["Ryan", "Aiden"],
        "kokoro_voices_english": ["am_michael", "am_adam", "am_fenrir", "af_heart", "af_bella", "af_nicole", "bf_emma", "bm_george"],
        "example_job": json.loads((ROOT / "jobs" / "example.json").read_text()),
    }


TOOLS = {
    "generate_voice": (
        t_generate_voice,
        "Generate narration audio (WAV + MP3 + timing JSON). Separate paragraphs with a blank line. Uses Qwen3-TTS when reachable, Kokoro otherwise. Pass reference/reference_text to clone a voice (Qwen3 only).",
        {
            "type": "object",
            "properties": {
                "text": {"type": "string"},
                "engine": {"type": "string", "enum": ["auto", "qwen3", "qwen3-remote", "qwen3-space", "kokoro"]},
                "reference": {"type": "string", "description": "path to reference recording, e.g. voices/me.wav"},
                "reference_text": {"type": "string", "description": "exact transcript of the reference recording"},
                "speaker": {"type": "string", "description": "Qwen3 preset speaker (Ryan, Aiden)"},
                "instruct": {"type": "string", "description": "style instruction, e.g. 'calm and warm'"},
                "out_dir": {"type": "string"},
            },
            "required": ["text"],
        },
    ),
    "produce_video": (
        t_produce_video,
        "Produce a finished 1080p MP4 from a script job (title, theme, voice, music, scenes[{narration, visual, transition, sfx}]). Call studio_options for the schema. Returns paths to video.mp4, narration.wav/.mp3, soundtrack, subtitles.srt, thumbnail, plus verification.",
        {
            "type": "object",
            "properties": {
                "job": {"type": ["object", "string"], "description": "job object or JSON string"},
                "engine": {"type": "string"},
                "audio_only": {"type": "boolean", "description": "stop after narration + soundtrack (no render)"},
                "narration_dir": {"type": "string", "description": "output directory"},
            },
            "required": ["job"],
        },
    ),
    "verify_video": (t_verify_video, "Verify an MP4: 1920x1080, H.264, audio present, audio/video lengths match.", {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}),
    "cloud_voice": (
        t_cloud_voice,
        "Run a job on the GitHub Actions runner (open internet, real Qwen3-TTS on CPU) by pushing it to the cloud-jobs branch, wait, and pull results back into output/. mode=voice returns narration only; mode=video also renders the MP4 there. Requires this repo to be on GitHub with push access.",
        {
            "type": "object",
            "properties": {"job_path": {"type": "string"}, "mode": {"type": "string", "enum": ["voice", "video"]}, "timeout_minutes": {"type": "integer"}},
            "required": ["job_path"],
        },
    ),
    "studio_options": (t_options, "List scene types and their fields, themes, music moods, SFX, TTS engines and voices, plus an example job.", {"type": "object", "properties": {}}),
}


# ------------------------------------------------------------------ JSON-RPC loop
def send(msg: dict) -> None:
    sys.stdout.write(json.dumps(msg) + "\n")
    sys.stdout.flush()


def handle(req: dict) -> dict | None:
    method, rid = req.get("method"), req.get("id")
    if rid is None:  # notification
        return None
    if method == "initialize":
        ver = req.get("params", {}).get("protocolVersion", PROTOCOL)
        return {"jsonrpc": "2.0", "id": rid, "result": {"protocolVersion": ver, "capabilities": {"tools": {}}, "serverInfo": {"name": "video-studio", "version": "1.0.0"}}}
    if method == "ping":
        return {"jsonrpc": "2.0", "id": rid, "result": {}}
    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": rid, "result": {"tools": [{"name": n, "description": d, "inputSchema": s} for n, (_, d, s) in TOOLS.items()]}}
    if method == "tools/call":
        p = req.get("params", {})
        name = p.get("name")
        if name not in TOOLS:
            return {"jsonrpc": "2.0", "id": rid, "error": {"code": -32602, "message": f"unknown tool {name}"}}
        try:
            res = TOOLS[name][0](p.get("arguments") or {})
            return {"jsonrpc": "2.0", "id": rid, "result": {"content": [{"type": "text", "text": json.dumps(res, indent=2)}], "isError": False}}
        except Exception as e:  # report tool failures to the model, not as protocol errors
            return {"jsonrpc": "2.0", "id": rid, "result": {"content": [{"type": "text", "text": f"{type(e).__name__}: {e}"}], "isError": True}}
    return {"jsonrpc": "2.0", "id": rid, "error": {"code": -32601, "message": f"method not found: {method}"}}


def main() -> None:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError:
            send({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "parse error"}})
            continue
        resp = handle(req)
        if resp:
            send(resp)


if __name__ == "__main__":
    main()
