/**
 * Generic family car (MPV shape), no real brand. Real metres, faces -x, left side = +z.
 * Body = one curved surface with real wheel arches; every lamp, door line and grille lies ON that surface.
 * Front wheels steer, all wheels roll by distance, spokes turn into a blur before they can look reversed.
 */
import React, { useMemo } from "react";
import * as THREE from "three";
import { type V3, c01, mixN, sm } from "./core";
import { grid, limb } from "./geometry";
import type { Ride } from "./motion";
import { type Surface, grainSurface, tyreSurface } from "./surfaces";

export const CAR_WHEELBASE = 2.6,
  CAR_WHEEL_RADIUS = 0.31; // wheelbase, wheel radius
const HALF_LENGTH = 2.1,
  HALF_WIDTH = 0.85,
  FRONT_X = -CAR_WHEELBASE / 2,
  REAR_X = CAR_WHEELBASE / 2,
  ARCH = 0.375;
const curve = (p: [number, number][]) => (x: number) => {
  if (x <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++)
    if (x <= p[i][0])
      return mixN(
        p[i - 1][1],
        p[i][1],
        sm(x, p[i - 1][0], p[i][0]) * 0.5 + 0.5 * ((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])),
      );
  return p[p.length - 1][1];
};
const TOP = curve([
    [-2.1, 0.8],
    [-1.9, 0.87],
    [-1.5, 0.95],
    [-0.95, 1.02],
    [0, 1.04],
    [1.6, 1.08],
    [2.1, 1.06],
  ]),
  BOT = curve([
    [-2.1, 0.27],
    [-1.6, 0.21],
    [1.6, 0.22],
    [2.1, 0.32],
  ]);
const signedPow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e),
  superellipse = (v: number, n: number) => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(v)), n)), 1 / n),
  bell = (q: number, c: number, w: number) => Math.exp(-(((q - c) / w) ** 2));
const arch = (x: number) => {
  for (const c of [FRONT_X, REAR_X]) {
    const d = Math.abs(x - c);
    if (d < ARCH) return CAR_WHEEL_RADIUS + Math.sqrt(ARCH * ARCH - d * d);
  }
  return -1;
};
const section = (x: number) => {
  const k = superellipse(x / HALF_LENGTH, 8),
    t = TOP(x),
    b = BOT(x);
  return { c: (t + b) / 2, h: ((t - b) / 2) * k, w: HALF_WIDTH * superellipse(x / HALF_LENGTH, 4.6) };
};
/** creases on the flank: shoulder line, hollow door, wider hips at the wheels */
const flank = (x: number, q: number) =>
  (0.017 * bell(q, 0.5, 0.13) - 0.026 * bell(q, -0.12, 0.32) + 0.012 * bell(q, -0.68, 0.16)) *
    sm(HALF_LENGTH - Math.abs(x), 0.15, 0.7) +
  0.02 * bell(q, 0.05, 0.6) * (bell(x, FRONT_X, 0.4) + bell(x, REAR_X, 0.4));
