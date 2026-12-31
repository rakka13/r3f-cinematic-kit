// Checks a camera path without rendering anything.
//   node scripts/check-camera.mjs examples/Layers.tsx ...
// The scene file must export `motion = () => Cam[]` (30 fps). With hard cuts it also exports `cuts = () => number[]`,
// the first frame of every new shot; a jump is only allowed there.
// NaN = broken number, HOP = jump in one frame, WHIP = turn faster than 60 degrees per second.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const sub = (a, b) => a.map((x, i) => x - b[i]);
const len = (a) => Math.hypot(...a);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

const check = (frames, cuts) => {
  const turn = [0];
  const push = [0];
  const faults = [];
  frames.forEach((q, i) => {
    if (![...q.p, ...q.l, q.fov].every(Number.isFinite)) faults.push(`NaN  ${(i / 30).toFixed(2)} s`);
    if (!i) return;
    if (cuts.has(i)) {
      turn.push(0);
      push.push(0);
      return;
    }
    const before = frames[i - 1];
    const a = sub(before.l, before.p);
    const b = sub(q.l, q.p);
    turn.push(Math.acos(Math.min(1, dot(a, b) / len(a) / len(b))) * 57.2958);
    push.push(len(sub(q.p, before.p)) / Math.min(len(a), len(b)));
  });
  const around = (v, i) => Math.max(v[i - 1] ?? 0, v[i + 1] ?? 0);
  for (let i = 1; i < frames.length; i++) {
    const at = `${(i / 30).toFixed(2)} s`;
    if (turn[i] - around(turn, i) > 2 || push[i] - around(push, i) > 0.08) faults.push(`HOP  ${at}`);
    else if (turn[i] * 30 > 60) faults.push(`WHIP ${at} ${(turn[i] * 30).toFixed(0)} deg/s`);
  }
  return { faults, turn: Math.max(...turn) * 30 };
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "camera-"));
let bad = 0;
for (const file of process.argv.slice(2)) {
  const outfile = path.join(dir, `${path.basename(file)}.mjs`);
  await build({
    entryPoints: [file],
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    outfile,
    jsx: "automatic",
    logLevel: "error",
    banner: {
      js: "import {createRequire as __cr} from 'node:module'; const require = __cr(import.meta.url);",
    },
  });
  // Remotion complains when two copies are loaded, which is harmless here
  Object.defineProperty(globalThis, "remotion_imported", { get: () => undefined, set() {}, configurable: true });
  const scene = await import(pathToFileURL(outfile).href);
  const frames = scene.motion();
  const cuts = new Set(scene.cuts?.() ?? []);
  const { faults, turn } = frames.length ? check(frames, cuts) : { faults: ["motion() returned no frames"], turn: 0 };
  faults.forEach((f) => console.log(`  ${f}`));
  console.log(
    `${faults.length ? "FAIL" : "PASS"}  ${file}: ${frames.length} frames, fastest turn ${turn.toFixed(1)} deg/s`,
  );
  bad += faults.length;
}
fs.rmSync(dir, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
