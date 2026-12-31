/**
 * Talking mouth and facial expressions, all pure functions of time.
 * The letters of a word give the mouth shapes, the loudness of the voice decides how far the jaw opens.
 * This fits languages that are written the way they sound (made for Indonesian). For others pass your own `spell`.
 */
import { c01, mixN, sm } from "./core";

export type Mouth = {
  /** jaw, 0..1.3 */
  open: number;
  /** corners apart */
  spread: number;
  /** lips round and forward */
  round: number;
  /** -1 corners down .. 1 up */
  smile: number;
  /** upper lip lifted, teeth show */
  teeth: number;
  /** tip of the tongue up */
  tongue: number;
  /** lips pressed together (m b p) */
  press: number;
};
export const CLOSED: Mouth = { open: 0, spread: 0, round: 0, smile: 0, teeth: 0, tongue: 0, press: 0 };
export type Face = {
  /** 0 open .. 1 shut */
  blink: number;
  /** radians, + = up */
  gazeY: number;
  /** radians, + = towards the person's own left */
  gazeX: number;
  /** both brows up */
  brow: number;
  /** -1 worried .. 1 angry */
  frown?: number;
  /** one brow higher than the other */
  skew?: number;
  /** eyes wide open */
  wide?: number;
  /** lower lids up */
  squint?: number;
  /** leave it out for the still, cheaper face */
  mouth?: Mouth;
};

/* ---------- letters -> mouth shapes ---------- */
type Sound = Partial<Mouth> & { w: number }; // w = how long it lasts, compared with a vowel
const SOUNDS: Record<string, Sound> = {
  a: { w: 1, open: 0.95, spread: 0.1 },
  e: { w: 1, open: 0.5, spread: 0.35 },
  i: { w: 1, open: 0.28, spread: 0.7, teeth: 0.35 },
  o: { w: 1, open: 0.62, round: 0.7 },
  u: { w: 1, open: 0.3, round: 1 },
  m: { w: 0.6, press: 1 },
  w: { w: 0.5, open: 0.15, round: 0.85 },
  f: { w: 0.6, open: 0.12, teeth: 0.7 },
  s: { w: 0.65, open: 0.16, spread: 0.4, teeth: 0.6 },
  c: { w: 0.55, open: 0.2, round: 0.25, teeth: 0.5 },
  t: { w: 0.45, open: 0.24, spread: 0.15, teeth: 0.25, tongue: 1 },
  k: { w: 0.45, open: 0.34 },
  h: { w: 0.4, open: 0.5 },
};
const SAME: Record<string, string> = {
  b: "m", p: "m", v: "f", z: "s", x: "s", j: "c", y: "i", d: "t", n: "t", l: "t", r: "t", g: "k", q: "k",
}; // prettier-ignore
/** word -> letters that stand for sounds. Digits are dropped, so write numbers as words */
export const spellAsWritten = (word: string) =>
  word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^a-z]/g, "")
    .replace(/ng|kh/g, "k")
    .replace(/ny/g, "t")
    .replace(/sy/g, "s")
    .replace(/(.)\1+/g, "$1");

export type Word = { w: string; s: number; e: number };
/** one voice recording: when it starts in the film, its words (start and end in seconds) and its loudness 0..1, see scripts/voice-curve.mjs */
export type VoiceClip = { start: number; words: Word[]; loudness: number[]; fps?: number };

/** voice clips -> mouth(t) and loudness(t) in film time */
export const talk = (clips: VoiceClip[], spell: (word: string) => string = spellAsWritten) => {
  const sounds: { t: number; d: number; b: Sound }[] = [];
  for (const { start, words, loudness: e, fps = 60 } of clips)
    for (const q of words) {
      const list = [...spell(q.w)].map((x) => SOUNDS[x] ?? SOUNDS[SAME[x]]).filter(Boolean),
        sum = list.reduce((a, x) => a + x.w, 0) || 1,
        n0 = Math.round(q.s * fps),
        n1 = Math.min(e.length - 1, Math.round(q.e * fps));
      // speech recognition often starts a word in the silence before it: begin and end where the voice really is
      let a = n0,
        z = n1;
      while (a < n1 && e[a] < 0.3) a++;
      while (z > a && e[z] < 0.2) z--;
      if (z - a < 3) {
        a = n0;
        z = n1;
      }
      const L = Math.min((z - a) / fps, 0.2 * list.length);
      let u = start + a / fps;
      for (const b of list) {
        const d = (b.w / sum) * L;
        sounds.push({ t: u, d, b });
        u += d;
      }
    }
  const loudness = (t: number) => {
    let v = 0;
    for (const { start, loudness: e, fps = 60 } of clips) {
      const p = (t - start) * fps;
      if (p < 0 || p >= e.length - 1) continue;
      const i = Math.floor(p);
      v = Math.max(v, mixN(e[i], e[i + 1], p - i));
    }
    return v;
  };
  const EARLY = 0.04, // lips are in place a moment before the sound
    parts = ["open", "spread", "round", "teeth", "tongue"] as const;
  const mouth = (time: number): Mouth => {
    const t = time + EARLY,
      o: Mouth = { ...CLOSED };
    let W = 0.05,
      shut = 0;
    for (const k of sounds) {
      const m = k.t + k.d / 2,
        s = 0.022 + k.d * 0.38,
        g = Math.exp(-(((t - m) / s) ** 2) / 2);
      if (g < 0.002) continue;
      W += g;
      for (const n of parts) o[n] += g * (k.b[n] ?? 0);
      if (k.b.press) shut = Math.max(shut, Math.exp(-(((t - m) / (0.026 + k.d * 0.3)) ** 2)));
    }
    for (const n of parts) o[n] /= W;
    const voice = Math.max(loudness(t - 0.03), loudness(t), loudness(t + 0.03));
    o.open *= sm(voice, 0.12, 0.5) * mixN(0.6, 1.15, c01((voice - 0.4) / 0.6)) * (1 - shut);
    o.teeth *= sm(voice, 0.05, 0.3) * (1 - shut);
    o.tongue *= 1 - shut;
    o.press = shut * 0.8;
    return o;
  };
  return { mouth, loudness };
};

