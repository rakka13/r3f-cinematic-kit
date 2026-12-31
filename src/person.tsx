/**
 * A cartoon person: melted skins for head, hands with jointed fingers, arms, legs, shirt and shorts, eyes with lids
 * and iris, a mouth that talks. Own design, no real person. To change the skin colour, edit TONE.
 */
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { type V3, c01, mixN, sm } from "./core";
import { RUN, WALK, runFoot, twoBone, walkFoot } from "./gait";
import {
  type P,
  type Paint,
  type Sdf,
  bar,
  block,
  both,
  carve,
  chain,
  egg,
  marked,
  melt,
  skin,
  slice,
  smax,
  smin,
} from "./sdf";
import { CLOSED, type Mouth, type Face } from "./speech";

export const HEAD_HEIGHT = 0.33; // height of the head in metres, about 5 heads tall
const lin = (h: string) => new THREE.Color(h);
/* shades of one skin colour */
const TONE = {
  base: lin("#b8764c"),
  light: lin("#cc8b5e"),
  warm: lin("#bf6247"),
  dark: lin("#8f5434"),
  lips: lin("#a4523f"),
  nail: lin("#dba488"),
};
const blob = (x: number, y: number, z: number, c: P, r: number) =>
  Math.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) / (r * r));

/** smooth curve through the points, n steps per span */
const smoothLine = (p: P[], n: number): P[] =>
  new THREE.CatmullRomCurve3(
    p.map((q) => new THREE.Vector3(...q)),
    false,
    "centripetal",
  )
    .getPoints((p.length - 1) * n)
    .map((q) => q.toArray() as P);
const blendRadii = (r: number[], n: number) =>
  Array.from({ length: (r.length - 1) * n + 1 }, (_, i) => {
    const a = Math.min(r.length - 2, Math.floor(i / n));
    return mixN(r[a], r[a + 1], i / n - a);
  });

/* ---------- head, 1 unit = head height, looks to +z ---------- */
const EYE: P = [0.142, 0.0, 0.292],
  ER = 0.098;
