// Checks steps, mouth and skins without rendering: node scripts/check-people.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "people-"));
const outfile = path.join(dir, "kit.mjs");
await build({
  entryPoints: ["src/index.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  outfile,
  jsx: "automatic",
  logLevel: "error",
  banner: { js: "import {createRequire as __cr} from 'node:module'; const require = __cr(import.meta.url);" },
});
const kit = await import(pathToFileURL(outfile).href);
fs.rmSync(dir, { recursive: true, force: true });

let bad = 0;
const ok = (name, pass, info) => {
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}: ${info}`);
  if (!pass) bad++;
};
const mm = (v) => `${(v * 1000).toFixed(2)} mm`;

for (const [gait, foot, g] of [
  ["run", kit.runFoot, kit.RUN],
  ["walk", kit.walkFoot, kit.WALK],
]) {
  // the ball of the foot must stay on one spot during a step
  const xs = Array.from({ length: 200 }, (_, i) => kit.footprint(gait, (i / 200) * g.down * g.T)).map((q) => q.x);
  ok(`${gait}: foot does not slide`, Math.max(...xs) - Math.min(...xs) < 1e-4, mm(Math.max(...xs) - Math.min(...xs)));
  // toe and heel never go into the ground
  const low = Math.min(
    ...Array.from({ length: 400 }, (_, i) => {
      const [, y, a] = foot(i / 400);
      return y - 0.085 * Math.cos(a) + Math.min(-0.125 * Math.sin(a), 0.045 * Math.sin(a));
    }),
  );
  ok(`${gait}: foot stays above the ground`, low > -1e-3, `lowest point ${mm(low)}`);
  // no jump from frame to frame, also where the cycle starts again
  const N = 4000;
  const jump = Math.max(
    ...Array.from({ length: N }, (_, i) => {
      const a = foot(i / N),
        b = foot((i + 1) / N);
      return Math.hypot(b[0] - a[0], b[1] - a[1]);
    }),
  );
  ok(`${gait}: no jump in the cycle`, (jump * N) / g.T < g.v * 5, `fastest ankle ${((jump * N) / g.T).toFixed(1)} m/s`);
}

// speech: m closes the lips, a opens the jaw, silence stays shut
const loudness = Array.from({ length: 121 }, (_, i) => (i > 18 && i < 78 ? 1 : 0));
const { mouth } = kit.talk([{ start: 1, words: [{ w: "mama", s: 0.3, e: 1.3 }], loudness }]);
const m = Array.from({ length: 90 }, (_, i) => mouth(1 + i / 60));
ok(
  "speech opens the jaw",
  Math.max(...m.map((q) => q.open)) > 0.6,
  `up to ${Math.max(...m.map((q) => q.open)).toFixed(2)}`,
);
ok(
  "m closes the lips",
  Math.max(...m.map((q) => q.press)) > 0.6,
  `up to ${Math.max(...m.map((q) => q.press)).toFixed(2)}`,
);
ok("silence is shut", mouth(0.5).open === 0 && mouth(2.9).open < 0.01, "before and after the word");

// every skin is made of real numbers, for every expression
let points = 0,
  broken = 0;
for (const name of Object.keys(kit.EMOTIONS))
  for (const g of kit.faceSkin(kit.makeFace(kit.EMOTIONS[name]).mouth))
    for (const a of ["position", "normal", "color"])
      for (const v of g.attributes[a].array) {
        points++;
        if (!Number.isFinite(v)) broken++;
      }
ok("face skins", points > 0 && broken === 0, `${points} numbers, ${broken} broken`);
process.exit(bad ? 1 : 0);