const halfWidth = (x: number, y: number) => {
  const s = section(x),
    q = s.h > 0 ? (y - s.c) / s.h : 2;
  return Math.abs(q) >= 1 ? 0 : s.w * superellipse(q, 5) + flank(x, q);
};
/** foremost (dir -1) or rearmost (dir 1) point of the body at this height and side */
const bodyEnd = (y: number, z: number, dir: number) => {
  let a = 1.2,
    b = HALF_LENGTH;
  for (let i = 0; i < 26; i++) {
    const m = (a + b) / 2;
    if (halfWidth(dir * m, y) > Math.abs(z)) a = m;
    else b = m;
  }
  return dir * a;
};
/** low = keep only the part below this height, on side k (black sill and bumper edge) */
const skin = (eps: number, closed: boolean, low = 0, k = 1) => {
  const xs: number[] = [];
  for (let i = 0; i <= 210; i++) xs.push(HALF_LENGTH * Math.sin((i / 210 - 0.5) * Math.PI));
  [FRONT_X, REAR_X].forEach((c) =>
    [-1, 1].forEach((s) =>
      xs.push(c + s * (ARCH - 0.0005), c + s * (ARCH + 0.0005), c + s * (ARCH - 0.006), c + s * (ARCH - 0.02)),
    ),
  );
  xs.sort((a, b) => a - b);
  return grid(
    xs.length - 1,
    128,
    (u, v) => {
      const x = xs[Math.round(u * (xs.length - 1))],
        s = section(x),
        lo = s.h > 0 ? Math.max(-1, Math.min(0, (low - s.c) / s.h)) : -1,
        a1 = Math.asin(-Math.pow(-lo, 2.5)),
        b = closed ? mixN(-Math.PI / 2, Math.PI * 1.5, v) : mixN(-Math.PI / 2, a1, v),
        a = closed || k > 0 ? b : Math.PI - b,
        q = signedPow(Math.sin(a), 0.4),
        c = signedPow(Math.cos(a), 0.4),
        z = s.w * c + Math.sign(c) * flank(x, q) * c01(Math.abs(c) * 1.6),
        y = s.c + s.h * q;
      return [x * (1 + eps / HALF_LENGTH), Math.max(y - eps * (q < -0.9 ? 1 : 0), arch(x)), z + Math.sign(z) * eps];
    },
    closed,
  );
};
/** rounded lamp / grille / plate lying on the front or back of the body */
const face = (
  dir: number,
  cy: number,
  cz: number,
  hy: number,
  hz: number,
  eps: number,
  o: { skew?: number; e?: number; taper?: number } = {},
) =>
  grid(
    10,
    64,
    (r, v) => {
      const a = v * Math.PI * 2,
        e = o.e ?? 0.45,
        dz = signedPow(Math.cos(a), e) * r * hz,
        z = cz + dz,
        y =
          cy +
          signedPow(Math.sin(a), e) * r * hy * (1 + (o.taper ?? 0) * (dz / hz)) +
          (o.skew ?? 0) * dz * (Math.sign(cz) || 1);
      return [bodyEnd(y, z, dir) + dir * eps, y, z];
    },
    true,
  );
/** thin strip on the flank, between y0 and y1, x may depend on y */
const strip = (x: (y: number) => number, y0: number, y1: number, w: number, k: number, eps = 0.0055) =>
  grid(60, 2, (u, v) => {
    const y = mixN(y0, y1, u),
      X = x(y) + (v - 0.5) * w;
    return [X, y, k * (halfWidth(X, y) + eps)];
  });
const strake = (x0: number, x1: number, y: (x: number) => number, h: number, k: number, eps = 0.0055) =>
  grid(40, 2, (u, v) => {
    const X = mixN(x0, x1, u),
      Y = y(X) + (v - 0.5) * h;
    return [X, Y, k * (halfWidth(X, Y) + eps)];
  });
/* cabin: rounded plan at every height, v 0 = belt line, 1 = roof edge, above 1 = roof dome */
const cabinPoint = (v: number, a: number, eps = 0): V3 => {
  const k = c01(v),
    over = Math.max(0, v - 1),
    f = mixN(-1.12, -0.4, k) - 0.05 * Math.sin(k * Math.PI),
    r = mixN(1.98, 1.72, k) + 0.05 * Math.sin(k * Math.PI),
    hw = mixN(0.765, 0.615, k) + 0.02 * Math.sin(k * Math.PI),
    s = over > 0 ? Math.cos((over * Math.PI) / 2) : 1,
    xc = (f + r) / 2,
    y = mixN(0.95, 1.6, k) + (over > 0 ? 0.085 * Math.pow(Math.sin((over * Math.PI) / 2), 0.7) : 0);
  const X = xc + ((r - f) / 2 + eps) * signedPow(Math.cos(a), 0.36) * s,
    crown = 0.03 * (1 - ((X - xc) / 1.4) ** 2) * k;
  return [X, y + crown + (over > 0 ? eps : 0), (hw + eps) * signedPow(Math.sin(a), 0.36) * s];
};
const DEG = Math.PI / 180,
  planAngle = (f: number) => Math.acos(Math.sign(f) * Math.pow(Math.abs(f), 1 / 0.36)); // plan angle at a fraction -1..1 of the cabin length
/** window post of a real width: f = place along the cabin (-1..1), w = width in metres */
const post = (f: (v: number) => number, w: number, k: number, eps = 0.005) =>
  grid(20, 4, (u, q) => cabinPoint(mixN(0, 1, u), k * planAngle(f(u) + (q - 0.5) * (w / 1.3)), eps));
const pillar = (a: (v: number) => number, w: number, k: number, v0 = 0, v1 = 1.04, eps = 0.006) =>
  grid(20, 6, (u, q) => {
    const v = mixN(v0, v1, u);
    return cabinPoint(v, k * (a(v) + (q - 0.5) * w), eps);
  });