const headShape = (() => {
  const lip = (y: number, z: number, r: number): Sdf =>
    chain(
      [
        [0, y, z],
        [0.06, y + 0.005, z - 0.016],
        [0.125, y + 0.034, z - 0.07],
      ],
      [r, r * 0.92, r * 0.35],
      0.004,
    );
  const skull = melt(0.16, egg([0, 0.15, -0.05], [0.37, 0.345, 0.415]), egg([0, -0.13, 0.06], [0.285, 0.33, 0.3]));
  const faceShape = both(
    melt(
      0.075,
      melt(0.11, skull, egg([0, -0.38, 0.19], [0.095, 0.08, 0.085]), egg([0.2, -0.225, 0.02], [0.1, 0.12, 0.13])),
      egg([0.185, -0.125, 0.215], [0.125, 0.105, 0.115]),
      bar([0, 0.105, 0.325], [0.2, 0.115, 0.27], 0.045, 0.035),
    ),
  );
  const socket = both(egg([0.145, 0.0, 0.42], [0.115, 0.088, 0.105]));
  const nose = melt(
    0.035,
    bar([0, 0.06, 0.335], [0, -0.075, 0.41], 0.03, 0.043),
    egg([0, -0.098, 0.42], [0.06, 0.05, 0.052]),
    both(egg([0.052, -0.113, 0.378], [0.034, 0.032, 0.04])),
  );
  const opening = both(egg([0.027, -0.15, 0.413], [0.017, 0.012, 0.022])),
    mouth = both(
      chain(
        [
          [0, -0.245, 0.4],
          [0.065, -0.239, 0.383],
          [0.142, -0.205, 0.315],
        ],
        [0.0075, 0.0075, 0.008],
        0.003,
      ),
    );
  const lips = both(melt(0.012, lip(-0.229, 0.355, 0.0185), lip(-0.262, 0.35, 0.0225)));
  const throat = bar([0, -0.3, -0.07], [0, -0.62, -0.1], 0.168, 0.175);
  const all: Sdf = (x, y, z) => {
    let d = smax(faceShape(x, y, z), -socket(x, y, z), 0.05);
    d = smin(d, nose(x, y, z), 0.05);
    d = smin(d, lips(x, y, z), 0.028);
    d = smax(d, -mouth(x, y, z), 0.012);
    d = smax(d, -opening(x, y, z), 0.012);
    return smin(d, throat(x, y, z), 0.1);
  };
  /* ear in its own plane: u = front, v = up, w = away from the head. Rim, inner fold, bowl, tragus and lobe */
  let ex = 0.3;
  while (all(ex, -0.03, -0.045) < 0 && ex < 0.5) ex += 0.001;
  const rim = chain(
    smoothLine(
      [
        [0.03, 0.002, 0.004],
        [0.052, 0.045, 0.01],
        [0.038, 0.098, 0.014],
        [-0.008, 0.122, 0.018],
        [-0.052, 0.098, 0.021],
        [-0.07, 0.042, 0.021],
        [-0.062, -0.018, 0.018],
        [-0.042, -0.066, 0.013],
        [-0.016, -0.1, 0.008],
      ],
      4,
    ),
    Array(33).fill(0.0125),
    0,
  );
  const fold = chain(
      smoothLine(
        [
          [0.004, 0.078, 0.008],
          [-0.026, 0.045, 0.012],
          [-0.036, 0, 0.013],
          [-0.028, -0.04, 0.012],
          [-0.004, -0.064, 0.01],
        ],
        3,
      ),
      Array(13).fill(0.0095),
      0,
    ),
    earlobe = egg([-0.002, -0.1, 0.002], [0.036, 0.036, 0.017]),
    tragus = egg([0.045, -0.02, 0.01], [0.015, 0.024, 0.016]);
  const auricle = carve(
      egg([-0.006, 0.004, 0], [0.066, 0.116, 0.017]),
      egg([0.004, -0.012, 0.022], [0.034, 0.046, 0.03]),
      0.012,
    ),
    earRoot = egg([0.012, -0.005, -0.03], [0.04, 0.075, 0.04]);
  const earShape: Sdf = (u, v, w) => {
    let d = smin(auricle(u, v, w), earRoot(u, v, w), 0.02);
    d = smin(d, fold(u, v, w), 0.012);
    d = smin(d, rim(u, v, w), 0.01);
    d = smin(d, earlobe(u, v, w), 0.018);
    return smin(d, tragus(u, v, w), 0.012);
  };
  const inv = new THREE.Matrix4()
    .makeTranslation(ex + 0.024, -0.022, -0.055)
    .multiply(new THREE.Matrix4().makeRotationX(-0.16))
    .multiply(new THREE.Matrix4().makeRotationY(-0.45))
    .multiply(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)),
    )
    .invert().elements; // mirrored axes: keep it a matrix, a quaternion cannot hold a mirror
  const ear: Sdf = (x, y, z) => {
    const a = Math.abs(x);
    return (
      smin(
        all(a, y, z),
        earShape(
          inv[0] * a + inv[4] * y + inv[8] * z + inv[12],
          inv[1] * a + inv[5] * y + inv[9] * z + inv[13],
          inv[2] * a + inv[6] * y + inv[10] * z + inv[14],
        ),
        0.022,
      ) - 0.0016
    );
  }; // a hair above the head skin, so the two never flicker
  /* ---- the same head with a talking mouth: jaw drops (space is stretched below the lips), lips follow two curves, the gap between them is carved out ---- */
  const chin = melt(
      0.11,
      skull,
      egg([0, -0.38, 0.19], [0.095, 0.08, 0.085]),
      egg([0.2, -0.225, 0.02], [0.1, 0.12, 0.13]),
    ),
    browBone = bar([0, 0.105, 0.325], [0.2, 0.115, 0.27], 0.045, 0.035);
  const talking = (m: Mouth) => {
    const o = m.open,
      w = 0.127 * (1 + 0.2 * m.spread + 0.16 * Math.max(0, m.smile) - 0.4 * m.round - 0.06 * o),
      yU = -0.229 + 0.026 * o + 0.018 * m.teeth + (m.smile > 0 ? 0.004 : -0.012) * m.smile - 0.004 * m.press,
      yL = -0.262 - 0.135 * o + 0.007 * m.press - 0.004 * m.teeth + 0.008 * c01(-m.smile),
      yC = -0.206 + (m.smile > 0 ? 0.05 : 0.075) * m.smile - 0.045 * o - 0.012 * m.round,
      forward = 0.036 * m.round;
    const rounding = c01(0.75 * o + 0.8 * m.round),
      zc = (x: number) => 0.355 - 4.45 * x * x + forward * (1 - Math.min(1, (x / 0.15) ** 2)),
      u3 = (u: number) => mixN(1 - u ** 2.4, Math.sqrt(Math.max(0, 1 - u * u)), rounding),
      Y = (x: number, y0: number) => yC + (y0 - yC) * u3(Math.min(1, x / w));
    const U = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.69, 0.77, 0.84, 0.9, 0.95, 0.98, 1],
      lipLine = (y0: number, r: number, setBack: number): Sdf =>
        chain(
          U.map((u) => [u * w, Y(u * w, y0), zc(u * w) - setBack * (1 - u * u)] as P),
          U.map((u) => r * mixN(1, mixN(0.4, 0.62, c01(o + m.round)), u ** 2.2)),
          0,
        );
    const rU = 0.0185 * (1 + 0.12 * m.round - 0.22 * m.press - 0.1 * o),
      rL = 0.0225 * (1 + 0.12 * m.round - 0.25 * m.press - 0.12 * o),
      lips2 = both(melt(0.01, lipLine(yU, rU, 0), lipLine(yL, rL, 0.022 * o))),
      kX = w + 0.065,
      kA = Math.max(yU, yC) + 0.065,
      kB = Math.min(yL, yC) - 0.07;
    const lipsNear: Sdf = (x, y, z) => (Math.abs(x) > kX || y > kA || y < kB || z < 0.16 ? 1 : lips2(x, y, z)); // nothing to feel for further away
    const depth = 0.006 - 0.135 * sm(o + 0.5 * m.teeth, 0.02, 0.22),
      drop = 0.088 * o,
      cheeks = both(
        egg(
          [0.185 + 0.006 * m.smile - 0.01 * m.round, -0.125 + 0.024 * m.smile - 0.012 * o, 0.215 + 0.014 * m.smile],
          [0.125, 0.105 - 0.008 * o, 0.115],
        ),
      ),
      smileFold = both(
        chain(
          [
            [0.1, -0.135, 0.355],
            [0.145, -0.16, 0.318],
            [w + 0.042, yC - 0.012, zc(w) - 0.03],
          ],
          [0.001, 0.001, 0.001],
          0,
        ),
      );
    /* < 0 between the lips */
    const gap = (x: number, y: number) => {
      const a = Math.abs(x),
        t = Y(a, yU) - rU * 0.55,
        b = Y(a, yL) + rL * 0.55;
      return Math.max(Math.abs(y - (t + b) / 2) - Math.max((t - b) / 2, 0.0036 * (1 - (a / w) ** 4)), (a - w) * 0.9);
    };
    const f: Sdf = (x, y, z) => {
      const a = Math.abs(x),
        y2 = y < -0.235 && z > -0.12 ? y + drop * sm(-0.235 - y, 0, 0.13) * sm(z, -0.12, 0.08) : y;
      let d = smin(smin(chin(a, y2, z), cheeks(x, y, z), 0.075), browBone(a, y, z), 0.075);
      d = smax(d, -socket(x, y, z), 0.05);
      d = smin(d, nose(x, y, z), 0.05);
      if (z > 0.1 && y < -0.06 && a < 0.3) {
        const l = m.smile > 0 ? smileFold(x, y, z) : 1;
        d += 0.0085 * c01(m.smile) * Math.exp(-((l / 0.022) ** 2));
        d = smin(d, lipsNear(x, y, z), 0.028);
        d = smax(d, -Math.max(gap(x, y), zc(a) + depth - z), 0.009);
      }
      d = smax(d, -opening(x, y, z), 0.012);
      return smin(d, throat(x, y, z), 0.1);
    };
    return {
      f,
      lips: lipsNear,
      /* < 0 = dark inside of the mouth */ dark: (x: number, y: number, z: number) =>
        Math.max(gap(x, y) - 0.01 * sm(zc(Math.abs(x)) - z, 0, 0.02), 0.2 * (z - zc(Math.abs(x)) - 0.03)),
    };
  };
  return { all, lips, skull, ear, talking };
})();
const paintHead: Paint = (x, y, z, _a, ny, _c, o) => {
  paintHeadBase(x, y, z, ny, o);
  if (z > 0.2) o.lerp(TONE.lips, 0.85 * (1 - sm(headShape.lips(x, y, z), 0.002, 0.012)));
};
const paintHeadBase = (x: number, y: number, z: number, ny: number, o: THREE.Color) => {
  o.copy(TONE.base).lerp(TONE.light, 0.35 * c01(ny) + 0.35 * blob(x, y, z, [0, 0.2, 0.35], 0.2));
  const ax = Math.abs(x);
  o.lerp(
    TONE.warm,
    Math.min(
      0.75,
      0.6 * blob(ax, y, z, [0.2, -0.12, 0.3], 0.1) +
        0.5 * blob(ax, y, z, [0, -0.1, 0.5], 0.06) +
        0.6 * blob(ax, y, z, [0.41, 0, 0], 0.1),
    ),
  );
  o.lerp(TONE.dark, 0.3 * blob(ax, y, z, [0.142, 0.075, 0.37], 0.05) + 0.25 * blob(ax, y, z, [0, -0.42, 0.1], 0.13));
  return o;
};
/** head skin for one mouth shape: [part that never moves (kept), lower face, mouth area with a finer net]. All lie on the same surface and overlap by a hair, so there is no seam */
const LO: P = [-0.47, -0.66, -0.52],
  HI: P = [0.47, 0.54, 0.56],
  ST = 0.0125,
  MOUTH_BOX: [P, P] = [
    [-0.21, -0.5, 0.09],
    [0.21, -0.145, 0.46],
  ],
  LOWER_BOX: [P, P] = [
    [LO[0], LO[1], LO[2] + 31 * ST],
    [HI[0], LO[1] + 62 * ST, HI[2]],
  ];
