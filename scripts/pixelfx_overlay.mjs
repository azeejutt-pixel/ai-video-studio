#!/usr/bin/env node
// Bridge: turn a pixelfx effect into a transparent video overlay for any of this repo's video pipelines
// (remotion/ make-video scenes, video-shotcraft Remotion projects, Lemo-Opuscar pages, or a plain ffmpeg overlay).
//
//   node scripts/pixelfx_overlay.mjs <effect-id> [--scale 6] [--loops 1] [--opts '{"palette":"..."}'] [--seed N]
//                                    [--actor] [--out output/fx/<name>]
//
// Writes, in --out (default output/fx/<category>-<name>/):
//   overlay.webm   VP9 with alpha  (Remotion: <OffthreadVideo src={staticFile(...)} transparent />; browsers: <video>)
//   overlay.mov    ProRes 4444 with alpha (editors: CapCut desktop, Premiere, DaVinci, Final Cut)
//   frames/        transparent PNG per frame (Lemo-Opuscar canvas pages, image sequences)
//   overlay.json   fps, frame count, size after scaling, and the pivot (the effect's origin, e.g. its feet)
// Pixel art is scaled by whole numbers with nearest-neighbour filtering, so it stays crisp.
// Needs: `bash scripts/skills_setup.sh fetch pixelfx` and ffmpeg on PATH (vendor/ffmpeg7/bin is preferred if present).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const lib = path.join(root, "vendor/pixelfx");
const args = process.argv.slice(2);
const valued = new Set(["--scale", "--loops", "--opts", "--seed", "--out"]);
const id = args.find((a, i) => !a.startsWith("--") && !(i > 0 && valued.has(args[i - 1])));
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
if (!id) { console.error("usage: node scripts/pixelfx_overlay.mjs <effect-id> [--scale 6] [--loops 1] [--opts JSON] [--seed N] [--actor] [--out DIR]"); process.exit(2); }
if (!fs.existsSync(path.join(lib, "tools/render.mjs"))) { console.error("pixelfx not fetched: bash scripts/skills_setup.sh fetch pixelfx"); process.exit(1); }

const scale = Math.max(1, parseInt(opt("scale", "6"), 10));
const loops = Math.max(1, parseInt(opt("loops", "1"), 10));
const out = path.resolve(opt("out", path.join(root, "output/fx", id.replace("/", "-"))));
const ffDir = path.join(root, "vendor/ffmpeg7/bin");
const ffmpeg = fs.existsSync(path.join(ffDir, "ffmpeg")) ? path.join(ffDir, "ffmpeg") : "ffmpeg";

// 1. transparent sprite sheet + JSON from pixelfx itself
const tmp = fs.mkdtempSync("/tmp/pfx-");
const r = ["tools/render.mjs", id, "--sheet", "--out", tmp];
if (!args.includes("--actor")) r.push("--no-actor");
if (opt("opts")) r.push("--opts", opt("opts"));
if (opt("seed")) r.push("--seed", opt("seed"));
execFileSync("node", r, { cwd: lib, stdio: ["ignore", "ignore", "inherit"] });
const dir = path.join(tmp, id);
const name = id.split("/").pop();
if (!fs.existsSync(path.join(dir, `${name}.json`))) { console.error(`no pixelfx effect "${id}": search with node vendor/pixelfx/tools/list.mjs <words>`); process.exit(1); }
const meta = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8")).meta.pixelfx;
const [fw, fh] = meta.frameSize;
const rows = Math.ceil(meta.frames / meta.columns);

// 2. cut the sheet into frames, scale with nearest neighbour, repeat loops
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "frames"), { recursive: true });
const total = meta.frames * (meta.loop ? loops : 1);
execFileSync(ffmpeg, ["-v", "error", "-i", path.join(dir, `${name}.png`), "-vf",
  `untile=${meta.columns}x${rows},trim=end_frame=${meta.frames},scale=iw*${scale}:ih*${scale}:flags=neighbor`,
  "-start_number", "0", path.join(out, "frames/%04d.png")]);
for (let i = meta.frames; i < total; i++)
  fs.copyFileSync(path.join(out, "frames", `${String(i % meta.frames).padStart(4, "0")}.png`), path.join(out, "frames", `${String(i).padStart(4, "0")}.png`));

// 3. encode the two alpha formats
const seq = ["-v", "error", "-y", "-framerate", String(meta.fps), "-i", path.join(out, "frames/%04d.png")];
execFileSync(ffmpeg, [...seq, "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-b:v", "0", "-crf", "20", "-auto-alt-ref", "0", path.join(out, "overlay.webm")]);
execFileSync(ffmpeg, [...seq, "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", path.join(out, "overlay.mov")]);
const info = { id, name: meta.name, fps: meta.fps, frames: total, loop: meta.loop, width: fw * scale, height: fh * scale,
  pivot: [meta.pivot[0] * scale, meta.pivot[1] * scale], scale, source: "github.com/patch-gg/pixelfx (MIT)" };
fs.writeFileSync(path.join(out, "overlay.json"), JSON.stringify(info, null, 2) + "\n");
fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, out, ...info }));