const useMats = (col: string) =>
  useMemo(() => {
    const paint = grainSurface(5, [3, 2], 0.5, 1, 0.4),
      plast = grainSurface(9, [14, 6], 0.7, 1, 1),
      cast = grainSurface(15, [2, 2], 0.5, 1, 1),
      tyre = tyreSurface(),
      P = (o: THREE.MeshPhysicalMaterialParameters, s: Surface, b: number) =>
        new THREE.MeshPhysicalMaterial({
          side: THREE.DoubleSide,
          ...o,
          bumpMap: s.bumpMap,
          bumpScale: b,
          roughnessMap: s.roughnessMap,
        }),
      glow = (c: [number, number, number]) =>
        new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), toneMapped: false, side: THREE.DoubleSide });
    return {
      paint: P({ color: col, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 }, paint, 0),
      black: P({ color: "#17191c", roughness: 0.72 }, plast, 0.7),
      gloss: P({ color: "#08090b", roughness: 0.18, clearcoat: 1 }, paint, 0),
      gap: new THREE.MeshBasicMaterial({ color: "#050506", side: THREE.DoubleSide }),
      glass: new THREE.MeshPhysicalMaterial({
        color: "#16232b",
        roughness: 0.05,
        metalness: 0.35,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        envMapIntensity: 1.5,
        side: THREE.DoubleSide,
      }),
      chrome: P({ color: "#d3d8dd", metalness: 1, roughness: 0.2 }, cast, 0.1),
      alloy: P({ color: "#b9bec4", metalness: 0.85, roughness: 0.5 }, cast, 0.2),
      iron: P({ color: "#7e848a", metalness: 0.9, roughness: 0.5 }, cast, 0.4),
      tyre: P({ color: "#17181a", roughness: 0.95 }, tyre, 4),
      plate: P({ color: "#e8e9ea", roughness: 0.5 }, plast, 0),
      led: glow([2.2, 2.05, 1.75]),
      red: P(
        {
          color: "#a30d12",
          roughness: 0.12,
          clearcoat: 1,
          emissive: "#ff1208",
          emissiveIntensity: 0.35,
        } as THREE.MeshPhysicalMaterialParameters,
        paint,
        0,
      ),
      amber: glow([1.3, 0.55, 0.06]),
    };
  }, [col]);
type Materials = ReturnType<typeof useMats>;

/** soft streaks that stand in for the spokes at speed */
const streak = () => {
  const N = 256,
    d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const X = x / N - 0.5,
        Y = y / N - 0.5,
        r = Math.hypot(X, Y) * 2,
        a = Math.atan2(Y, X),
        i = (y * N + x) * 4,
        v = 150 + 38 * Math.sin(a * 3 + 1) + 16 * Math.sin(a * 2) + 26 * Math.sin(r * 34) * (r > 0.3 ? 1 : 0);
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255 * c01(0.92 - 0.5 * sm(r, 0.25, 0.8)) * (1 - sm(r, 0.97, 1));
    }
  const t = new THREE.DataTexture(d, N, N);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};
