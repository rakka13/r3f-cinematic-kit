/** Curved bodies: a smooth tube through cross sections. Use this instead of boxes for vehicles, people, furniture. */
import * as THREE from "three";
import { type V3, mixN, sm } from "./core";
export type Sec = { x: number; y: number; h: number; w: number; e?: number };
const cr = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** smooth tube through superellipse sections (h = half thickness in the side view, w = half width) with rounded ends */
export const loft = (s: Sec[], sub = 10, seg = 40) => {
  const R: Sec[] = [];
  for (let i = 0; i < s.length - 1; i++)
    for (let k = 0; k < sub + (i === s.length - 2 ? 1 : 0); k++) {
      const a = s[Math.max(0, i - 1)],
        b = s[i],
        c = s[i + 1],
        d = s[Math.min(s.length - 1, i + 2)],
        t = k / sub,
        f = (q: "x" | "y" | "h" | "w") => cr(a[q], b[q], c[q], d[q], t);
      R.push({
        x: f("x"),
        y: f("y"),
        h: Math.max(0.004, f("h")),
        w: Math.max(0.004, f("w")),
        e: mixN(b.e ?? 2.4, c.e ?? 2.4, t),
      });
    }
  const T = R.map((_, i) => {
    const a = R[Math.max(0, i - 1)],
      b = R[Math.min(R.length - 1, i + 1)],
      L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return [(b.x - a.x) / L, (b.y - a.y) / L];
  });
  const cap = (q: Sec, t: number[], dir: number) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = (((i + 1) / 6) * Math.PI) / 2,
        r = Math.min(q.h, q.w) * 0.8;
      return {
        s: {
          ...q,
          x: q.x + dir * t[0] * Math.sin(a) * r,
          y: q.y + dir * t[1] * Math.sin(a) * r,
          h: Math.max(0.0005, q.h * Math.cos(a)),
          w: Math.max(0.0005, q.w * Math.cos(a)),
        },
        t,
      };
    });
  const all = [
    ...cap(R[0], T[0], -1).reverse(),
    ...R.map((q, i) => ({ s: q, t: T[i] })),
    ...cap(R[R.length - 1], T[T.length - 1], 1),
  ];
  const p: number[] = [],
    uv: number[] = [],
    ix: number[] = [],
    pw = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / e);
  all.forEach(({ s: q, t }, i) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2,
        A = pw(Math.sin(a), q.e!) * q.h,
        B = pw(Math.cos(a), q.e!) * q.w;
      p.push(q.x - t[1] * A, q.y + t[0] * A, B);
      uv.push((j / seg) * 2, i / all.length);
    }
  });
  for (let i = 0; i < all.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + seg + 1;
      ix.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < all.length; i++) {
    const a = i * (seg + 1),
      b = a + seg,
      v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return g;
};
/** surface from a formula f(u, v), u and v 0..1. closed = v wraps around, so there is no visible seam */
export const grid = (nu: number, nv: number, f: (u: number, v: number) => [number, number, number], closed = false) => {
  const p: number[] = [],
    uv: number[] = [],
    ix: number[] = [];
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      p.push(...f(i / nu, j / nv));
      uv.push(i / nu, j / nv);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j,
        b = a + nv + 1;
      ix.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  if (closed) {
    const n = g.attributes.normal;
    for (let i = 0; i <= nu; i++) {
      const a = i * (nv + 1),
        b = a + nv,
        v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
};

/** one smooth bent tube through points, own radius at each point (sleeve, trouser leg, hose) */
export const limb = (pts: V3[], rad: number[], n = 30, seg = 26) => {
  const c = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
      false,
      "centripetal",
    ),
    F = c.computeFrenetFrames(n, false),
    p: number[] = [],
    uv: number[] = [],
    ix: number[] = [],
    rows: { o: THREE.Vector3; N: THREE.Vector3; B: THREE.Vector3; r: number }[] = [];
  const R = (u: number) => {
    const x = u * (rad.length - 1),
      i = Math.min(rad.length - 2, Math.floor(x));
    return mixN(rad[i], rad[i + 1], sm(x - i, 0, 1));
  };
  const cap = (i: number, dir: number) =>
    Array.from({ length: 5 }, (_, k) => {
      const a = (((k + 1) / 5) * Math.PI) / 2,
        r = R(i / n);
      return {
        o: c.getPoint(i / n).addScaledVector(F.tangents[i], dir * Math.sin(a) * r * 0.7),
        N: F.normals[i],
        B: F.binormals[i],
        r: Math.max(0.0005, r * Math.cos(a)),
      };
    });
  rows.push(...cap(0, -1).reverse());
  for (let i = 0; i <= n; i++) rows.push({ o: c.getPoint(i / n), N: F.normals[i], B: F.binormals[i], r: R(i / n) });
  rows.push(...cap(n, 1));
  rows.forEach(({ o, N, B, r }, i) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2,
        x = Math.cos(a) * r,
        y = Math.sin(a) * r;
      p.push(o.x + N.x * x + B.x * y, o.y + N.y * x + B.y * y, o.z + N.z * x + B.z * y);
      uv.push(j / seg, i / rows.length);
    }
  });
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + seg + 1;
      ix.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
};

export type P2 = [number, number];
/** belt or chain pulled tight around circles [x, y, radius]: n points at equal distance, counter-clockwise, plus the length */
export const beltLoop = (circles: [number, number, number][], n = 200) => {
  const N = 360,
    pts: P2[] = circles.flatMap(([x, y, r]) =>
      Array.from({ length: N }, (_, i): P2 => [
        x + r * Math.cos((i / N) * 2 * Math.PI),
        y + r * Math.sin((i / N) * 2 * Math.PI),
      ]),
    );
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const o: P2[] = [];
    for (const p of list) {
      while (o.length > 1) {
        const a = o[o.length - 2],
          b = o[o.length - 1];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        o.pop();
      }
      o.push(p);
    }
    o.pop();
    return o;
  };
  const h = [...half(pts), ...half([...pts].reverse())],
    at = [0];
  for (let i = 0; i < h.length; i++) {
    const a = h[i],
      b = h[(i + 1) % h.length];
    at.push(at[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = at[h.length],
    points: P2[] = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (length * i) / n;
    while (at[k + 1] < s) k++;
    const u = (s - at[k]) / (at[k + 1] - at[k] || 1),
      a = h[k],
      b = h[(k + 1) % h.length];
    points.push([mixN(a[0], b[0], u), mixN(a[1], b[1], u)]);
  }
  return { points, length };
};
/** place on a beltLoop: u 0..1 (wraps around) -> x, y, direction of travel in radians */
export const onLoop = (points: P2[], u: number): [number, number, number] => {
  const f = (((u % 1) + 1) % 1) * points.length,
    i = Math.floor(f) % points.length,
    a = points[i],
    b = points[(i + 1) % points.length],
    k = f - Math.floor(f);
  return [mixN(a[0], b[0], k), mixN(a[1], b[1], k), Math.atan2(b[1] - a[1], b[0] - a[0])];
};
export const shapeOf = (pts: P2[], ...holes: P2[][]) => {
  const v = (l: P2[]) => l.map(([x, y]) => new THREE.Vector2(x, y)),
    s = new THREE.Shape(v(pts));
  holes.forEach((h) => s.holes.push(new THREE.Path(v(h))));
  return s;
};
