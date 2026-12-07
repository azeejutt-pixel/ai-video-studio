#!/usr/bin/env bash
# One-time setup for a fresh cloud session or CI runner. Idempotent.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/pip install -q --upgrade pip
.venv/bin/pip install -q -r requirements.txt
# Qwen3-TTS needs Hugging Face for its weights; install it when HF is reachable
# (or when forced, e.g. on GitHub Actions).
if [ "${INSTALL_QWEN:-auto}" = "1" ] || { [ "${INSTALL_QWEN:-auto}" = "auto" ] && curl -s -o /dev/null --max-time 5 https://huggingface.co; }; then
  .venv/bin/pip install -q -r requirements-qwen.txt
fi
# Kokoro fallback voice model (GitHub release, ~340 MB)
mkdir -p models
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [ -s "models/$f" ] || curl -sSL --retry 3 -o "models/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"
done
(cd remotion && { [ -d node_modules ] || npm ci --silent --no-audit --no-fund; })
command -v ffmpeg >/dev/null || { echo "ffmpeg missing: sudo apt-get install -y ffmpeg" >&2; exit 1; }
echo "setup ok"