const Wheel: React.FC<{ a: number; v: number; fps: number; m: Materials }> = ({ a, v, fps, m }) => {
  const g = useMemo(() => {
    const pr: THREE.Vector2[] = [];
    for (let i = 0; i <= 34; i++) {
      const q = i / 34,
        z = (q - 0.5) * 0.2,
        k = Math.abs(q - 0.5) * 2;
      pr.push(
        new THREE.Vector2(
          CAR_WHEEL_RADIUS - 0.006 * k * k - 0.075 * Math.pow(Math.max(0, (k - 0.72) / 0.28), 2),
          z * (1 + 0.1 * Math.max(0, 0.9 - k)),
        ),
      );
    }
    const rim = new THREE.LatheGeometry(
      [
        [0.2, 0.096],
        [0.236, 0.1],
        [0.24, 0.094],
        [0.222, 0.085],
        [0.214, 0.05],
        [0.205, -0.09],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      90,
    ).rotateX(Math.PI / 2);
    const sh = new THREE.Shape();
    sh.moveTo(-0.004, 0.035);
    sh.quadraticCurveTo(0.006, 0.12, 0.03, 0.216);
    sh.lineTo(0.062, 0.209);
    sh.quadraticCurveTo(0.036, 0.12, 0.028, 0.03);
    sh.closePath();
    const spoke = new THREE.ExtrudeGeometry(sh, {
      depth: 0.014,
      bevelEnabled: true,
      bevelSize: 0.005,
      bevelThickness: 0.007,
      bevelSegments: 4,
      curveSegments: 16,
    });
    const p = spoke.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setZ(i, p.getZ(i) - 0.03 * Math.sin(c01(Math.hypot(p.getX(i), p.getY(i)) / 0.215) * Math.PI));
    spoke.computeVertexNormals();
    return { tyre: new THREE.LatheGeometry(pr, 100).rotateX(Math.PI / 2), rim, spoke, tex: streak() };
  }, []);
  const step = v / CAR_WHEEL_RADIUS / fps / ((Math.PI * 2) / 5),
    k = sm(step, 0.24, 0.36); // same limit as noStrobe: real spokes are gone before 0.36 of their spacing per frame
  return (
    <group>
      <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={m.iron}>
        <cylinderGeometry args={[0.15, 0.15, 0.02, 48]} />
      </mesh>
      <group rotation={[0, 0, a]}>
        <mesh geometry={g.tyre} material={m.tyre} castShadow />
        <mesh geometry={g.rim} material={m.alloy} castShadow />
      </group>
      {k < 1 && (
        <group rotation={[0, 0, a]}>
          {Array.from({ length: 5 }, (_, i) => (
            <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 5]} position={[0, 0, 0.07]}>
              <mesh geometry={g.spoke} material={m.alloy} castShadow />
              <mesh geometry={g.spoke} material={m.alloy} scale={[-1, 1, 1]} castShadow />
            </group>
          ))}
        </group>
      )}
      {k > 0 && (
        <mesh position={[0, 0, 0.094]} rotation={[0, 0, a * 0.2]}>
          <circleGeometry args={[0.215, 64]} />
          <meshStandardMaterial
            map={g.tex}
            transparent
            opacity={k}
            metalness={0.6}
            roughness={0.4}
            depthWrite={false}
          />
        </mesh>
      )}
      <mesh position={[0, 0, 0.083]} rotation={[Math.PI / 2, 0, 0]} material={m.gloss}>
        <cylinderGeometry args={[0.032, 0.036, 0.03, 32]} />
      </mesh>
    </group>
  );
};

