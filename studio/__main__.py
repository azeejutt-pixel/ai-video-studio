"""CLI.

  python -m studio make jobs/example.json          # full video
  python -m studio voice "Some text" [--ref voices/me.wav --ref-text "..."]
  python -m studio verify output/<slug>/video.mp4   # checks resolution, streams, A/V sync
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

from .pipeline import ROOT, produce
from .voice import generate_narration


def verify(path: str) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,duration,sample_rate:format=duration,size", "-of", "json", path], capture_output=True, text=True, check=True)
    info = json.loads(out.stdout)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = next((s for s in info["streams"] if s["codec_type"] == "audio"), None)
    checks = {
        "1080p": (int(v["width"]), int(v["height"])) in ((1920, 1080), (1080, 1920)),
        "h264": v["codec_name"] == "h264",
        "has_audio": a is not None,
        "av_length_match": a is not None and abs(float(v["duration"]) - float(a["duration"])) < 0.15,
    }
    rep = {"file": path, "size_mb": round(int(info["format"]["size"]) / 1e6, 2), "duration": float(info["format"]["duration"]), "video": v, "audio": a, "checks": checks, "ok": all(checks.values())}
    return rep


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="studio")
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("make")
    m.add_argument("job")
    m.add_argument("--out")
    m.add_argument("--no-render", action="store_true")
    m.add_argument("--engine", help="override voice engine")
    m.add_argument("--narration-from", help="reuse narration.json/.wav from this directory")
    vo = sub.add_parser("voice")
    vo.add_argument("text")
    vo.add_argument("--out", default=str(ROOT / "output" / "voice"))
    vo.add_argument("--engine", default="auto")
    vo.add_argument("--ref")
    vo.add_argument("--ref-text")
    vo.add_argument("--speaker", default="Ryan")
    vo.add_argument("--instruct")
    ve = sub.add_parser("verify")
    ve.add_argument("video")
    a = ap.parse_args(argv)

    if a.cmd == "make":
        job = json.loads(Path(a.job).read_text())
        if a.engine:
            job.setdefault("voice", {})["engine"] = a.engine
        if a.narration_from:
            job["narration_from"] = a.narration_from
        res = produce(job, Path(a.out) if a.out else None, skip_render=a.no_render)
        if "video" in res:
            res["verify"] = verify(res["video"])
        print(json.dumps(res, indent=2))
    elif a.cmd == "voice":
        paras = [p for p in a.text.split("\n\n") if p.strip()]
        res = generate_narration(paras, {"engine": a.engine, "reference": a.ref, "reference_text": a.ref_text, "speaker": a.speaker, "instruct": a.instruct}, Path(a.out))
        print(json.dumps({k: res[k] for k in ("engine", "duration", "chunks", "wav", "mp3", "seconds_to_generate")}, indent=2))
    elif a.cmd == "verify":
        rep = verify(a.video)
        print(json.dumps(rep, indent=2))
        return 0 if rep["ok"] else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
