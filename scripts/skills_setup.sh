#!/usr/bin/env bash
# Install the three third-party video skills used by this project. Idempotent; safe to re-run.
#
#   bash scripts/skills_setup.sh                  fetch all three libraries (fast, no packages)
#   bash scripts/skills_setup.sh deps             + install their Node/Python packages and ffmpeg 7
#   bash scripts/skills_setup.sh deps lemo        only one skill: lemo | pixelfx | shotcraft
#   bash scripts/skills_setup.sh check            report what is installed (no downloads)
#
# Sources (verified official repos, pinned where the skill allows it):
#   Lemo-Opuscar     github.com/lemomo-ai/lemo-opuscar          (MIT code, CC BY-NC 4.0 docs; films you make are yours)
#   pixelfx          github.com/patch-gg/pixelfx                (MIT)
#   video-shotcraft  github.com/Vincentwei1021/video-shotcraft  (Apache-2.0)
#
# Everything downloaded goes to vendor/ (git-ignored). Nothing here touches studio/, remotion/ or .venv/.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
VENDOR=$ROOT/vendor
mkdir -p "$VENDOR"

PIXELFX_REPO=https://github.com/patch-gg/pixelfx.git
PIXELFX_SHA=5294518ce7c72e48b6100a744596e0acf57f2826
SHOTCRAFT_REPO=https://github.com/Vincentwei1021/video-shotcraft.git
SHOTCRAFT_SHA=4f563b92a0faa6d401ed67249c369609cc304c60
# Lemo-Opuscar's own skill script manages its library (it tracks upstream main by design).
export LEMO_OPUSCAR_HOME=${LEMO_OPUSCAR_HOME:-$VENDOR/lemo-opuscar}
LEMO_SETUP=$ROOT/.claude/skills/lemo-opuscar/scripts/setup.sh

say() { printf '%s\n' "$*"; }

# Fetch one pinned commit of a repo into vendor/<name> (shallow; re-pins if the SHA changes).
fetch_pinned() {
  local name=$1 repo=$2 sha=$3 dir=$VENDOR/$1
  if [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null || true)" = "$sha" ]; then say "✓ $name @ ${sha:0:7}"; return; fi
  if [ ! -d "$dir/.git" ]; then
    [ -e "$dir" ] && [ -n "$(ls -A "$dir" 2>/dev/null)" ] && { say "✗ $dir exists and is not a git checkout; leaving it alone"; return 1; }
    git init -q "$dir"; git -C "$dir" remote add origin "$repo"
  fi
  say "↓ $name @ ${sha:0:7}"
  git -C "$dir" fetch -q --depth 1 origin "$sha"
  git -C "$dir" -c advice.detachedHead=false checkout -q --force FETCH_HEAD
}

# ffmpeg 7+ with ffprobe (Lemo-Opuscar needs 7+; Ubuntu 24.04 ships 6.1). Free static GPL build from GitHub.
ffmpeg7() {
  local dir=$VENDOR/ffmpeg7
  if [ -x "$dir/bin/ffmpeg" ] && [ -x "$dir/bin/ffprobe" ]; then say "✓ ffmpeg7 $("$dir/bin/ffmpeg" -version | head -1 | cut -d' ' -f3)"; return; fi
  local sys; sys=$(ffmpeg -version 2>/dev/null | sed -n '1s/^ffmpeg version n\{0,1\}\([0-9][0-9]*\)\..*/\1/p' || true)
  if [ -n "$sys" ] && [ "$sys" -ge 7 ] && command -v ffprobe >/dev/null; then say "✓ system ffmpeg $sys is new enough"; return; fi
  mkdir -p "$dir"; local tmp; tmp=$(mktemp -d)
  for asset in n8.1-latest-linux64-gpl-8.1 n8.0-latest-linux64-gpl-8.0 n7.1-latest-linux64-gpl-7.1; do
    if curl -fsSL --retry 2 -o "$tmp/ff.tar.xz" "https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-$asset.tar.xz"; then
      tar -xJf "$tmp/ff.tar.xz" -C "$tmp" && mkdir -p "$dir/bin" && cp "$tmp"/ffmpeg-*/bin/ffmpeg "$tmp"/ffmpeg-*/bin/ffprobe "$dir/bin/"
      break
    fi
  done
  rm -rf "$tmp"
  [ -x "$dir/bin/ffmpeg" ] && say "✓ ffmpeg7 installed: $("$dir/bin/ffmpeg" -version | head -1 | cut -d' ' -f3)" || { say "✗ could not download a static ffmpeg 7+"; return 1; }
}

deps_lemo()      { ffmpeg7; PATH=$VENDOR/ffmpeg7/bin:$PATH sh "$LEMO_SETUP" deps; }
deps_pixelfx()   { say "✓ pixelfx needs no packages (plain Node $(node -v))"; }
deps_shotcraft() {
  (cd "$VENDOR/video-shotcraft/template" && { [ -d node_modules ] || npm ci --silent --no-audit --no-fund; })
  # Remotion's own headless shell (it would otherwise download it on first render)
  (cd "$VENDOR/video-shotcraft/template" && npx --no-install remotion browser ensure >/dev/null 2>&1 || true)
  say "✓ video-shotcraft template packages"
}

check() {
  say "— skills in .claude/skills:"; ls "$ROOT/.claude/skills"
  for d in pixelfx video-shotcraft lemo-opuscar; do
    if [ -d "$VENDOR/$d/.git" ]; then say "✓ vendor/$d @ $(git -C "$VENDOR/$d" rev-parse --short HEAD)"; else say "✗ vendor/$d missing"; fi
  done
  [ -x "$VENDOR/ffmpeg7/bin/ffmpeg" ] && say "✓ ffmpeg7: $("$VENDOR/ffmpeg7/bin/ffmpeg" -version | head -1 | cut -d' ' -f3)" || say "· ffmpeg7 not installed (needed by Lemo-Opuscar)"
  [ -d "$VENDOR/video-shotcraft/template/node_modules" ] && say "✓ shotcraft template packages" || say "· shotcraft template packages not installed"
  [ -f "$LEMO_OPUSCAR_HOME/AGENTS.md" ] && PATH=$VENDOR/ffmpeg7/bin:$PATH sh "$LEMO_SETUP" 2>/dev/null | tail -2 || say "· lemo library not fetched"
}

cmd=${1:-fetch}; shift || true
case "$cmd" in
  check) check; exit 0 ;;
  fetch|deps) ;;
  *) say "usage: bash scripts/skills_setup.sh [fetch|deps [lemo|pixelfx|shotcraft]|check]"; exit 1 ;;
esac

want=${*:-lemo pixelfx shotcraft}
for s in $want; do
  case $s in
    pixelfx)   fetch_pinned pixelfx "$PIXELFX_REPO" "$PIXELFX_SHA" ;;
    shotcraft) fetch_pinned video-shotcraft "$SHOTCRAFT_REPO" "$SHOTCRAFT_SHA" ;;
    lemo)      PATH=$VENDOR/ffmpeg7/bin:$PATH sh "$LEMO_SETUP" | tail -1 ;;
    *) say "unknown skill: $s (lemo | pixelfx | shotcraft)"; exit 1 ;;
  esac
  [ "$cmd" = deps ] && "deps_$s"
done
say "skills ready"