const build = (ev: boolean) => {
  const both = (f: (k: number) => THREE.BufferGeometry) => [f(-1), f(1)],
    doorR = (y: number) => {
      const e = (q: number) => REAR_X - Math.sqrt(Math.max(0, 0.44 ** 2 - (q - CAR_WHEEL_RADIUS) ** 2));
      return y < 0.6 ? e(y) : e(0.6) + 0.155 * (1 - Math.exp((-(y - 0.6) / 0.155) * 0.87));
    };
  const cabin = (v0: number, v1: number, eps: number, n: number) =>
    grid(n, 180, (u, q) => cabinPoint(mixN(v0, v1, u), q * Math.PI * 2, eps), true);
  return {
    body: skin(0, true),
    skirt: [skin(0.006, false, 0.335, 1), skin(0.006, false, 0.335, -1)],
    glass: cabin(-0.12, 1.02, 0, 26),
    roof: cabin(0.93, 2, 0.006, 26),
    paint: both((k) => pillar(() => 134 * DEG, 9 * DEG, k)).concat(both((k) => pillar(() => 53 * DEG, 28 * DEG, k))),
    post: both((k) => post((v) => mixN(-0.17, -0.3, v), 0.1, k)).concat(
      both((k) => post((v) => mixN(0.44, 0.41, v), 0.09, k)),
    ),
    dark: both((k) => pillar(() => 126.5 * DEG, 6 * DEG, k, 0, 1, 0.004)).concat([
      grid(2, 180, (u, q) => cabinPoint(mixN(-0.03, 0.045, u), q * Math.PI * 2, 0.005), true),
    ]),
    gaps: both((k) => strip((y) => -0.78 + 0.05 * sm(y, 0.5, 0.95), 0.33, 0.985, 0.009, k)).concat(
      both((k) => strip(() => 0.2, 0.33, 1.0, 0.009, k)),
      both((k) => strip(doorR, 0.33, 1.02, 0.009, k)),
      both((k) => strake(-0.78, 0.93, () => 0.33, 0.009, k)),
      [
        grid(60, 2, (u, v) => {
          const z = mixN(-0.66, 0.66, u),
            x = -1.86 + 0.16 * z * z + (v - 0.5) * 0.01,
            s = section(x);
          return [x, s.c + s.h * superellipse(z / s.w, 5) + 0.003, z];
        }),
      ],
    ),
    trim: both((k) => strake(-0.92, 0.92, () => 0.4, 0.022, k, 0.006)),
    grille: ev
      ? [face(-1, 0.4, 0, 0.075, 0.5, 0.005)]
      : [face(-1, 0.625, 0, 0.085, 0.42, 0.004, { e: 0.6 }), face(-1, 0.385, 0, 0.06, 0.52, 0.005)],
    slats: ev
      ? [face(-1, 0.735, 0, 0.007, 0.42, 0.006)]
      : [0, 1, 2, 3].map((i) => face(-1, 0.57 + i * 0.037, 0, 0.0055, 0.37 + 0.008 * i, 0.009)),
    lens: both((k) => face(-1, 0.755, k * 0.575, 0.05, 0.165, 0.004, { skew: 0.13, taper: 0.25, e: 0.6 })),
    drl: both((k) => face(-1, 0.72, k * 0.575, 0.0065, 0.15, 0.009, { skew: 0.13 })),
    beam: both((k) => face(-1, 0.768, k * 0.515, 0.02, 0.028, 0.009, { e: 1 })).concat(
      both((k) => face(-1, 0.782, k * 0.61, 0.02, 0.028, 0.009, { e: 1 })),
    ),
    fogs: both((k) => face(-1, 0.42, k * 0.655, 0.05, 0.075, 0.006, { e: 0.6 })),
    amber: both((k) => face(-1, 0.43, k * 0.655, 0.008, 0.05, 0.011)),
    plateF: face(-1, 0.475, 0, 0.05, 0.2, 0.016, { e: 0.2 }),
    tail: both((k) => face(1, 0.88, k * 0.64, 0.085, 0.125, 0.005, { e: 0.5, skew: -0.1 })).concat([
      face(1, 0.93, 0, 0.012, 0.5, 0.005),
    ]),
    plateR: face(1, 0.7, 0, 0.05, 0.2, 0.01, { e: 0.2 }),
    bump: [face(1, 0.4, 0, 0.075, 0.6, 0.008), face(1, 0.7, 0, 0.075, 0.27, 0.004)],
    lip: [FRONT_X, REAR_X].flatMap((c) =>
      [-1, 1].map((k) =>
        grid(48, 8, (u, v) => {
          const a = mixN(0.02, Math.PI - 0.02, u),
            b = v * Math.PI,
            r = ARCH - 0.012 + 0.05 * (0.5 - 0.5 * Math.cos(b)),
            x = c + Math.cos(a) * r,
            y = CAR_WHEEL_RADIUS + Math.sin(a) * r;
          return [x, y, k * (Math.max(0.72, halfWidth(x, Math.max(y, 0.3))) + 0.002 + 0.012 * Math.sin(b))];
        }),
      ),
    ),
    mirror: grid(
      24,
      32,
      (u, v) => {
        const a = u * Math.PI,
          b = v * Math.PI * 2;
        return [
          -0.072 * Math.cos(a) * (Math.cos(a) > 0 ? 1.15 : 0.5),
          0.062 * Math.sin(a) * signedPow(Math.sin(b), 0.75),
          0.105 * Math.sin(a) * signedPow(Math.cos(b), 0.75),
        ];
      },
      true,
    ),
    rail: [-1, 1].map((k) =>
      limb(
        [
          [-0.2, 1.655, k * 0.545],
          [-0.08, 1.71, k * 0.55],
          [0.6, 1.725, k * 0.55],
          [1.3, 1.7, k * 0.545],
          [1.5, 1.64, k * 0.54],
        ],
        [0.014, 0.013, 0.013, 0.013, 0.014],
        40,
        12,
      ),
    ),
    wiper: [
      [205, 176, 0.05, 0.34],
      [183, 152, 0.05, 0.3],
    ].map(([a, b, p, q]) =>
      limb(
        [
          cabinPoint(p, a * DEG, 0.012),
          cabinPoint((p + q) / 2, ((a + b) / 2) * DEG, 0.022),
          cabinPoint(q * 0.6, b * DEG, 0.014),
        ],
        [0.007, 0.006, 0.004],
        20,
        8,
      ),
    ),
    fin: grid(
      12,
      20,
      (u, v) => {
        const a = v * Math.PI * 2,
          k = 1 - u;
        return [1.42 + 0.07 * u * 0.9 + Math.cos(a) * 0.085 * k, 1.7 + 0.065 * u, Math.sin(a) * 0.022 * k];
      },
      true,
    ),
  };
};