const cutOut = (g: THREE.BufferGeometry, [a, b]: [P, P], e: number) => {
  const p = g.attributes.position,
    q = g.index!.array,
    rest: number[] = [],
    inside = (i: number) => {
      const v = [p.getX(i), p.getY(i), p.getZ(i)];
      return v.every((n, k) => (n > a[k] + e || a[k] <= LO[k]) && (n < b[k] - e || b[k] >= HI[k]));
    };
  for (let i = 0; i < q.length; i += 3)
    if (!(inside(q[i]) && inside(q[i + 1]) && inside(q[i + 2]))) rest.push(q[i], q[i + 1], q[i + 2]);
  g.setIndex(rest);
  return g;
};
let FIXED: THREE.BufferGeometry | null = null;
export const faceSkin = (m: Mouth): THREE.BufferGeometry[] => {
  const recipe = (n: Mouth) => {
    const k = headShape.talking(n),
      paint: Paint = (x, y, z, _a, ny, _c, o) => {
        paintHeadBase(x, y, z, ny, o);
        if (z > 0.08 && y < -0.1) {
          if (Math.abs(x) < 0.21) o.lerp(TONE.lips, 0.85 * (1 - sm(k.lips(x, y, z), 0.003, 0.013)));
          return k.dark(x, y, z);
        }
        return 0.1;
      };
    return [k.f, paint] as const;
  };
  if (!FIXED) {
    const [f, paint] = recipe(CLOSED);
    FIXED = cutOut(skin(f, LO, HI, ST, paint, 0.05, 0.62), LOWER_BOX, 2.5 * ST);
  }
  const [f, paint] = recipe(m);
  return [
    FIXED,
    cutOut(skin(f, LOWER_BOX[0], LOWER_BOX[1], ST, paint, 0.05, 0.62), MOUTH_BOX, 0.014),
    skin(f, MOUTH_BOX[0], MOUTH_BOX[1], 0.0052, paint, 0.05, 0.62),
  ];
};
/** upper teeth (fixed) and lower teeth + tongue (move with the jaw) */
const teethSdf = (y: number, h: number, z0: number, n: number): Sdf => {
  const W = 0.026,
    f = Array.from({ length: n }, (_, i) => {
      const a = (i + 0.5) * W,
        z = z0 - 4.6 * a * a,
        l = h * (i === 0 ? 1 : i === 1 ? 0.93 : 0.97);
      return { x: a, z, l, r: Math.atan(9.2 * a) };
    });
  return (x, yy, z) => {
    const ax = Math.abs(x);
    let d = 9;
    for (const q of f) {
      const c = Math.cos(q.r),
        s = Math.sin(q.r),
        dx = ax - q.x,
        dz = z - q.z,
        u = dx * c - dz * s,
        v = dx * s + dz * c;
      const a = Math.abs(u) - (W / 2 / c - 0.0065),
        b = Math.abs(yy - y) - q.l / 2 + 0.006,
        e = Math.abs(v) - 0.004;
      d = smin(
        d,
        Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(e, 0)) + Math.min(0, Math.max(a, b, e)) - 0.006,
        0.003,
      );
    }
    return d;
  };
};
const hair: Sdf = (x, y, z) => {
  const ax = Math.abs(x),
    top = egg([0, 0.19, -0.055], [0.4, 0.365, 0.45])(x, y, z),
    quiff = egg([0.03, 0.43, 0.13], [0.27, 0.115, 0.26])(x, y, z);
  let d = smin(top, quiff, 0.1);
  const s = c01((y - 0.15) / 0.2),
    flow = x * 34 + 9 * z * (0.6 + x) + 2.2 * Math.sin(z * 7 + x * 3);
  d +=
    (0.011 * Math.sin(flow) + 0.005 * Math.sin(flow * 2.3 + 1)) * s +
    0.0012 * Math.sin(Math.atan2(ax, z) * 60) * (1 - s);
  const hairline = 0.255 - 0.35 * Math.max(0, ax - 0.2) + 0.02 * Math.sin(x * 21); // hairline in front, side burns before the ear, neck line behind
  const faceShape = Math.max(-(z - (0.1 + 0.02 * Math.sin(y * 30))), -(hairline - y)),
    lower = z > -0.02 ? -0.02 : z > -0.1 ? 0.09 : -0.2;
  return smax(smax(d, -Math.max(faceShape, -10), 0.03), lower - y, 0.03);
};
const paintHair: Paint = (x, y, z, _a, ny, _c, o) => {
  o.set("#1a1310").lerp(
    lin("#4a3426"),
    0.35 * c01(ny) + 0.25 * c01(0.5 + 0.5 * Math.sin(x * 34 + 9 * z * (0.6 + x) + 2.2 * Math.sin(z * 7 + x * 3))),
  );
};

/* ---------- hands in metres ---------- */
const NAILS =
  (tips: [P, P][]): Paint =>
  (x, y, z, nx, ny, nz, o) => {
    o.copy(TONE.base).lerp(TONE.light, 0.13);
    let k = 0,
      w = 0;
    for (const [c, n] of tips) {
      const d = Math.hypot(x - c[0], y - c[1], z - c[2]);
      w = Math.max(w, 0.35 * Math.exp(-((d / 0.014) ** 2)));
      if (nx * n[0] + ny * n[1] + nz * n[2] > 0.55) k = Math.max(k, 1 - sm(d, 0.0058, 0.0068));
    }
    o.lerp(TONE.warm, w).lerp(TONE.nail, k);
  };
/** flat wrist (wider than thick) from a to b; side = half the extra width. Hand and forearm use the same one, so they meet */
const flatWrist = (
  a: THREE.Vector3,
  b: THREE.Vector3,
  lat: THREE.Vector3,
  wa: number,
  wb: number,
  ra: number,
  rb: number,
): Sdf => {
  const q = (p: THREE.Vector3, w: number) => p.clone().addScaledVector(lat, w).toArray() as P;
  return melt(0.004, bar(q(a, wa), q(b, wb), ra, rb), bar(q(a, 0), q(b, 0), ra, rb), bar(q(a, -wa), q(b, -wb), ra, rb));
};
/** holds a phone (76 x 158 x 8.5 mm, centre 0, screen +z) in the LEFT hand: palm across the lower back, fingers slant up to the right edge, thumb up the left edge */
export const ARM_AXIS = new THREE.Vector3(0.35, 0.9, 0.245).normalize(); // forearm direction seen from the phone
const ARM_SIDE = ARM_AXIS.clone()
    .cross(new THREE.Vector3(0, 0, 1))
    .normalize(),
  PALM_END = new THREE.Vector3(-0.034, -0.118, -0.041);