/* ---------- expressions ---------- */
export type Emotion = Record<
  "brow" | "frown" | "skew" | "wide" | "squint" | "smile" | "open" | "round" | "spread" | "teeth",
  number
>;
const NEUTRAL: Emotion = {
  brow: 0, frown: 0, skew: 0, wide: 0, squint: 0, smile: 0.12, open: 0, round: 0, spread: 0, teeth: 0,
}; // prettier-ignore
const feel = (e: Partial<Emotion>): Emotion => ({ ...NEUTRAL, ...e });
export const EMOTIONS = {
  neutral: NEUTRAL,
  surprised: feel({ brow: 1.35, frown: -0.15, wide: 1, smile: -0.1, open: 0.8, round: 0.45 }),
  panic: feel({ brow: 0.8, frown: -0.9, wide: 0.75, smile: -0.65, open: 0.12, spread: 0.5, teeth: 0.6 }),
  confused: feel({ brow: 0.25, frown: 0.1, skew: 1, squint: 0.3, smile: -0.35, spread: -0.2 }),
  happy: feel({ brow: 0.55, frown: -0.1, squint: 0.75, smile: 1, open: 0.22, spread: 0.45, teeth: 0.5 }),
  sad: feel({ brow: 0.35, frown: -1, squint: 0.15, smile: -0.9 }),
  embarrassed: feel({ brow: 0.6, frown: -1.1, squint: 0.5, smile: -0.28, open: 0.05, spread: 0.6, teeth: 0.6 }),
  angry: feel({ brow: -0.55, frown: 1, squint: 0.45, smile: -0.7 }),
};
export type EmotionName = keyof typeof EMOTIONS;
const keys = Object.keys(NEUTRAL) as (keyof Emotion)[];
/** rows [time, name, seconds to get there]; between the rows the face holds */
export const emotions =
  (rows: [number, EmotionName, number?][]) =>
  (t: number): Emotion => {
    const o: Emotion = { ...EMOTIONS[rows[0][1]] };
    for (const [s, name, d = 0.22] of rows.slice(1)) {
      const k = c01((t - s) / d);
      if (k <= 0) break;
      const q = k * k * (3 - 2 * k) + 0.18 * Math.sin(k * Math.PI) * k; // goes a little too far, then settles
      for (const a of keys) o[a] = mixN(o[a], EMOTIONS[name][a], q);
    }
    return o;
  };
/** blinks at a list of times */
export const blinkAt = (t: number, times: number[]) =>
  Math.max(0, ...times.map((k) => (t < k ? c01(1 + (t - k) / 0.06) : c01(1 - (t - k - 0.03) / 0.11))));
/** expression + speech on one face: speech owns the opening while there is sound, the expression keeps the corners */
export const makeFace = (e: Emotion, m: Mouth = CLOSED, loudness = 0, blink = 0, gazeX = 0, gazeY = 0): Face => {
  const s = sm(loudness, 0.08, 0.35);
  return {
    blink,
    gazeX,
    gazeY,
    brow: e.brow + 0.18 * s * (loudness - 0.5),
    frown: e.frown,
    skew: e.skew,
    wide: e.wide,
    squint: e.squint,
    mouth: {
      open: mixN(e.open, m.open * (1 + 0.25 * e.wide) + 0.06 * e.teeth * (1 - m.press), s),
      spread: mixN(e.spread, m.spread + 0.4 * e.spread, s),
      round: mixN(e.round, m.round, s),
      smile: e.smile * (1 - 0.35 * m.round * s),
      teeth: mixN(e.teeth, Math.max(m.teeth, 0.6 * e.teeth * (1 - m.press)), s),
      tongue: m.tongue * s,
      press: m.press * s,
    },
  };
};
