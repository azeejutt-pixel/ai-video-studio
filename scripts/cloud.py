#!/usr/bin/env python3
"""Send a job to the GitHub Actions runner and pull the results back.

Why: some sessions cannot reach Hugging Face (where Qwen3-TTS weights live).
GitHub's runners can. This script pushes the job to a ``cloud-jobs/<id>``
branch, starts .github/workflows/cloud-job.yml on it, waits for the runner
to push ``cloud-results/<id>``, and copies the files into output/<id>/.

Uses git (through the session's git proxy) plus one `gh api` call to start the workflow.

  python3 scripts/cloud.py jobs/my.json --mode voice   # Qwen3 narration only
  python3 scripts/cloud.py jobs/my.json --mode video   # full MP4 rendered on the runner
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def git(*args: str, env: dict | None = None, input: str | None = None) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True, env={**os.environ, **(env or {})}, input=input).stdout.strip()


def log(m: str) -> None:
    print(f"[cloud] {m}", file=sys.stderr, flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("job")
    ap.add_argument("--mode", choices=["voice", "video"], default="voice")
    ap.add_argument("--timeout", type=int, default=60, help="minutes")
    ap.add_argument("--remote", default="origin")
    a = ap.parse_args()

    job_path = (ROOT / a.job) if not Path(a.job).is_absolute() else Path(a.job)
    job = json.loads(job_path.read_text())
    jid = f"{time.strftime('%Y%m%d-%H%M%S')}-{os.getpid() % 10000}"
    cfg = json.dumps({"mode": a.mode, "id": jid}, indent=2)

    # Build a commit = HEAD + .cloud/job.json + .cloud/config.json, without touching the working tree.
    with tempfile.TemporaryDirectory() as td:
        env = {"GIT_INDEX_FILE": str(Path(td) / "index")}
        git("read-tree", "HEAD", env=env)
        for name, content in (("job.json", json.dumps(job, indent=2)), ("config.json", cfg)):
            blob = git("hash-object", "-w", "--stdin", input=content)
            git("update-index", "--add", "--cacheinfo", f"100644,{blob},.cloud/{name}", env=env)
        # include a voice reference that is not committed yet
        ref = (job.get("voice") or {}).get("reference")
        if ref and (ROOT / ref).exists():
            blob = git("hash-object", "-w", str(ROOT / ref))
            git("update-index", "--add", "--cacheinfo", f"100644,{blob},{ref}", env=env)
        tree = git("write-tree", env=env)
    commit = git("commit-tree", tree, "-p", "HEAD", "-m", f"cloud job {jid} ({a.mode})")
    branch = f"cloud-jobs/{jid}"
    log(f"pushing {branch}")
    git("push", a.remote, f"{commit}:refs/heads/{branch}")
    # Start the workflow on that branch (GitHub's push trigger proved unreliable).
    url = git("remote", "get-url", a.remote)
    slug = url.rstrip("/").removesuffix(".git").split("github.com/")[-1]
    log(f"starting workflow on {slug}@{branch}")
    subprocess.run(["gh", "api", "-X", "POST", f"repos/{slug}/actions/workflows/cloud-job.yml/dispatches", "-f", f"ref={branch}"], check=True, capture_output=True)

    result_ref = f"refs/heads/cloud-results/{jid}"
    deadline = time.time() + a.timeout * 60
    log("waiting for the GitHub Actions runner (Qwen3-TTS on CPU can take several minutes)...")
    while time.time() < deadline:
        time.sleep(30)
        try:
            if git("ls-remote", a.remote, result_ref):
                break
        except subprocess.CalledProcessError:
            pass
    else:
        log("timed out; the run may still finish - re-check later with: git ls-remote origin " + result_ref)
        return 2

    git("fetch", "-q", a.remote, f"{result_ref}:refs/remotes/{a.remote}/cloud-results/{jid}")
    out = ROOT / "output" / f"cloud-{jid}"
    out.mkdir(parents=True, exist_ok=True)
    files = git("ls-tree", "-r", "--name-only", f"{a.remote}/cloud-results/{jid}").splitlines()
    for f in files:
        data = subprocess.run(["git", "show", f"{a.remote}/cloud-results/{jid}:{f}"], cwd=ROOT, check=True, capture_output=True).stdout
        dest = out / Path(f).name
        dest.write_bytes(data)
    status = json.loads((out / "status.json").read_text()) if (out / "status.json").exists() else {}
    res = {"id": jid, "mode": a.mode, "dir": str(out), "files": sorted(p.name for p in out.iterdir()), "status": status}
    print(json.dumps(res, indent=2))
    return 0 if status.get("ok") else 1


if __name__ == "__main__":
    sys.exit(main())
