/**
 * Living ground for map cities: grass, soil and paving, pavements, asphalt with lane lines and zebra crossings,
 * trees along the streets and between the houses (never inside a building), and moving traffic.
 * Everything is a pure function of t and all inputs are map metres.
 */
import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { c01, rnd } from "./core";
import { loft } from "./geometry";
import type { Osm } from "./osm";

type XZ = [number, number];
const NOISE = `
float th(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float tn(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(th(i), th(i+vec2(1,0)), f.x), mix(th(i+vec2(0,1)), th(i+vec2(1,1)), f.x), f.y);
}
`;
const PL = `float ti(float x, float a, float b){ return floor(x) * (b - a) + clamp(fract(x) - a, 0.0, b - a); }
float tp(float x, float a, float b){ float w = max(fwidth(x), 1e-4); return clamp((ti(x + 0.5 * w, a, b) - ti(x - 0.5 * w, a, b)) / w, 0.0, 1.0); }
float tg(float x, float c, float h){ float w = max(fwidth(x), 1e-4); return clamp((min(x + 0.5 * w, c + h) - max(x - 0.5 * w, c - h)) / w, 0.0, 1.0); }`;
const hook = (
  m: THREE.MeshStandardMaterial,
  key: string,
  vHead: string,
  vBody: string,
  fHead: string,
  fBody: string,
  u: Record<string, { value: unknown }> = {},
) => {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>\n${vHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${vBody}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\n${fHead}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${fBody}`);
  };
  m.customProgramCacheKey = () => key;
  return m;
};

/** Big ground disc with patches of grass, soil and paving. r, center in metres, green = share of grass 0..1, roofsFrom = from this distance roofs and lanes are painted on, to carry the city to the horizon. */
export const CityGround: React.FC<{
  scale?: number;
  r?: number;
  y?: number;
  center?: XZ;
  green?: number;
  roofsFrom?: number;
}> = ({ scale: k = 1, r = 4000, y = 0, center = [0, 0], green = 0.5, roofsFrom = 0 }) => {
  const m = useMemo(
    () =>
      hook(
        new THREE.MeshStandardMaterial({ roughness: 1 }),
        "ground1",
        "varying vec2 vG; uniform float gk;",
        "vG = (modelMatrix * vec4(transformed, 1.0)).xz * gk;",
        `
varying vec2 vG;
uniform float gh2, gr;
${NOISE}
${PL}
vec3 roofs(vec2 p){
  vec2 B = floor(p / 170.0);
  float q = th(B + 3.0) * 1.2 - 0.6;
  vec2 e = mat2(cos(q), -sin(q), sin(q), cos(q)) * p / vec2(13.0, 17.0), c = floor(e);
  float w = max(fwidth(e.x), fwidth(e.y)), av = smoothstep(0.35, 1.1, w), h = mix(th(c + 7.0), 0.45, av), l = tp(e.x, 0.10, 0.94) * tp(e.y, 0.08, 0.90) * (1.0 - tp(e.y / 5.0, 0.0, 0.12));
  vec3 a = h < 0.42 ? vec3(0.38, 0.17, 0.11) : h < 0.62 ? vec3(0.46, 0.27, 0.19) : h < 0.82 ? vec3(0.42, 0.42, 0.40) : vec3(0.68, 0.66, 0.61);
  a = mix(a, vec3(0.43, 0.32, 0.27), av);
  a *= 0.82 + 0.3 * step(0.5, fract(e.x)) * (1.0 - av) + 0.15 * av;
  return mix(vec3(0.20, 0.205, 0.19), a, l);
}
`,
        `
{
  float a = tn(vG * 0.012) * 0.6 + tn(vG * 0.045 + 9.0) * 0.4, b = tn(vG * 0.3 + 4.0), c = tn(vG * 1.7), far = smoothstep(2.0, 0.3, fwidth(vG.x));
  vec3 paving = vec3(0.36, 0.345, 0.315), soil = vec3(0.34, 0.27, 0.19), grass = mix(vec3(0.085, 0.15, 0.045), vec3(0.17, 0.23, 0.075), b);
  vec3 g = mix(paving, soil, smoothstep(0.52, 0.66, tn(vG * 0.03 + 31.0)) * 0.7);
  g = mix(g, grass, smoothstep(0.62 - 0.3 * gh2, 0.70 - 0.3 * gh2, a + 0.10 * (b - 0.5)));
  if (gr > 0.0) {
    float pk = smoothstep(0.50, 0.58, tn(vG * 0.0042 + 11.0) * 0.7 + tn(vG * 0.02) * 0.3), jl = max(tp(vG.x / 620.0 + 0.08 * tn(vG * 0.004), 0.0, 0.035), tp(vG.y / 540.0 + 0.08 * tn(vG.yx * 0.004), 0.0, 0.035));
    vec3 u = mix(roofs(vG), grass * 1.25, pk * 0.85);
    u = mix(u, vec3(0.15), jl * 0.8);
    g = mix(g, u, smoothstep(gr * 0.9, gr * 1.1, length(vG) + 260.0 * (tn(vG * 0.01) - 0.5)));
  }
  diffuseColor.rgb = g * (0.86 + 0.20 * b + 0.16 * (c - 0.5) * far);
}
`,
        { gk: { value: 1 / k }, gh2: { value: green }, gr: { value: roofsFrom } },
      ),
    [k, green, roofsFrom],
  );
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[center[0] * k, y, center[1] * k]} material={m} receiveShadow>
      <circleGeometry args={[r * k, 96]} />
    </mesh>
  );
};

/** is this point inside or right next to a building? */
const buildingIndex = (d: Osm) => {
  const C = 40,
    G = new Map<string, number[]>();
  d.b.forEach((q, id) => {
    let a = 1e9,
      b = -1e9,
      c = 1e9,
      e = -1e9;
    for (let i = 1; i < q.length; i += 2) {
      a = Math.min(a, q[i]);
      b = Math.max(b, q[i]);
      c = Math.min(c, q[i + 1]);
      e = Math.max(e, q[i + 1]);
    }
    for (let i = Math.floor((a - 3) / C); i <= Math.floor((b + 3) / C); i++)
      for (let j = Math.floor((c - 3) / C); j <= Math.floor((e + 3) / C); j++) {
        const s = `${i}_${j}`;
        (G.get(s) ?? G.set(s, []).get(s)!).push(id);
      }
  });
  const inPolygon = (q: number[], x: number, z: number, r: number) => {
    let o = false;
    const n = (q.length - 1) / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = q[1 + i * 2],
        az = q[2 + i * 2],
        bx = q[1 + j * 2],
        bz = q[2 + j * 2];
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) o = !o;
      const L = (bx - ax) ** 2 + (bz - az) ** 2 || 1,
        u = c01(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L);
      if ((ax + (bx - ax) * u - x) ** 2 + (az + (bz - az) * u - z) ** 2 < r * r) return true;
    }
    return o;
  };
  return (x: number, z: number, r = 2.2) =>
    (G.get(`${Math.floor(x / C)}_${Math.floor(z / C)}`) ?? []).some((id) => inPolygon(d.b[id], x, z, r));
};
const nodeKey = (x: number, z: number) => `${Math.round(x)}_${Math.round(z)}`;

type Way = { w: number; p: XZ[]; L: number; one?: number };
const pts = (q: number[]): XZ[] => {
  const o: XZ[] = [];
  for (let i = 1; i + 1 < q.length; i += 2) o.push([q[i], q[i + 1]]);
  return o;
};
const lengthOf = (p: XZ[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
/** joins map pieces into long streets, so cars do not vanish at every crossing */
const chainWays = (ways: Way[]) => {
  const left = new Set(ways.map((_, i) => i)),
    at = new Map<string, number[]>();
  ways.forEach((q, i) =>
    [q.p[0], q.p[q.p.length - 1]].forEach((e) => {
      const s = nodeKey(...e);
      (at.get(s) ?? at.set(s, []).get(s)!).push(i);
    }),
  );
  const out: Way[] = [];
  const dir = (a: XZ, b: XZ) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  for (const i of [...left].sort((a, b) => ways[b].L - ways[a].L)) {
    if (!left.has(i)) continue;
    left.delete(i);
    let p = ways[i].p.slice();
    for (const side of [0, 1]) {
      if (side) p.reverse();
      for (let g = 0; g < 60; g++) {
        const e = p[p.length - 1],
          u = dir(p[p.length - 2], e);
        let best = -1,
          bs = 0.75,
          bp: XZ[] = [];
        for (const j of at.get(nodeKey(...e)) ?? []) {
          if (!left.has(j)) continue;
          const q = ways[j].p,
            r = nodeKey(...q[0]) === nodeKey(...e) ? q : [...q].reverse(),
            v = dir(r[0], r[1]),
            s = u[0] * v[0] + u[1] * v[1] - (ways[j].w === ways[i].w ? 0 : 0.1);
          if (s > bs) {
            bs = s;
            best = j;
            bp = r;
          }
        }
        if (best < 0) break;
        left.delete(best);
        p = p.concat(bp.slice(1));
      }
    }
    out.push({ w: ways[i].w, p, L: lengthOf(p) });
  }
  return out;
};

/** two carriageways side by side in the map: makes them as wide as the gap between them, and tells on which side the partner is */
const pairCarriageways = (ways: Way[], all: Way[]) => {
  const C = 30,
    G = new Map<string, [XZ, XZ][]>();
  all.forEach(({ p }) =>
    p.slice(1).forEach((b, i) => {
      const a = p[i],
        n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 15) || 1,
        S = new Set<string>();
      for (let j = 0; j <= n; j++)
        S.add(
          `${Math.floor((a[0] + ((b[0] - a[0]) * j) / n) / C)}_${Math.floor((a[1] + ((b[1] - a[1]) * j) / n) / C)}`,
        );
      S.forEach((s) => (G.get(s) ?? G.set(s, []).get(s)!).push([a, b]));
    }),
  );
  return ways.map(({ w, p, L }) => {
    const hit: [number, number][] = [];
    let tot = 0;
    p.slice(1).forEach((b, i) => {
      const a = p[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 4) return;
      const dx = (b[0] - a[0]) / l,
        dz = (b[1] - a[1]) / l,
        n = Math.ceil(l / 20);
      for (let j = 0; j < n; j++) {
        const u = ((j + 0.5) / n) * l,
          x = a[0] + dx * u,
          z = a[1] + dz * u;
        tot += l / n;
        let best = 99;
        for (let ox = -1; ox <= 1; ox++)
          for (let oz = -1; oz <= 1; oz++)
            for (const [q, r] of G.get(`${Math.floor(x / C) + ox}_${Math.floor(z / C) + oz}`) ?? []) {
              const m = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1,
                ex = (r[0] - q[0]) / m,
                ez = (r[1] - q[1]) / m;
              if (Math.abs(dx * ex + dz * ez) < 0.95) continue;
              const v = (x - q[0]) * ex + (z - q[1]) * ez;
              if (v < -2 || v > m + 2) continue;
              const f = (q[0] + ex * v - x) * -dz + (q[1] + ez * v - z) * dx;
              if (Math.abs(f) > 5 && Math.abs(f) < 28 && Math.abs(f) < Math.abs(best)) best = f;
            }
        if (best < 90) hit.push([best, l / n]);
      }
    });
    const len = hit.reduce((s, q) => s + q[1], 0);
    if (!hit.length || len < tot * 0.5 || w < 11) return { w, p, L, one: 0 };
    const md = hit.map((q) => Math.abs(q[0])).sort((a, b) => a - b)[Math.floor(hit.length / 2)],
      sg = hit.reduce((s, q) => s + Math.sign(q[0]) * q[1], 0);
    return { w: Math.max(7, Math.min(w, md - 0.6)), p, L, one: Math.sign(sg) };
  });
};

const buildRibbon = (ways: Way[], deg: Map<string, number>, k: number, y: number, extra: number) => {
  const pos: number[] = [],
    A: number[] = [],
    B: number[] = [],
    nor: number[] = [],
    ix: number[] = [];
  for (const { w, p, L, one } of ways) {
    const oneWay = one ? 2 : 0,
      h = w / 2 + extra,
      js = (deg.get(nodeKey(...p[0])) ?? 0) > 2 ? 1 : 0,
      je = (deg.get(nodeKey(...p[p.length - 1])) ?? 0) > 2 ? 1 : 0;
    let s = 0;
    p.forEach((q, i) => {
      const a = p[Math.max(0, i - 1)],
        b = p[Math.min(p.length - 1, i + 1)];
      if (i) s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
      let dx = b[0] - a[0],
        dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      let mt = 1;
      if (i && i < p.length - 1) {
        const l1 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1;
        mt = Math.min(1.6, 1 / Math.max(0.5, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / l1));
      }
      const e = i === 0 ? -0.35 * w : i === p.length - 1 ? 0.35 * w : 0;
      for (const o of [-1, 1]) {
        pos.push((q[0] + dx * e + dz * o * h * mt) * k, y, (q[1] + dz * e - dx * o * h * mt) * k);
        nor.push(0, 1, 0);
        A.push(o * h, s + e, L, w);
        B.push(js + oneWay, je);
      }
      if (i) {
        const n = pos.length / 3;
        ix.push(n - 4, n - 2, n - 3, n - 2, n - 1, n - 3);
      }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("ra", new THREE.Float32BufferAttribute(A, 4));
  g.setAttribute("rb", new THREE.Float32BufferAttribute(B, 2));
  g.setIndex(ix);
  return g;
};
const createAsphaltMaterial = () =>
  hook(
    new THREE.MeshStandardMaterial({
      roughness: 0.92,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    }),
    "asphalt1",
    "attribute vec4 ra; attribute vec2 rb; varying vec4 vA; varying vec2 vB;",
    "vA = ra; vB = rb;",
    `
varying vec4 vA;
varying vec2 vB;
${NOISE}\n${PL}
`,
    `
{
  float a = vA.x, s = vA.y, L = vA.z, w = vA.w, h = w * 0.5, oneWay = step(1.5, vB.x), ds = mix(1e3, s, vB.x - 2.0 * oneWay), de = mix(1e3, L - s, vB.y), dj = min(ds, de), on = smoothstep(9.0, 10.0, dj);
  float n = floor(w / 3.4 + 0.3), lw = (w - 0.8) / n, x = (a + h - 0.4) / lw;
  vec3 c = vec3(0.062, 0.064, 0.068) * (0.85 + 0.35 * tn(vec2(a * 0.5, s * 0.06)) + 0.12 * tn(vec2(a, s) * 2.3));
  float m = (tg(a, h - 0.45, 0.08) + tg(a, -h + 0.45, 0.08)) * 0.8;
  float inn = step(0.5, x) * step(x, n - 0.5), ctr = step(abs(x - n * 0.5), 0.5) * step(0.5, 1.0 - mod(n, 2.0)) * (1.0 - oneWay);
  m += tp(x + 0.5, 0.5 - 0.07 / lw, 0.5 + 0.07 / lw) * inn * mix(tp(s / 8.0, 0.0, 0.4), 1.0, ctr);
  if (w > 11.0) m = m * on + tp(a / 1.1, 0.0, 0.5) * step(5.0, dj) * step(dj, 8.4) * step(abs(a), h - 0.6);
  else m *= on;
  diffuseColor.rgb = mix(c, vec3(0.62), clamp(m, 0.0, 1.0) * 0.85);
}
`,
  );

// ---------- traffic ----------
const paint = (g: THREE.BufferGeometry, r: number, gg = r, b = r) => {
  const q = g.index ? g.toNonIndexed() : g,
    n = q.attributes.position.count;
  q.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(
      Array.from({ length: n * 3 }, (_, i) => [r, gg, b][i % 3]),
      3,
    ),
  );
  q.deleteAttribute("uv");
  return q;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const wheels = (xs: number[], z: number, r: number) =>
  xs.flatMap((x) =>
    [-1, 1].map((q) =>
      paint(new THREE.CylinderGeometry(r, r, 0.24, 14).rotateX(Math.PI / 2).translate(x, r, q * z), 0.03),
    ),
  );
const vehicleGeometries = (): THREE.BufferGeometry[] => [
  mergeGeometries([
    paint(
      loft(
        [
          { x: -2.1, y: 0.62, h: 0.22, w: 0.74, e: 4 },
          { x: -1.7, y: 0.66, h: 0.36, w: 0.86, e: 4 },
          { x: 0.6, y: 0.64, h: 0.36, w: 0.87, e: 4 },
          { x: 1.7, y: 0.58, h: 0.28, w: 0.84, e: 4 },
          { x: 2.1, y: 0.52, h: 0.18, w: 0.7, e: 4 },
        ],
        3,
        20,
      ),
      1,
    ),
    paint(
      loft(
        [
          { x: -2.0, y: 1.12, h: 0.2, w: 0.72, e: 5 },
          { x: -1.7, y: 1.28, h: 0.36, w: 0.74, e: 5 },
          { x: 0.15, y: 1.28, h: 0.38, w: 0.74, e: 5 },
          { x: 1.05, y: 1.02, h: 0.1, w: 0.72, e: 5 },
        ],
        3,
        20,
      ),
      0.045,
      0.06,
      0.075,
    ),
    paint(
      loft(
        [
          { x: -1.75, y: 1.63, h: 0.05, w: 0.68, e: 5 },
          { x: 0.1, y: 1.66, h: 0.05, w: 0.68, e: 5 },
        ],
        3,
        12,
      ),
      1,
    ),
    paint(box(0.06, 0.12, 1.3, -2.24, 0.72, 0), 0.7, 0.03, 0.02),
    paint(box(0.06, 0.12, 1.3, 2.2, 0.62, 0), 1.6),
    ...wheels([-1.35, 1.35], 0.78, 0.32),
  ])!,
  mergeGeometries([
    paint(box(11, 1.35, 2.5, 0, 1.15, 0), 1),
    paint(box(10.9, 0.95, 2.46, 0, 2.28, 0), 0.04, 0.055, 0.07),
    paint(box(11, 0.4, 2.5, 0, 2.93, 0), 1),
    paint(box(3, 0.25, 1.7, -1.5, 3.2, 0), 0.75),
    ...wheels([-3.4, 3.6], 1.15, 0.48),
  ])!,
  mergeGeometries([
    paint(
      loft(
        [
          { x: -0.8, y: 0.7, h: 0.12, w: 0.14 },
          { x: 0, y: 0.6, h: 0.16, w: 0.15 },
          { x: 0.65, y: 0.8, h: 0.14, w: 0.12 },
        ],
        3,
        10,
      ),
      0.1,
    ),
    paint(
      loft(
        [
          { x: -0.32, y: 0.85, h: 0.14, w: 0.2 },
          { x: -0.15, y: 1.25, h: 0.16, w: 0.22 },
        ],
        3,
        10,
      ),
      1,
    ),
    paint(new THREE.SphereGeometry(0.16, 10, 8).translate(-0.06, 1.58, 0), 0.8),
    ...[-0.65, 0.68].map((x) =>
      paint(new THREE.CylinderGeometry(0.29, 0.29, 0.1, 14).rotateX(Math.PI / 2).translate(x, 0.29, 0), 0.03),
    ),
  ])!,
];
const CAR_COLORS = ["#e9e9e6", "#e9e9e6", "#1c1f24", "#9aa0a6", "#c9ccce", "#7d1f1f", "#27466b", "#d8d2c4", "#3a3d42"],
  BUS_COLORS = ["#1d5fa8", "#e0e4e8", "#d2622a"],
  BIKE_COLORS = ["#1f8f4a", "#1f8f4a", "#2b2f36", "#b03a2e", "#27466b"];
type Car = { r: number; s: number; v: number; o: number; dir: number; j: number; c: string };
const Instances: React.FC<{
  g: THREE.BufferGeometry;
  n: number;
  mats: (o: THREE.Object3D, i: number) => void;
  col?: string[];
  shadow?: boolean;
  mat: THREE.Material;
  tick?: number;
}> = ({ g, n, mats, col, shadow = true, mat, tick = 0 }) => {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    if (!col || !n) return;
    const c = new THREE.Color();
    col.forEach((q, i) => ref.current.setColorAt(i, c.set(q)));
    ref.current.instanceColor!.needsUpdate = true;
    mat.needsUpdate = true;
  }, [col, n, mat]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      mats(o, i);
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [mats, n, tick]);
  return n ? (
    <instancedMesh ref={ref} args={[g, mat, n]} frustumCulled={false} castShadow={shadow} receiveShadow />
  ) : null;
};

const treeGeometry = (det: number) => {
  const blob = (x: number, y: number, z: number, r: number, sd: number) => {
    const q0 = new THREE.IcosahedronGeometry(1, det);
    q0.deleteAttribute("uv");
    q0.deleteAttribute("normal");
    const q = mergeVertices(q0, 1e-3),
      p = q.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(p, i),
        n =
          1 +
          0.15 * Math.sin(v.x * 6 + sd) * Math.sin(v.y * 7) * Math.sin(v.z * 6 + sd * 2) +
          0.07 * Math.sin(v.x * 15 + v.z * 13 + sd);
      p.setXYZ(i, x + v.x * n * r, y + v.y * n * r * 0.8, z + v.z * n * r);
    }
    q.computeVertexNormals();
    const c: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const h =
        0.5 +
        0.55 * c01((p.getY(i) - 0.9) / 1.4) +
        0.12 * Math.sin(p.getX(i) * 23) * Math.sin(p.getZ(i) * 21 + p.getY(i) * 19);
      c.push(h, h, h);
    }
    q.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    return q.toNonIndexed();
  };
  return mergeGeometries([
    blob(0, 1.65, 0, 0.8, 1),
    blob(0.5, 1.45, 0.25, 0.55, 4),
    blob(-0.4, 1.5, -0.35, 0.55, 7),
    paint(new THREE.CylinderGeometry(0.06, 0.09, 1.3, 7).translate(0, 0.6, 0), 1.3, 0.55, 0.45),
  ])!;
};

/**
 * Streets everywhere, plus trees and traffic within `radius` metres of `center`.
 * leftHand = drive on the left, trees = most trees, density = traffic density (1 = normal), skip = no street at (x, z).
 */
export const Streets: React.FC<{
  data: Osm;
  scale?: number;
  t: number;
  leftHand?: boolean;
  center: XZ;
  radius?: number;
  y?: number;
  skip?: (x: number, z: number) => boolean;
  trees?: number;
  density?: number;
}> = ({
  data: d,
  scale: k = 1,
  t,
  leftHand = true,
  center,
  radius = 700,
  y = 0.02,
  skip,
  trees = 4200,
  density = 1,
}) => {
  const [px, pz] = center,
    side = leftHand ? 1 : -1,
    J = useMemo(() => {
      const ways: Way[] = d.r.flatMap((q) => {
        const o: Way[] = [];
        let c: XZ[] = [];
        for (const e of pts(q)) {
          if (skip?.(...e)) {
            if (c.length > 1) o.push({ w: q[0], p: c, L: 0 });
            c = [];
          } else c.push(e);
        }
        if (c.length > 1) o.push({ w: q[0], p: c, L: 0 });
        return o;
      });
      ways.forEach((q) => {
        q.L = lengthOf(q.p);
      });
      const deg = new Map<string, number>();
      ways.forEach((q) =>
        q.p.forEach((e, i) => {
          const s = nodeKey(...e);
          deg.set(s, (deg.get(s) ?? 0) + (i && i < q.p.length - 1 ? 2 : 1));
        }),
      );
      const drawn = pairCarriageways(ways, ways),
        inBuilding = buildingIndex(d),
        near = (x: number, z: number) => Math.hypot(x - px, z - pz) < radius;
      const Rk = 12,
        RG = new Map<string, [XZ, XZ, number][]>();
      ways.forEach(({ p, w }) =>
        p.slice(1).forEach((b, i) => {
          const a = p[i],
            n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Rk);
          const seen = new Set<string>();
          for (let j = 0; j <= n; j++) {
            const x = a[0] + ((b[0] - a[0]) * j) / n,
              z = a[1] + ((b[1] - a[1]) * j) / n;
            for (const ox of [-Rk, 0, Rk])
              for (const oz of [-Rk, 0, Rk]) seen.add(`${Math.floor((x + ox) / Rk)}_${Math.floor((z + oz) / Rk)}`);
          }
          seen.forEach((s) => (RG.get(s) ?? RG.set(s, []).get(s)!).push([a, b, w]));
        }),
      );
      const onRoad = (x: number, z: number, r: number) =>
        (RG.get(`${Math.floor(x / Rk)}_${Math.floor(z / Rk)}`) ?? []).some(([a, b, w]) => {
          const L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1,
            u = c01(((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / L);
          return Math.hypot(a[0] + (b[0] - a[0]) * u - x, a[1] + (b[1] - a[1]) * u - z) < w / 2 + r;
        });
      const tr: { x: number; z: number; s: number; r: number }[] = [],
        add = (x: number, z: number, s: number, i: number) => {
          if (near(x, z) && !skip?.(x, z) && !onRoad(x, z, 1) && !inBuilding(x, z, s * 0.75))
            tr.push({ x, z, s, r: rnd(i + 0.7) * 6.283 });
        };
      ways.forEach(({ w, p }, wi) => {
        let c = 0;
        p.slice(1).forEach((b, i) => {
          const a = p[i],
            L = Math.hypot(b[0] - a[0], b[1] - a[1]),
            dx = (b[0] - a[0]) / (L || 1),
            dz = (b[1] - a[1]) / (L || 1);
          for (; c < L; c += 10 + 4 * rnd(wi + c))
            for (const o of [-1, 1]) {
              const q = wi * 131 + i * 17 + c * 3 + o;
              if (rnd(q) < 0.18) continue;
              const h = o * (w / 2 + 2.3);
              add(a[0] + dx * c + dz * h, a[1] + dz * c - dx * h, 2.3 + 1.6 * rnd(q + 0.4), q);
            }
          c -= L;
        });
      });
      const jl = tr.length;
      for (let i = 0; tr.length < trees + 1500 && i < 16000; i++) {
        const a = rnd(i + 0.13) * 6.283,
          r = radius * Math.sqrt(rnd(i + 0.29));
        add(px + Math.cos(a) * r, pz + Math.sin(a) * r, 2 + 2.6 * rnd(i + 0.51), i);
      }
      tr.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz));
      tr.length = Math.min(tr.length, trees);
      const GREENS = ["#56703f", "#4a633a", "#647a48", "#5f6f3c", "#728052"],
        tc = tr.map((_, i) => GREENS[Math.floor(rnd(i + 0.81) * 5)]);
      const long = pairCarriageways(chainWays(ways), ways).filter((q) => q.L > 60 && q.p.some(([x, z]) => near(x, z))),
        cum = long.map(({ p }) => {
          const o = [0];
          p.slice(1).forEach((q, i) => o.push(o[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])));
          return o;
        }),
        cars: Car[] = [];
      long.forEach(({ w, L, one }, r) => {
        const n = one ? Math.max(2, Math.floor((w - 0.8) / 3.4 + 0.3)) : Math.max(1, Math.floor((w - 1) / 6.6));
        for (const dir of one ? [one * side] : [-1, 1])
          for (let l = 0; l < n; l++) {
            const v = 8 + 5 * rnd(r * 7 + l * 3 + dir),
              o = one ? ((l + 0.5) / n - 0.5) * (w - 0.8) : side * ((l + 0.5) / n) * (w / 2 - 0.4),
              gap = (one || w > 14 ? 19 : w > 10 ? 28 : 46) / density,
              m = Math.floor(L / gap);
            for (let i = 0; i < m && cars.length < 3600; i++) {
              const q = r * 977 + l * 61 + dir * 13 + i;
              if (rnd(q) < 0.22) continue;
              const z = rnd(q + 0.33),
                j = z < 0.05 && w > 11 ? 1 : z < 0.42 ? 2 : 0,
                P = [CAR_COLORS, BUS_COLORS, BIKE_COLORS][j];
              cars.push({
                r,
                s: (i + 0.55 * rnd(q + 0.6)) * gap,
                v,
                o: o + (j === 2 ? 1.1 * (rnd(q + 0.2) - 0.5) : 0),
                dir,
                j,
                c: P[Math.floor(rnd(q + 0.9) * P.length)],
              });
            }
          }
      });
      return {
        roads: buildRibbon(drawn, deg, k, y, 0),
        pavement: buildRibbon(drawn, deg, k, y * 0.5, 2.6),
        tr,
        tc,
        jl,
        long,
        cum,
        cars: [0, 1, 2].map((j) => cars.filter((c) => c.j === j)),
      };
    }, [d, k, px, pz, radius, y, trees, density, side]);
  const M = useMemo(
    () => ({
      asphalt: createAsphaltMaterial(),
      pavement: new THREE.MeshStandardMaterial({
        color: "#a39d92",
        roughness: 0.95,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -4,
      }),
      trees: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
      vehicle: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.15 }),
      g: vehicleGeometries(),
      p1: treeGeometry(5),
      p2: treeGeometry(2),
    }),
    [],
  );
  const NEAR = 260,
    nn = Math.min(J.tr.length, NEAR),
    pos = useMemo(
      () => (from: number) => (o: THREE.Object3D, i: number) => {
        const q = J.tr[from + i];
        o.position.set(q.x * k, y * 0.5, q.z * k);
        o.rotation.set(0, q.r, 0);
        o.scale.set(q.s * k * 1.15, q.s * k * (1 + 0.25 * rnd(i + from)), q.s * k * 1.15);
      },
      [J, k, y],
    ),
    a = useMemo(() => pos(0), [pos]),
    b = useMemo(() => pos(nn), [pos, nn]),
    ca = useMemo(() => J.tc.slice(0, nn), [J, nn]),
    cb = useMemo(() => J.tc.slice(nn), [J, nn]),
    cc = useMemo(() => J.cars.map((q) => q.map((c) => c.c)), [J]);
  const move = useMemo(
      () =>
        J.cars.map((list) => (o: THREE.Object3D, i: number) => {
          const c = list[i],
            { p, L } = J.long[c.r],
            cu = J.cum[c.r];
          let s = (((c.s + c.v * tt.current) % L) + L) % L;
          const e = c01(Math.min(s, L - s) / 6);
          if (c.dir < 0) s = L - s;
          let lo = 0,
            hi = cu.length - 1;
          while (hi - lo > 1) {
            const m = (lo + hi) >> 1;
            if (cu[m] <= s) lo = m;
            else hi = m;
          }
          const A = p[lo],
            B = p[lo + 1],
            l = cu[lo + 1] - cu[lo] || 1,
            u = (s - cu[lo]) / l,
            dx = ((B[0] - A[0]) / l) * c.dir,
            dz = ((B[1] - A[1]) / l) * c.dir;
          o.position.set((A[0] + (B[0] - A[0]) * u + dz * c.o) * k, y, (A[1] + (B[1] - A[1]) * u - dx * c.o) * k);
          o.rotation.set(0, Math.atan2(-dz, dx), 0);
          o.scale.setScalar(Math.max(1e-4, k * e));
        }),
      [J, k, y],
    ),
    tt = useRef(t);
  tt.current = t;
  return (
    <>
      <mesh geometry={J.pavement} material={M.pavement} receiveShadow frustumCulled={false} />
      <mesh geometry={J.roads} material={M.asphalt} receiveShadow frustumCulled={false} renderOrder={1} />
      <Instances g={M.p1} n={nn} mats={a} col={ca} mat={M.trees} />
      <Instances g={M.p2} n={J.tr.length - nn} mats={b} col={cb} mat={M.trees} />
      {J.cars.map((q, j) => (
        <Instances key={j} g={M.g[j]} n={q.length} mats={move[j]} col={cc[j]} mat={M.vehicle} tick={t} />
      ))}
    </>
  );
};