export const WRIST = PALM_END.clone().addScaledVector(ARM_AXIS, -0.02);
const holding = (() => {
  const mm = (p: P[]) => p.map((q) => q.map((v) => v / 1000) as P);
  const walking: [P[], number[]][] = [
    [
      [
        [-22, -38, -20],
        [15, -19, -24.5],
        [46, -6, -9],
        [42, -2.5, 11.5],
      ],
      [11, 10.2, 9.2, 7.4],
    ],
    [
      [
        [-6, -46, -21],
        [24, -34, -27.5],
        [47.5, -24, -9],
        [42, -21, 11.8],
      ],
      [11, 10.4, 9.4, 7.6],
    ],
    [
      [
        [10, -55, -21],
        [31, -48.5, -26.5],
        [47.5, -42, -9],
        [42, -39.5, 11.6],
      ],
      [10.6, 10, 9.1, 7.4],
    ],
    [
      [
        [23, -66, -20],
        [35, -62.5, -23],
        [46, -58.5, -8],
        [41, -56.5, 10.8],
      ],
      [9.6, 8.9, 8, 6.6],
    ],
  ];
  const fingers = walking.map(([p, r]) =>
    chain(
      mm(p),
      r.map((v) => v / 1000),
      0.004,
    ),
  );
  const palmBones = [
      [-41, -108, -37],
      [-36, -112, -39],
      [-30, -115, -39],
      [-24, -117, -38],
    ].map((a, i) => {
      const b = walking[i][0][0];
      return bar(mm([a as P])[0], mm([b])[0], 0.0145, walking[i][1][0] / 1000 + 0.0005);
    }),
    palm = melt(0.012, ...palmBones);
  const thumb = chain(
    smoothLine(
      mm([
        [-41, -106, -33],
        [-54, -76, -19],
        [-54.5, -44, -4],
        [-44, -14, 11.5],
      ]),
      14,
    ),
    blendRadii([0.017, 0.0148, 0.0118, 0.0086], 14),
    0,
  );
  const webbing = melt(
    0.012,
    bar([-0.05, -0.08, -0.022], [-0.026, -0.052, -0.022], 0.0115, 0.0115),
    bar([-0.0525, -0.064, -0.0165], [-0.0225, -0.04, -0.0205], 0.0085, 0.0095),
  ); // skin between thumb and index
  const arm = flatWrist(
      PALM_END,
      WRIST.clone().addScaledVector(ARM_AXIS, -0.012),
      ARM_SIDE,
      0.0085,
      0.0062,
      0.0196,
      0.018,
    ),
    phoneBox = block([0, 0, 0], [0.034, 0.075, 0.0004], 0.004);
  const all: Sdf = (x, y, z) => {
    let t = smin(thumb(x, y, z), webbing(x, y, z), 0.016);
    let d = Math.min(fingers[0](x, y, z), fingers[1](x, y, z), fingers[2](x, y, z), fingers[3](x, y, z));
    d = smin(d, palm(x, y, z), 0.012);
    d = smin(d, t, 0.014);
    d = smin(d, arm(x, y, z), 0.024);
    return smax(d, -phoneBox(x, y, z), 0.002);
  };
  return {
    all,
    tips: walking
      .map(
        ([p]) =>
          [
            [(p[3][0] + 5.2) / 1000, (p[3][1] + 0.5) / 1000, (p[3][2] + 5) / 1000],
            [0.7, 0, 0.71],
          ] as [P, P],
      )
      .concat([
        [
          [-0.0475, -0.0165, 0.0195],
          [-0.45, 0.1, 0.89],
        ],
      ]),
  };
})();
/** relaxed running fist: wrist at 0, fingers start along +y, palm looks to +z, thumb side = +x */
const fist = (() => {
  const tips: [P, P][] = [],
    fingers = [0, 1, 2, 3].map((i) => {
      const l = [0.98, 1.06, 1, 0.84][i],
        b: P = [0.0285 - i * 0.0195, 0.079 - [0.002, 0, 0.003, 0.01][i], -0.004],
        a = [0.95 + i * 0.07, 2.35 + i * 0.05, 3.35],
        L = [0.036, 0.025, 0.019],
        p: P[] = [b];
      a.forEach((q, j) => {
        const o = p[j];
        p.push([o[0] - 0.0012 * (i - 1.5), o[1] + Math.cos(q) * L[j] * l, o[2] + Math.sin(q) * L[j] * l]);
      });
      const e = p[3];
      tips.push([
        [e[0], e[1] - 0.001, e[2] + 0.0065],
        [0, -0.1, 1],
      ]);
      return chain(p, [0.0104, 0.0098, 0.0089, 0.0075], 0.003);
    });
  const thumb = chain(
    [
      [0.02, 0.022, 0.004],
      [0.0405, 0.044, 0.017],
      [0.0375, 0.068, 0.0325],
      [0.0205, 0.079, 0.0425],
    ],
    [0.016, 0.0128, 0.0105, 0.0084],
    0.006,
  );
  tips.push([
    [0.022, 0.0835, 0.0485],
    [0, 0.6, 0.8],
  ]);
  const palm = melt(
      0.02,
      block([0, 0.046, -0.001], [0.0255, 0.026, 0.0035], 0.011),
      egg([0.02, 0.03, 0.008], [0.018, 0.024, 0.016]),
      egg([-0.02, 0.03, 0.006], [0.016, 0.026, 0.015]),
    ),
    arm = flatWrist(
      new THREE.Vector3(0, 0.02, 0),
      new THREE.Vector3(0, -0.012, 0),
      new THREE.Vector3(1, 0, 0),
      0.0085,
      0.0062,
      0.0196,
      0.018,
    );
  const all: Sdf = (x, y, z) => {
    let d = Math.min(fingers[0](x, y, z), fingers[1](x, y, z), fingers[2](x, y, z), fingers[3](x, y, z));
    d = smin(d, palm(x, y, z), 0.01);
    d = smin(d, thumb(x, y, z), 0.01);
    return smin(d, arm(x, y, z), 0.022);
  };
  return { all, tips };
})();
/* ---------- shoe: ankle at 0, toe towards -x, ground at y = -0.085 ---------- */
const shoe: Sdf = slice(
  melt(
    0.03,
    bar([0.035, -0.045, 0], [-0.045, -0.042, 0], 0.04, 0.042),
    bar([-0.06, -0.052, 0], [-0.15, -0.062, 0], 0.041, 0.031),
    bar([0.008, -0.02, 0], [0.012, 0.014, 0], 0.044, 0.043),
  ),
  [0, -0.066, 0],
  [0, -1, 0],
  0.006,
);
const soleShape: Sdf = (x, y, z) => {
  const h = c01((0.035 - x) / 0.19),
    w = 0.0425 + 0.006 * Math.sin(h * Math.PI * 0.9 + 0.5) - 0.006 * h,
    d = Math.hypot(x - (0.035 - 0.19 * h), z) - w,
    e = Math.abs(y + 0.0735 - 0.012 * c01((-0.13 - x) / 0.07) ** 2) - 0.0115;
  return smax(d, e, 0.008);
};

let CACHE: Record<string, THREE.BufferGeometry> | null = null;
const fixedParts = () =>
  (CACHE ??= {
    headShape: skin(headShape.all, [-0.47, -0.62, -0.52], [0.47, 0.54, 0.56], 0.0125, paintHead, 0.05, 0.62),
    hair: skin(hair, [-0.45, -0.24, -0.56], [0.45, 0.6, 0.48], 0.0125, paintHair, 0.035, 0.6),
    upperTeeth: skin(
      teethSdf(-0.222, 0.056, 0.318, 5),
      [-0.16, -0.27, 0.1],
      [0.16, -0.17, 0.35],
      0.0045,
      (_x, _y, _z, _a, _b, _c, o) => {
        o.set("#f3eee2");
      },
      0.012,
      0.45,
    ),
    lowerTeeth: skin(
      teethSdf(-0.272, 0.055, 0.303, 5),
      [-0.16, -0.32, 0.08],
      [0.16, -0.22, 0.33],
      0.0045,
      (_x, _y, _z, _a, _b, _c, o) => {
        o.set("#ece6d8");
      },
      0.012,
      0.45,
    ),
    tongue: skin(
      carve(
        melt(0.03, egg([0, -0.268, 0.18], [0.082, 0.034, 0.1]), egg([0, -0.268, 0.25], [0.06, 0.024, 0.04])),
        bar([0, -0.232, 0.32], [0, -0.228, 0.1], 0.004),
        0.02,
      ),
      [-0.11, -0.33, 0.05],
      [0.11, -0.21, 0.33],
      0.0065,
      (_x, _y, _z, _a, _b, _c, o) => {
        o.set("#b8483f");
      },
      0.02,
      0.4,
    ),
    earL: skin(headShape.ear, [0.29, -0.2, -0.18], [0.5, 0.17, 0.07], 0.0045, paintHead, 0.03, 0.75),
    earR: skin(headShape.ear, [-0.5, -0.2, -0.18], [-0.29, 0.17, 0.07], 0.0045, paintHead, 0.03, 0.75),
    holding: skin(
      holding.all,
      [-0.085, -0.2, -0.085],
      [0.066, 0.025, 0.03],
      0.0014,
      NAILS(holding.tips),
      0.007,
      (x, y, z) =>
        0.6 * sm((x - WRIST.x) * ARM_AXIS.x + (y - WRIST.y) * ARM_AXIS.y + (z - WRIST.z) * ARM_AXIS.z, 0.034, 0.07),
    ),
    fist: skin(
      fist.all,
      [-0.058, -0.052, -0.03],
      [0.062, 0.12, 0.07],
      0.0014,
      NAILS(fist.tips),
      0.007,
      (_x, y) => 0.6 * sm(y, 0.034, 0.07),
    ),
    shoe: skin(
      shoe,
      [-0.2, -0.08, -0.06],
      [0.09, 0.07, 0.06],
      0.0036,
      (x, y, _z, _a, _b, _c, o) => {
        o.set("#e23b2e");
        return Math.min(0.052 - x, 0.024 - y);
      },
      0.012,
      0.4,
    ),
    sole: skin(
      soleShape,
      [-0.23, -0.1, -0.07],
      [0.1, -0.04, 0.07],
      0.0036,
      (_x, y, _z, _a, _b, _c, o) => {
        o.set("#30353e");
        return -0.0785 - y;
      },
      0.01,
      0.3,
    ),
  });

