// Checks the numbers behind the CVT and the engine without rendering: node scripts/check-machines.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "machines-"));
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
const throws = (f) => {
  try {
    f();
    return false;
  } catch {
    return true;
  }
};
const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));

// CVT: the belt keeps its length, the gear gets longer, everything turns the same way
const radii = steps(50, (r) => kit.cvtRadii(r));
const lengths = radii.map(([a, b]) => kit.beltLoop([[0, 0, a], [0.32, 0, b]]).length); // prettier-ignore
const spread = Math.max(...lengths) - Math.min(...lengths);
ok("belt length", spread < 1e-4, `changes by ${(spread * 1000).toFixed(3)} mm over all ratios`);
const gear = radii.map(([a, b]) => b / a);
ok("gear ratio", gear.every((g, i) => !i || g < gear[i - 1]), `${gear[0].toFixed(2)} down to ${gear[50].toFixed(2)}`); // prettier-ignore
const { speed, ratio, grip } = kit.cvtPullAway;
const drive = steps(240, (u) => kit.cvtState(u * 8, speed, ratio, grip));
const forward = (k) => drive.every((s, i) => !i || s[k] >= drive[i - 1][k] - 1e-6);
ok("CVT direction", ["front", "rear", "bell", "belt"].every(forward), "pulleys, belt and bell turn the same way");
ok("open clutch", drive[45].bell === 0 && drive[45].rear > 1, "shoes turn, bell stands still");

// engine: one cycle in half degree steps
const cycle = steps(1440, (u) => kit.engineState(u * 720 - 1e-9));
const { seat, tilt, valveR, stroke } = kit.ENGINE_SIZE;
const crowns = cycle.map((s) => s.crown);
const travel = Math.max(...crowns) - Math.min(...crowns);
ok("stroke", Math.abs(travel - stroke) < 1e-5, `${(travel * 1000).toFixed(2)} mm`);
const at = (deg) => kit.engineState(deg);
ok("valves closed when it fires", at(360).intake + at(360).exhaust + at(300).intake + at(420).exhaust === 0, "300 to 420 degrees"); // prettier-ignore
ok("valve timing", at(110).intake > at(20).intake && at(610).exhaust > at(520).exhaust && at(110).exhaust === 0, "intake in stroke 1, exhaust in stroke 4"); // prettier-ignore
const lowest = (lift) => seat[1] - lift * Math.cos(tilt) - valveR * Math.sin(tilt);
const gap = Math.min(...cycle.map((s) => lowest(Math.max(s.intake, s.exhaust)) - s.crown));
ok("valve to piston", gap > 0.0005, `at least ${(gap * 1000).toFixed(1)} mm`);
ok("spark", at(347).spark > 0.9 && at(200).spark === 0 && at(470).spark === 0, "just before the top of stroke 2");

// rules against wheels that seem to turn backwards
ok("too fast is refused", throws(() => kit.checkEngineSpeed(400)) && !throws(() => kit.checkEngineSpeed(180)), "400 deg/s no, 180 deg/s yes"); // prettier-ignore
process.exit(bad ? 1 : 0);
