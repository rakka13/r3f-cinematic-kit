// Voice recording + word times -> data for talk(): node scripts/voice-curve.mjs voice.mp3 words.json out.json
// words.json = [{ "w": "hello", "s": 0.12, "e": 0.48 }, ...] from any speech recogniser. Needs ffmpeg on the PATH.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const [audio, wordFile, out] = process.argv.slice(2);
if (!out) {
  console.error("usage: node scripts/voice-curve.mjs <voice file> <words.json> <out.json>");
  process.exit(1);
}
const FPS = 60,
  RATE = 24000,
  RANGE = 26; // dB between silence (0) and a loud vowel (1)
const raw = execFileSync("ffmpeg", ["-v", "error", "-i", audio, "-ac", "1", "-ar", `${RATE}`, "-f", "s16le", "-"], {
  maxBuffer: 1 << 30,
});
const n = raw.length >> 1,
  step = RATE / FPS,
  half = Math.round(RATE * 0.016);
if (!n) throw new Error("no sound in " + audio);
const db = Array.from({ length: Math.floor(n / step) + 1 }, (_, i) => {
  const a = Math.max(0, i * step - half),
    b = Math.min(n, i * step + half);
  let sum = 0;
  for (let k = a; k < b; k++) sum += (raw.readInt16LE(k * 2) / 32768) ** 2;
  return 10 * Math.log10(sum / Math.max(1, b - a) + 1e-12);
});
const top = [...db].sort((a, b) => a - b)[Math.floor((db.length - 1) * 0.95)];
const loudness = db.map((v) => +Math.min(1, Math.max(0, (v - top + RANGE) / RANGE)).toFixed(2));
const words = JSON.parse(fs.readFileSync(wordFile, "utf8")).map(({ w, s, e }) => ({ w, s, e }));
const digits = words.filter((q) => /\d/.test(q.w)).map((q) => q.w);
if (digits.length) console.warn(`write these as words, or the mouth skips them: ${digits.join(" ")}`);
fs.writeFileSync(out, JSON.stringify({ start: 0, fps: FPS, words, loudness }));
console.log(`${out}: ${words.length} words, ${(n / RATE).toFixed(2)} s`);
