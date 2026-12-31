/** Procedural surface textures: colour variation, bump (height) and uneven shine. Tileable, made once, no random(). */
import * as THREE from "three";
import { c01, mixN, rnd } from "./core";
const N = 512;
const field = (periods: number[], seed: number, gain = 0.5) => {
  const o = new Float32Array(N * N);
  let a = 1,
    tot = 0;
  periods.forEach((P, q) => {
    const g = new Float32Array(P * P);
    for (let i = 0; i < P * P; i++) g[i] = rnd(i * 1.37 + seed * 91 + q * 1013);
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * P,
        y0 = Math.floor(fy),
        ty = fy - y0,
        sy = ty * ty * (3 - 2 * ty),
        r0 = (y0 % P) * P,
        r1 = ((y0 + 1) % P) * P;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * P,
          x0 = Math.floor(fx),
          tx = fx - x0,
          sx = tx * tx * (3 - 2 * tx),
          a0 = x0 % P,
          a1 = (x0 + 1) % P;
        o[y * N + x] += a * mixN(mixN(g[r0 + a0], g[r0 + a1], sx), mixN(g[r1 + a0], g[r1 + a1], sx), sy);
      }
    }
    tot += a;
    a *= gain;
  });
  for (let i = 0; i < o.length; i++) o[i] /= tot;
  return o;
};
const tex = (px: (i: number) => [number, number, number], srgb: boolean, rep: [number, number]) => {
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const c = px(i);
    d[i * 4] = 255 * c01(c[0]);
    d[i * 4 + 1] = 255 * c01(c[1]);
    d[i * 4 + 2] = 255 * c01(c[2]);
    d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 16;
  t.repeat.set(...rep);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const g3 = (v: number): [number, number, number] => [v, v, v];
const S = (x: number, a: number, b: number) => {
  const k = c01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
export type Surface = { map?: THREE.Texture; bumpMap: THREE.Texture; roughnessMap: THREE.Texture };
/** asphalt: fine stones + worn patches. wet 0 = dry, 1 = after rain with puddles that mirror the sky */
export const asphaltSurface = (rep: [number, number], wet = 0): Surface => {
  const big = field([3, 6, 12, 24], 3),
    fine = field([128, 256], 7, 1.8),
    mid = field([16, 32, 64], 11),
    spot = (i: number) => S(big[i] + 0.12 * (mid[i] - 0.5), 0.5, 0.6),
    puddle = (i: number) => spot(i) * wet;
  return {
    map: tex(
      (i) => {
        const w = puddle(i),
          k =
            (0.32 + 0.24 * (fine[i] - 0.5) + 0.1 * (mid[i] - 0.5)) *
            mixN(1, 0.42, w) *
            (1 - 0.13 * spot(i) * (1 - wet));
        return [k, k * 1.01, k * 1.05];
      },
      true,
      rep,
    ),
    bumpMap: tex((i) => g3(mixN(fine[i], 0.42, puddle(i))), false, rep),
    roughnessMap: tex((i) => g3(mixN(0.8 + 0.3 * (fine[i] - 0.5), 0.05, puddle(i))), false, rep),
  };
};
/** paint, plastic or cast metal: tiny grain + dull smudges between shiny spots */
export const grainSurface = (seed: number, rep: [number, number], lo: number, hi: number, grain = 1): Surface => {
  const s = field([4, 9, 21, 47], seed),
    f = field([90, 200], seed + 5, 0.7);
  return {
    bumpMap: tex((i) => g3(0.5 + (f[i] - 0.5) * grain), false, rep),
    roughnessMap: tex((i) => g3(mixN(lo, hi, S(s[i], 0.36, 0.64))), false, rep),
  };
};
/** bricks: each one has its own colour, sunk mortar */
export const brickSurface = (rep: [number, number]): Surface => {
  const R = 12,
    Q = 6,
    f = field([64, 128, 256], 31, 0.7),
    d = field([5, 11], 37),
    at = (i: number) => {
      const x = (i % N) / N,
        y = Math.floor(i / N) / N,
        r = Math.floor(y * R),
        u = x * Q + (r % 2) * 0.5,
        c = Math.floor(u) % Q,
        fx = u - Math.floor(u),
        fy = y * R - r,
        e = Math.min(Math.min(fx, 1 - fx) * 2.1, Math.min(fy, 1 - fy));
      return { id: r * 17 + c * 5, k: S(e, 0.05, 0.12) };
    };
  return {
    map: tex(
      (i) => {
        const { id, k } = at(i),
          v = 0.72 + 0.5 * rnd(id) + 0.25 * (f[i] - 0.5) - 0.25 * d[i],
          h = rnd(id + 0.5);
        return [mixN(0.56, (0.62 + 0.1 * h) * v, k), mixN(0.53, (0.31 + 0.07 * h) * v, k), mixN(0.48, 0.23 * v, k)];
      },
      true,
      rep,
    ),
    bumpMap: tex((i) => g3(at(i).k * 0.75 + 0.25 * f[i]), false, rep),
    roughnessMap: tex((i) => g3(0.75 + 0.3 * (f[i] - 0.5)), false, rep),
  };
};
/** tyre: grooves around + slanted sipes */
export const tyreSurface = (): Surface => {
  const h = (i: number) => {
    const v = (Math.floor(i / N) / N) * 1,
      u = (i % N) / N,
      a = Math.abs(v - 0.5) * 2,
      groove = Math.abs(a - 0.13) < 0.035 ? 0 : 1,
      p = (u * 56 + a * 2.2) % 1;
    return a > 0.62 ? 0.72 : groove * (a > 0.2 && p < 0.24 ? 0.15 : 1);
  };
  const f = field([64, 160], 41);
  return {
    bumpMap: tex((i) => g3(h(i) * 0.9 + 0.1 * f[i]), false, [1, 1]),
    roughnessMap: tex((i) => g3(0.72 + 0.3 * (f[i] - 0.5)), false, [1, 1]),
  };
};