/* ---------- eyes: iris drawn flat, then projected on the ball ---------- */
const irisTex = () => {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d")!;
  const w = x.createRadialGradient(256, 256, 60, 256, 256, 256);
  w.addColorStop(0, "#fbfaf6");
  w.addColorStop(0.7, "#f1ece4");
  w.addColorStop(1, "#d9b9a6");
  x.fillStyle = w;
  x.fillRect(0, 0, 512, 512);
  const R = 132,
    g = x.createRadialGradient(256, 270, 30, 256, 256, R);
  g.addColorStop(0, "#8a5427");
  g.addColorStop(0.6, "#5c3217");
  g.addColorStop(0.9, "#2e170a");
  g.addColorStop(1, "#1b0d06");
  x.fillStyle = g;
  x.beginPath();
  x.arc(256, 256, R, 0, 7);
  x.fill();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * 6.283,
      r = 66 + ((i * 37) % 11);
    x.strokeStyle = i % 3 ? "rgba(196,130,66,0.33)" : "rgba(30,14,6,0.4)";
    x.lineWidth = 2.4;
    x.beginPath();
    x.moveTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
    x.lineTo(256 + Math.cos(a) * 118, 256 + Math.sin(a) * 118);
    x.stroke();
  }
  x.fillStyle = "#070403";
  x.beginPath();
  x.arc(256, 256, 64, 0, 7);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.95)";
  x.beginPath();
  x.ellipse(302, 204, 25, 31, 0.5, 0, 7);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.45)";
  x.beginPath();
  x.arc(212, 316, 13, 0, 7);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