/** s = result of ride(), v = speed in m/s now, ev = closed front with a light bar, pitch = nose up in radians while it speeds up */
export const Car: React.FC<{ s: Ride; v: number; color?: string; ev?: boolean; pitch?: number; fps?: number }> = ({
  s,
  v,
  color = "#1d5fae",
  ev = false,
  pitch = 0,
  fps = 30,
}) => {
  const m = useMats(color),
    g = useMemo(() => build(ev), [ev]),
    X = (q: THREE.BufferGeometry | THREE.BufferGeometry[], mat: THREE.Material, shadow = false) =>
      [q].flat().map((o, i) => <mesh key={i} geometry={o} material={mat} castShadow={shadow} receiveShadow />);
  const bob = 0.0025 * Math.sin(s.rear * 5.1) * c01(v / 3);
  return (
    <group position={[s.x, 0, s.z]} rotation={[0, s.yaw, 0]}>
      <group position={[-REAR_X, 0, 0]}>
        {(
          [
            [FRONT_X, 1],
            [FRONT_X, -1],
            [REAR_X, 1],
            [REAR_X, -1],
          ] as const
        ).map(([x, k]) => (
          <group key={`${x}${k}`} position={[x, CAR_WHEEL_RADIUS, k * 0.725]} rotation={[0, x < 0 ? s.steer : 0, 0]}>
            <group rotation={[0, k < 0 ? Math.PI : 0, 0]}>
              <Wheel a={((x < 0 ? s.front : s.rear) / CAR_WHEEL_RADIUS) * k} v={v} fps={fps} m={m} />
            </group>
          </group>
        ))}
        {/* the body leans OUT of the corner on its springs, and lifts its nose when it speeds up */}
        <group position={[0, bob, 0]} rotation={[-s.lean * 0.14, 0, -pitch]}>
          {X(g.body, m.paint, true)}
          {X(g.skirt, m.black)}
          {X(g.glass, m.glass, true)}
          {X(g.roof, m.paint, true)}
          {X(g.paint, m.paint)}
          {X(g.post, m.black)}
          {X(g.dark, m.black)}
          {X(g.gaps, m.gap)}
          {X(g.trim, m.chrome)}
          {X(g.lip, m.black)}
          {[FRONT_X, REAR_X].map((x) => (
            <mesh key={x} position={[x, CAR_WHEEL_RADIUS, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.gap}>
              <cylinderGeometry args={[ARCH - 0.006, ARCH - 0.006, 1.67, 48, 1, true, Math.PI / 2, Math.PI]} />
            </mesh>
          ))}
          <mesh position={[0, 0.5, 0]} material={m.gap}>
            <boxGeometry args={[3.7, 0.5, 1.0]} />
          </mesh>
          {X(g.grille, m.gloss)}
          {X(g.slats, ev ? m.led : m.chrome)}
          {X(g.lens, m.glass)}
          {X(g.drl, m.led)}
          {X(g.beam, m.led)}
          {X(g.fogs, m.gloss)}
          {X(g.amber, m.amber)}
          {X(g.plateF, m.plate)}
          {X(g.bump, m.black)}
          {X(g.tail, m.red)}
          {X(g.plateR, m.plate)}
          {X(g.rail, m.chrome, true)}
          {X(g.wiper, m.black)}
          {X(g.fin, m.gloss, true)}
          {[-1, 1].map((k) => (
            <React.Fragment key={k}>
              <mesh geometry={g.mirror} material={m.paint} position={[-0.7, 1.09, k * 0.93]} castShadow />
              <mesh position={[-0.695, 1.045, k * 0.83]} rotation={[0.5 * k, 0, 0]} material={m.gloss}>
                <boxGeometry args={[0.07, 0.03, 0.16]} />
              </mesh>
              {[0.06, 0.98].map((x) => (
                <group key={x} position={[x, 0.875, k * (halfWidth(x, 0.875) + 0.012)]}>
                  <mesh rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 0.7]} material={m.paint} castShadow>
                    <capsuleGeometry args={[0.014, 0.13, 6, 16]} />
                  </mesh>
                </group>
              ))}
            </React.Fragment>
          ))}
        </group>
      </group>
    </group>
  );
};
