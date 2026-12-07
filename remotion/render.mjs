// Usage: node render.mjs <props.json> <out.mp4> [--still frame out.png]
// Renders the StudioVideo composition (muted; audio is muxed by the Python pipeline with FFmpeg).
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const [propsPath, out, flag, stillFrame, stillOut] = process.argv.slice(2);
const inputProps = JSON.parse(fs.readFileSync(propsPath, "utf8"));

// Reuse a locally installed Chrome headless shell when one exists (cloud sessions);
// otherwise Remotion downloads its own (GitHub Actions).
const candidates = [process.env.REMOTION_BROWSER, "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"];
const browserExecutable = candidates.find((p) => p && fs.existsSync(p)) ?? null;

const serveUrl = await bundle({ entryPoint: path.join(here, "src/index.ts"), onProgress: () => {} });
const composition = await selectComposition({ serveUrl, id: "StudioVideo", inputProps, browserExecutable });
const chromiumOptions = { gl: "swangle", enableMultiProcessOnLinux: true };

if (flag === "--still") {
  await renderStill({ composition, serveUrl, inputProps, output: stillOut, frame: Number(stillFrame), browserExecutable, chromiumOptions });
  console.log(`still ${stillFrame} -> ${stillOut}`);
} else {
  let last = -1;
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: 20,
    pixelFormat: "yuv420p",
    muted: true,
    outputLocation: out,
    inputProps,
    browserExecutable,
    chromiumOptions,
    concurrency: Math.max(1, Math.min(8, os.cpus().length)),
    onProgress: ({ progress }) => {
      const pct = Math.floor(progress * 100);
      if (pct % 10 === 0 && pct !== last) {
        last = pct;
        console.log(`render ${pct}%`);
      }
    },
  });
  console.log(`video -> ${out}`);
}