export const usePersonMaterials = () =>
  useMemo(() => {
    const P2 = (o: THREE.MeshPhysicalMaterialParameters) =>
      new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o });
    return {
      skin: P2({ roughness: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color("#ff9d7a") }),
      face: marked(
        P2({ roughness: 0.55, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color("#ff9d7a") }),
        "#5a1a1a",
        0.45,
      ),
      hair: P2({ roughness: 0.62, clearcoat: 0.08, clearcoatRoughness: 0.6 }),
      cloth: marked(
        P2({ roughness: 0.88, sheen: 0.12, sheenColor: new THREE.Color("#ffffff"), sheenRoughness: 0.7 }),
        "#f6f3ea",
      ),
      shoe: marked(P2({ roughness: 0.5, clearcoat: 0.25 }), "#f6f3ea"),
      teeth: P2({ roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      tongue: P2({ roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
      eyeball: new THREE.MeshPhysicalMaterial({
        map: irisTex(),
        roughness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
      }),
      lid: new THREE.MeshPhysicalMaterial({ color: "#aa6b45", roughness: 0.6, side: THREE.DoubleSide }),
      lash: new THREE.MeshStandardMaterial({ color: "#1a110c", roughness: 0.8 }),
      white: new THREE.MeshPhysicalMaterial({ color: "#f4f4f1", roughness: 0.85 }),
      body: new THREE.MeshPhysicalMaterial({ color: "#23262b", metalness: 0.7, roughness: 0.3, clearcoat: 1 }),
    };
  }, []);
type PersonMaterials = ReturnType<typeof usePersonMaterials>;
/** looks to +z, origin = centre of the head, scale = HEAD_HEIGHT */
export const Head: React.FC<{ m: PersonMaterials; r: Face }> = ({ m, r }) => {
  const g = fixedParts(),
    e = useMemo(() => {
      const ball = new THREE.SphereGeometry(ER, 48, 36),
        p = ball.attributes.position,
        uv = ball.attributes.uv;
      for (let i = 0; i < p.count; i++)
        uv.setXY(
          i,
          p.getZ(i) > 0 ? 0.5 + p.getX(i) / (2 * ER) : 0.02,
          p.getZ(i) > 0 ? 0.5 + p.getY(i) / (2 * ER) : 0.02,
        );
      const br = [0, 1].map((s) => {
        const k = s ? -1 : 1,
          f = chain(
            [
              [k * 0.062, 0, 0.02],
              [k * 0.13, 0.022, 0.012],
              [k * 0.215, 0.0, -0.045],
            ],
            [0.0165, 0.019, 0.006],
            0.02,
          );
        return skin(
          (x, y, z) => f(x, y, z * 1.35),
          k > 0 ? [0.02, -0.05, -0.1] : [-0.25, -0.05, -0.1],
          k > 0 ? [0.25, 0.06, 0.06] : [-0.02, 0.06, 0.06],
          0.0055,
          (_x, _y, _z, _a, _b, _c, o) => {
            o.set("#1d1410");
          },
          0.02,
          0.3,
        );
      });
      return {
        ball,
        upper: new THREE.SphereGeometry(ER * 1.075, 44, 18, 0, Math.PI * 2, 0, Math.PI / 2),
        lower: new THREE.SphereGeometry(ER * 1.06, 44, 18, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
        lashLine: new THREE.TorusGeometry(ER * 1.075, 0.0062, 8, 40, Math.PI).rotateX(Math.PI / 2),
        br,
      };
    }, []);
  const { frown = 0, skew = 0, wide = 0, squint = 0, mouth: mu } = r,
    down = c01(-r.gazeY / 0.6),
    up = mixN(-0.72 + 0.36 * down - 0.14 * c01(r.brow) - 0.3 * wide + 0.2 * squint + 0.16 * c01(-r.brow), 0.2, r.blink),
    low = mixN(0.66 + 0.16 * wide - 0.3 * squint, 0.24, r.blink);
  const shapeKey = mu
      ? [mu.open, mu.spread, mu.round, mu.smile, mu.teeth, mu.tongue, mu.press].map((v) => v.toFixed(3)).join()
      : "",
    faceShape = useMemo(() => (mu ? faceSkin(mu) : null), [shapeKey]);
  useEffect(() => () => faceShape?.slice(1).forEach((q) => q.dispose()), [faceShape]);
  return (
    <group>
      {(faceShape ?? [g.headShape]).map((q, i) => (
        <mesh key={i} geometry={q} material={faceShape ? m.face : m.skin} castShadow receiveShadow />
      ))}
      {mu && (
        <>
          <mesh geometry={g.upperTeeth} material={m.teeth} receiveShadow />
          <group position={[0, -0.128 * mu.open, -0.02 * mu.open]}>
            <mesh geometry={g.lowerTeeth} material={m.teeth} receiveShadow />
            <group
              position={[0, 0.006 * mu.tongue * c01(mu.open * 2.5), -0.012]}
              rotation={[-0.09 * mu.tongue * c01(mu.open * 2.5), 0, 0]}
            >
              <mesh geometry={g.tongue} material={m.tongue} receiveShadow />
            </group>
          </group>
        </>
      )}
      <mesh geometry={g.hair} material={m.hair} castShadow receiveShadow />
      <mesh geometry={g.earL} material={m.skin} castShadow receiveShadow />
      <mesh geometry={g.earR} material={m.skin} castShadow receiveShadow />
      {[1, -1].map((k) => (
        <group key={k} position={[k * EYE[0], EYE[1], EYE[2]]}>
          <group rotation={[-r.gazeY, r.gazeX, 0]}>
            <mesh geometry={e.ball} material={m.eyeball} />
          </group>
          <group rotation={[0, k * 0.16, 0]}>
            <group rotation={[up, 0, -k * 0.06]}>
              <mesh geometry={e.upper} material={m.lid} castShadow />
              <mesh geometry={e.lashLine} material={m.lash} />
            </group>
            <group rotation={[low, 0, k * 0.05]}>
              <mesh geometry={e.lower} material={m.lid} />
            </group>
          </group>
        </group>
      ))}
      {e.br
        .map((q, i) => (
          <mesh
            key={i}
            geometry={q}
            material={m.hair}
            position={[0, 0.137 + 0.03 * r.brow + (i ? -0.012 : 0.05) * skew, 0.362]}
            rotation={[-0.12, 0, (i ? -1 : 1) * 0.05 * (1 - c01(r.brow))]}
          />
        ))
        .map((q, i) => {
          const x = (i ? -1 : 1) * 0.13,
            y = 0.15;
          return (
            <group
              key={i}
              position={[x, y, 0]}
              rotation={[0, 0, (i ? -1 : 1) * (0.3 * frown + (i ? 0.12 : -0.05) * skew)]}
            >
              <group position={[-x, -y, 0]}>{q}</group>
            </group>
          );
        })}
    </group>
  );
};

/* ---------- the person ---------- */
const V = (p: V3) => new THREE.Vector3(...p),
  A = (v: THREE.Vector3) => v.toArray() as P;
const HIP = 0.86,
  UP = 0.27,
  FORE = 0.245,
  D = RUN.down;
const clockTexture = (time: string, day: string, message: string) => {
  const c = document.createElement("canvas");
  c.width = 360;
  c.height = 760;
  const x = c.getContext("2d")!,
    g = x.createLinearGradient(0, 0, 0, 760);
  g.addColorStop(0, "#16306e");
  g.addColorStop(0.55, "#8a3f78");
  g.addColorStop(1, "#e98a4a");
  x.fillStyle = g;
  x.fillRect(0, 0, 360, 760);
  x.fillStyle = "#e6ebf2";
  x.textAlign = "center";
  x.font = "600 34px 'Segoe UI', sans-serif";
  x.fillText(day, 180, 150);
  x.font = "700 132px 'Segoe UI', sans-serif";
  x.fillText(time, 180, 285);
  x.fillStyle = "rgba(8,12,22,0.55)";
  x.beginPath();
  x.roundRect(26, 350, 308, 92, 26);
  x.fill();
  x.fillStyle = "#e6ebf2";
  x.font = "600 28px 'Segoe UI', sans-serif";
  x.fillText(message, 180, 406);
  x.fillStyle = "#0b0e14";
  x.beginPath();
  x.roundRect(130, 22, 100, 30, 15);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
};
const basis = (yy: THREE.Vector3, n: THREE.Vector3) => {
  const Z = n.clone().normalize(),
    Y = yy.clone().addScaledVector(Z, -yy.dot(Z)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Y.clone().cross(Z), Y, Z));
};
/**
 * A person of 1.75 m with a phone in the left hand. Faces negative x, the left side is positive z.
 * One closed skin per part, wrapped again for every pose, so elbows, knees and wrists bend without seams.
 */
export const Person: React.FC<{
  /** seconds; the body moves forward by itself when gait is "run" or "walk" */
  t: number;
  gait?: "run" | "walk" | "stand";
  /** 0 = phone swings along in the hand, 1 = phone in front of the eyes */
  look?: number;
  /** brightness of the phone screen, 0..1 */
  screen?: number;
  /** what the phone shows: time, day, message */
  clock?: [string, string, string];
  shirtColor?: string;
  /** expression and mouth, see makeFace(). Without it the person blinks and looks at the phone */
  face?: Face;
  /** extra turn of the head in radians: [towards the own left, down, tilt] */
  headTurn?: [number, number, number];
  /** the camera sits in the person's eyes, so the head is not drawn */
  ownEyes?: boolean;
}> = ({
  t,
  gait = "run",
  look: k = 0,
  screen = 1,
  clock = ["06:47", "Thursday, 31 December", "Morning run  3.2 km"],
  shirtColor = "#f2a51c",
  face,
  headTurn = [0, 0, 0],
  ownEyes,
}) => {
  const m = usePersonMaterials(),
    g = fixedParts(),
    scr = useMemo(() => clockTexture(...clock), [clock.join()]),
    walking = gait === "walk",
    run = gait === "stand" ? 0 : 1;
  const tb = run ? t : 0; // a standing body keeps its skin from frame to frame
  const s = useMemo(() => {
    const p = tb / (walking ? WALK.T : RUN.T),
      swing = run * Math.cos(2 * Math.PI * (p - 0.02)) * (walking ? 0.62 : 1),
      y =
        walking && run
          ? HIP + 0.072 - 0.013 * Math.cos(4 * Math.PI * p)
          : run
            ? HIP - 0.012 - 0.034 * Math.cos(4 * Math.PI * (p - D / 2))
            : HIP + 0.088,
      sway = run * 0.012 * Math.sin(2 * Math.PI * (p - D / 2)),
      twist = 0.2 * swing * (1 - 0.45 * k),
      lean = run * (walking ? 0.03 : 0.13);
    const chest = new THREE.Matrix4().compose(
        new THREE.Vector3(0, y, sway),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, twist, lean, "YZX")),
        new THREE.Vector3(1, 1, 1),
      ),
      B = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c).applyMatrix4(chest);
    const legs = [1, -1].map((z) => {
      const f = run ? (walking ? walkFoot : runFoot)(p + (z > 0 ? 0 : 0.5)) : [0.01, 0.085, 0],
        h = new THREE.Vector3(z * 0.02 * swing, y - 0.03, z * 0.086 + sway),
        j = twoBone(h, new THREE.Vector3(f[0], f[1], z * 0.08), 0.43, 0.42, new THREE.Vector3(-3, 0.5, z * 0.12));
      return { h, k: j.mid, a: j.end, pitch: f[2], z };
    });
    const neck = B(-0.062, 0.475, 0),
      head = neck.clone().add(new THREE.Vector3(-0.03 - 0.03 * k, 0.183 - 0.008 * k, 0)),
      eye = head.clone().add(new THREE.Vector3(-0.12, 0.0, 0)),
      target = eye.clone().add(new THREE.Vector3(-0.17, -0.235, 0.05));
    target.y = mixN(target.y, HIP + 0.475 + 0.175 - 0.235, 0.45);
    const arms = [1, -1].map((z) => {
      const S = B(-0.035, 0.392, z * 0.168),
        a = -z * swing * 0.62 + 0.12 * run,
        dir = (q: number, o: number) => new THREE.Vector3(-Math.sin(q), -Math.cos(q), o).normalize(),
        E = S.clone().addScaledVector(dir(a - (walking ? 0.08 : 0.25) * run, z * (run && !walking ? 0.27 : 0.16)), UP),
        H = E.clone().addScaledVector(
          run && walking
            ? dir(a + 0.3 + 0.35 * a, z * 0.03)
            : run
              ? dir(a + 1.25 + 0.2 * a, -z * (0.02 + 0.28 * sm(a, -0.35, 0.5)))
              : dir(0.22, z * 0.05),
          FORE,
        );
      return { S, E, H, z };
    });
    const L = arms[0],
      w = sm(k, 0, 1),
      q0 = basis(L.H.clone().sub(L.E), new THREE.Vector3(0.1, 0.25, -1)).multiply(
        basis(ARM_AXIS, new THREE.Vector3(0, 0, 1)).invert(),
      ),
      q1 = basis(new THREE.Vector3(-0.45, 1, 0), eye.clone().sub(target)),
      q = q0.clone().slerp(q1, sm(k, 0.05, 0.95));
    const phone = L.H.clone()
        .sub(WRIST.clone().applyQuaternion(q0))
        .lerp(target, w)
        .add(new THREE.Vector3(-0.04, 0, 0.05).multiplyScalar(Math.sin(w * Math.PI))),
      goal = phone.clone().add(WRIST.clone().applyQuaternion(q)),
      j = twoBone(L.S, goal, UP, FORE, L.E.clone().lerp(L.S.clone().add(new THREE.Vector3(-0.1, -0.6, 0.15)), w));
    L.E = j.mid;
    L.H = j.end;
    phone.add(j.end.clone().sub(goal));
    const R = arms[1],
      axis = [ARM_AXIS.clone().applyQuaternion(q), R.H.clone().sub(R.E).normalize()],
      lat = [
        ARM_SIDE.clone().applyQuaternion(q),
        new THREE.Vector3(1, 0, 0).applyQuaternion(basis(axis[1], new THREE.Vector3(0, 0, 1))),
      ];
    return {
      p,
      y,
      chest,
      B,
      legs,
      arms,
      neck,
      head,
      phone,
      q,
      twist,
      axis,
      lat,
      bend: (axis[0].angleTo(L.H.clone().sub(L.E)) * 180) / Math.PI,
    };
  }, [tb, k, run, walking]);
  /* ---- one skin per part, wrapped again for every pose ---- */
  const parts = useMemo(() => {
    const { B, legs, arms, neck, head, chest, axis, lat, phone, q } = s,
      mid = (a: THREE.Vector3, b: THREE.Vector3, u: number) => a.clone().lerp(b, u),
      inv = chest.clone().invert(),
      v = new THREE.Vector3(),
      tint = lin(shirtColor),
      white = lin("#f6f3ea"),
      box = (pts: THREE.Vector3[], r: number): [P, P] => {
        const b = new THREE.Box3().setFromPoints(pts).expandByScalar(r);
        return [A(b.min), A(b.max)];
      };
    const hips = melt(
        0.06,
        bar([0, s.y - 0.02, -0.056], [0, s.y - 0.02, 0.056], 0.092),
        bar([0.012, s.y - 0.07, -0.062], [0.012, s.y - 0.07, 0.062], 0.096),
      ),
      thighs = legs.map(({ h, k: n }) =>
        slice(
          melt(
            0.03,
            bar(A(h), A(mid(h, n, 0.4)), 0.094, 0.091),
            bar(A(mid(h, n, 0.4)), A(mid(h, n, 0.8)), 0.091, 0.09),
          ),
          A(mid(h, n, 0.66)),
          A(n.clone().sub(h)),
          0.006,
        ),
      );
    const shorts: Sdf = (x, y, z) =>
      smin(hips(x, y, z), smin(thighs[0](x, y, z), thighs[1](x, y, z), 0.02), 0.05) +
      0.0025 * Math.sin((y - s.y) * 70 + z * 40 + x * 25) * c01((s.y - y) * 8);
    /* shirt: widths from the front, depths from the side */
    const torso = melt(
      0.07,
      bar(A(B(-0.045, 0.3, -0.078)), A(B(-0.045, 0.3, 0.078)), 0.1),
      bar(A(B(-0.03, 0.2, -0.06)), A(B(-0.03, 0.2, 0.06)), 0.097),
      bar(A(B(-0.02, 0.09, -0.05)), A(B(-0.02, 0.09, 0.05)), 0.1),
      bar(A(B(-0.002, -0.06, -0.066)), A(B(-0.002, -0.06, 0.066)), 0.116),
      bar(A(B(-0.03, 0.385, -0.12)), A(B(-0.03, 0.385, 0.12)), 0.063),
      bar(A(B(-0.052, 0.425, 0)), A(B(-0.035, 0.4, 0.12)), 0.056, 0.055),
      bar(A(B(-0.052, 0.425, 0)), A(B(-0.035, 0.4, -0.12)), 0.056, 0.055),
    );
    const arm = arms.map(({ S, E }) =>
        slice(bar(A(S), A(mid(S, E, 0.75)), 0.064, 0.063), A(mid(S, E, 0.62)), A(E.clone().sub(S)), 0.006),
      ),
      lower = slice(
        (x, y, z) => smin(torso(x, y, z), shorts(x, y, z) - 0.009, 0.035),
        A(B(0, -0.075, 0)),
        A(B(0, -1, 0).sub(B(0, 0, 0))),
        0.008,
      ),
      opening = bar(A(B(-0.064, 0.46, 0)), A(B(-0.075, 0.56, 0)), 0.062, 0.075);
    const shirt: Sdf = (x, y, z) => {
      v.set(x, y, z).applyMatrix4(inv);
      let d = smin(smin(lower(x, y, z), arm[0](x, y, z), 0.05), arm[1](x, y, z), 0.05);
      const waist = Math.exp(-(((v.y - 0.06) / 0.09) ** 2)),
        armpit = Math.exp(-(((v.y - 0.3) / 0.06) ** 2)) * c01((Math.abs(v.z) - 0.08) / 0.05);
      d +=
        0.0032 * waist * Math.sin(v.y * 95 + 16 * Math.abs(v.z) + 5 * Math.sin(v.x * 18)) +
        0.0035 * armpit * Math.sin(v.y * 90 - 70 * Math.abs(v.z));
      const l = opening(x, y, z);
      d -= 0.0032 * (1 - sm(l, 0.013, 0.017));
      return smax(d, -l, 0.012);
    };
    const paintShirt: Paint = (x, y, z, _a, _b, _c, o) => {
      o.copy(tint);
      v.set(x, y, z).applyMatrix4(inv);
      const bd = lower(x, y, z),
        p2 = new THREE.Vector3(x, y, z);
      let d = Math.abs(v.y - 0.258) - 0.02;
      arms.forEach(({ S, E }, i) => {
        const u = E.clone().sub(S),
          l = arm[i](x, y, z);
        d = Math.min(
          d + 1.6 * Math.max(0, bd - l),
          (0.545 - p2.clone().sub(S).dot(u) / u.lengthSq()) * UP + 1.6 * Math.max(0, l - bd),
        );
      });
      return Math.min(d, opening(x, y, z) - 0.0155);
    };
    const armSkins = arms.map(({ S, E, H }, i) => {
      const P0 = H.clone().addScaledVector(axis[i], -0.05),
        muscle = melt(
          0.025,
          bar(A(mid(S, E, 0.3)), A(mid(S, E, 0.62)), 0.046, 0.044),
          bar(A(mid(S, E, 0.62)), A(E), 0.043, 0.035),
          bar(A(E), A(mid(E, H, 0.3)), 0.035, 0.0365),
          bar(A(mid(E, H, 0.3)), A(P0), 0.0365, 0.0238),
        ),
        w = flatWrist(P0, H, lat[i], 0.004, 0.0068, 0.0212, 0.0191),
        u = flatWrist(H, H.clone().addScaledVector(axis[i], 0.013), lat[i], 0.0068, 0.0072, 0.0191, 0.0178);
      /* the arm skin runs on over the wrist and melts into the hand itself, so there is no seam */
      const handSdf = i ? fist.all : holding.all,
        mi = new THREE.Matrix4()
          .compose(i ? H : phone, i ? basis(axis[1], new THREE.Vector3(0, 0, 1)) : q, new THREE.Vector3(1, 1, 1))
          .invert().elements,
        ax = axis[i];
      return ((x, y, z) => {
        const d = Math.min(smin(muscle(x, y, z), w(x, y, z), 0.01), u(x, y, z)),
          hx = x - H.x,
          hy = y - H.y,
          hz = z - H.z;
        if (hx * hx + hy * hy + hz * hz > 0.0081) return d;
        const t = handSdf(
          mi[0] * x + mi[4] * y + mi[8] * z + mi[12],
          mi[1] * x + mi[5] * y + mi[9] * z + mi[13],
          mi[2] * x + mi[6] * y + mi[10] * z + mi[14],
        );
        const u2 = hx * ax.x + hy * ax.y + hz * ax.z;
        return Math.max(smin(d, t, 0.016) - 0.0003 + 0.0016 * sm(u2, 0.01, 0.033), u2 - 0.036);
      }) as Sdf;
    });
    const legSkins = legs.map(({ h, k: n, a }) => {
      const back = new THREE.Vector3()
        .crossVectors(a.clone().sub(n), new THREE.Vector3(0, 0, 1))
        .normalize()
        .multiplyScalar(-1);
      if (back.x < 0) back.negate();
      const c = mid(n, a, 0.3).addScaledVector(back, 0.02),
        front = n.clone().addScaledVector(back, -0.012);
      return melt(
        0.03,
        bar(A(mid(h, n, 0.45)), A(mid(h, n, 0.85)), 0.07, 0.054),
        bar(A(mid(h, n, 0.85)), A(n), 0.054, 0.047),
        egg(A(front), [0.038, 0.044, 0.037]),
        bar(A(n), A(c), 0.044, 0.048),
        bar(A(c), A(mid(n, a, 0.72)), 0.048, 0.036),
        bar(A(mid(n, a, 0.6)), A(a), 0.038, 0.031),
      );
    });
    const paintSkin: Paint = (x, y, z, _a, ny, _c, o) => {
      const near = Math.min(...arms.map((q) => Math.hypot(x - q.H.x, y - q.H.y, z - q.H.z)));
      o.copy(TONE.base).lerp(TONE.light, mixN(0.13, 0.3 * c01(ny), sm(near, 0.045, 0.11)));
      const w = Math.max(
        ...arms.map((q) => blob(x, y, z, A(q.E), 0.045)),
        ...legs.map((q) => blob(x, y, z, A(q.k), 0.06)),
      );
      o.lerp(TONE.warm, 0.4 * w);
    };
    const socks = legs.map(({ k: n, a }) => {
      const d = n.clone().sub(a).normalize();
      return melt(
        0.004,
        slice(bar(A(a), A(mid(a, n, 0.3)), 0.036, 0.0425), A(mid(a, n, 0.24)), A(d), 0.004),
        slice(
          slice(bar(A(a), A(mid(a, n, 0.34)), 0.04, 0.0465), A(mid(a, n, 0.255)), A(d), 0.004),
          A(mid(a, n, 0.17)),
          A(d.clone().negate()),
          0.004,
        ),
      );
    });
    const headBase = head.clone().add(new THREE.Vector3(0.034, -0.166, 0)),
      throat = bar(A(neck.clone().add(new THREE.Vector3(0.012, -0.075, 0))), A(headBase), 0.057, 0.051);
    return {
      shirt: skin(
        shirt,
        ...box(
          [B(-0.1, 0.45, 0), B(0, -0.09, 0.1), B(0, -0.09, -0.1), ...arms.flatMap((q) => [q.S, mid(q.S, q.E, 0.62)])],
          0.14,
        ),
        0.0088,
        paintShirt,
        0.035,
        0.5,
      ),
      shorts: skin(
        shorts,
        ...box(
          [
            new THREE.Vector3(0, s.y + 0.02, 0.1),
            new THREE.Vector3(0, s.y + 0.02, -0.1),
            ...legs.flatMap((q) => [q.h, mid(q.h, q.k, 0.68)]),
          ],
          0.15,
        ),
        0.0095,
        (x, y, z, _a, _b, _c, o) => {
          o.set("#25395c");
          const l = legs[z > 0 ? 0 : 1],
            ax = l.k.clone().sub(l.h).normalize(),
            side = new THREE.Vector3(0, 0, l.z),
            fw = side.clone().cross(ax),
            q = new THREE.Vector3(x, y, z).sub(l.h);
          return Math.abs(q.dot(fw)) - 0.012 + 2 * Math.max(0, 0.02 - q.dot(side));
        },
        0.035,
        0.5,
      ),
      arm: armSkins.map((f, i) =>
        skin(
          f,
          ...box(
            [mid(arms[i].S, arms[i].E, 0.3), arms[i].E, arms[i].H, arms[i].H.clone().addScaledVector(axis[i], 0.03)],
            0.06,
          ),
          0.0055,
          paintSkin,
          0.02,
          (x, y, z) => 0.35 * sm(Math.hypot(x - arms[i].H.x, y - arms[i].H.y, z - arms[i].H.z), 0.05, 0.09),
        ),
      ),
      leg: legSkins.map((f, i) =>
        skin(f, ...box([mid(legs[i].h, legs[i].k, 0.45), legs[i].k, legs[i].a], 0.085), 0.0085, paintSkin, 0.025, 0.35),
      ),
      socks: socks.map((f, i) =>
        skin(
          f,
          ...box([legs[i].a, mid(legs[i].a, legs[i].k, 0.35)], 0.06),
          0.006,
          (_x, _y, _z, _a, _b, _c, o) => {
            o.set("#f2f2ee");
          },
          0.012,
          0.35,
        ),
      ),
      throat: skin(throat, ...box([neck, headBase], 0.15), 0.0085, paintSkin, 0.03, 0.4),
    };
  }, [s, shirtColor]);
  useEffect(
    () => () => {
      [parts.shirt, parts.shorts, parts.throat, ...parts.arm, ...parts.leg, ...parts.socks].forEach((q) => q.dispose());
    },
    [parts],
  );
  const phoneG = useMemo(
    () => ({
      body: new RoundedBoxGeometry(0.076, 0.158, 0.0085, 6, 0.004),
      glass: new THREE.PlaneGeometry(0.07, 0.151),
    }),
    [],
  );
  const X = (q: THREE.BufferGeometry, mat: THREE.Material, key?: React.Key) => (
    <mesh key={key} geometry={q} material={mat} castShadow receiveShadow />
  );
  const blink = Math.max(0, 1 - Math.abs(((t + 0.7) % 2.9) - 0.12) / 0.09),
    see = sm(k, 0.2, 1),
    right = s.arms[1],
    f = right.H.clone().sub(right.E).normalize();
  return (
    <group position={[run ? -(walking ? WALK : RUN).v * t : 0, 0, 0]}>
      {X(parts.shirt, m.cloth)}
      {X(parts.shorts, m.cloth)}
      {!ownEyes && X(parts.throat, m.skin)}
      {parts.arm.map((q, i) => X(q, m.skin, i))}
      {parts.leg.map((q, i) => X(q, m.skin, i))}
      {parts.socks.map((q, i) => X(q, m.cloth, i))}
      {s.legs.map((l) => (
        <group key={l.z} position={A(l.a)} rotation={[0, 0, l.pitch]}>
          {X(g.shoe, m.shoe)}
          {X(g.sole, m.shoe)}
          {[0, 1, 2, 3]
            .map((i) => (
              <mesh
                key={i}
                position={[-0.038 - i * 0.018, 0.0015 - i * 0.0088, 0]}
                rotation={[0, 0, 0.42]}
                material={m.white}
              >
                <capsuleGeometry args={[0.0036, 0.04 - i * 0.002, 6, 12]} />
              </mesh>
            ))
            .map((q, i) => (
              <group key={i} rotation={[0, 0, 0]}>
                {React.cloneElement(q, { rotation: [Math.PI / 2, 0, 0] } as Partial<React.ComponentProps<"mesh">>)}
              </group>
            ))}
        </group>
      ))}
      <group
        visible={!ownEyes}
        position={A(s.head)}
        rotation={[0, -Math.PI / 2 + s.twist * 0.3 + 0.12 * see + headTurn[0], 0]}
      >
        <group rotation={[0.04 + 0.4 * see + headTurn[1], 0, headTurn[2]]} scale={HEAD_HEIGHT}>
          <Head
            m={m}
            r={face ?? { blink, gazeY: -0.46 * see, gazeX: 0.05 * see, brow: 0.55 * see * (1 - sm(k, 0.98, 1) * 0.4) }}
          />
        </group>
      </group>
      <group position={A(right.H)} quaternion={basis(f, new THREE.Vector3(0, 0, 1))}>
        {X(g.fist, m.skin)}
      </group>
      <group position={A(s.phone)} quaternion={s.q}>
        {X(phoneG.body, m.body)}
        <mesh geometry={phoneG.glass} position={[0, 0, 0.0046]}>
          <meshBasicMaterial color="#0a0c10" />
        </mesh>
        <mesh geometry={phoneG.glass} position={[0, 0, 0.0048]}>
          <meshBasicMaterial map={scr} transparent opacity={screen} toneMapped={false} />
        </mesh>
        {X(g.holding, m.skin)}
      </group>
    </group>
  );
};
