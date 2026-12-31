/**
 * Organic shapes without a modelling program: describe a body with soft volumes that melt together (signed distances),
 * then wrap one closed skin around them. Used for people, hands, shoes and cloth.
 */
import * as THREE from "three";

export type P = [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;
const cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** round bar from a to b, radius ra -> rb */
export const bar = (a: P, b: P, ra: number, rb = ra): Sdf => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    l = dx * dx + dy * dy + dz * dz || 1e-9;
  return (x, y, z) => {
    const px = x - a[0],
      py = y - a[1],
      pz = z - a[2],
      h = cl((px * dx + py * dy + pz * dz) / l),
      qx = px - dx * h,
      qy = py - dy * h,
      qz = pz - dz * h;
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - ra - (rb - ra) * h;
  };
};
/** chain of bars through points */
export const chain = (p: P[], r: number[], k = 0.0015): Sdf =>
  melt(k, ...p.slice(1).map((q, i) => bar(p[i], q, r[i], r[i + 1])));
/** egg: centre, half sizes [side, up, front] */
export const egg =
  (c: P, r: P): Sdf =>
  (x, y, z) => {
    const a = (x - c[0]) / r[0],
      b = (y - c[1]) / r[1],
      d = (z - c[2]) / r[2],
      k0 = Math.sqrt(a * a + b * b + d * d),
      e = a / r[0],
      f = b / r[1],
      g = d / r[2],
      k1 = Math.sqrt(e * e + f * f + g * g);
    return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  };
export const block =
  (c: P, h: P, r: number): Sdf =>
  (x, y, z) => {
    const a = Math.abs(x - c[0]) - h[0],
      b = Math.abs(y - c[1]) - h[1],
      d = Math.abs(z - c[2]) - h[2];
    return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(0, Math.max(a, b, d)) - r;
  };
export const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
/** melt volumes together, k = width of the soft joint */
export const melt =
  (k: number, ...f: Sdf[]): Sdf =>
  (x, y, z) => {
    let d = f[0](x, y, z);
    for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k);
    return d;
  };
export const carve =
  (f: Sdf, g: Sdf, k: number): Sdf =>
  (x, y, z) =>
    smax(f(x, y, z), -g(x, y, z), k);
/** keep the side the normal points AWAY from */
export const slice = (f: Sdf, p: P, n: P, k = 0.004): Sdf => {
  const l = Math.hypot(...n),
    a = n[0] / l,
    b = n[1] / l,
    c = n[2] / l;
  return (x, y, z) => smax(f(x, y, z), (x - p[0]) * a + (y - p[1]) * b + (z - p[2]) * c, k);
};
export const both =
  (f: Sdf): Sdf =>
  (x, y, z) =>
    f(Math.abs(x), y, z);

export type Paint = (
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  out: THREE.Color,
) => number | void; // may return a smooth distance (< 0 = marking), drawn sharp in the shader, see marked()
/** one closed skin around f (naive surface nets + a step back onto the true surface). ao = how far to feel for creases */
export const skin = (
  f: Sdf,
  lo: P,
  hi: P,
  step: number,
  paint: Paint,
  ao = step * 5,
  deep: number | Sdf = 0.55,
): THREE.BufferGeometry => {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 2),
    [nx, ny, nz] = n,
    V = new Float32Array(nx * ny * nz).fill(1),
    B = 6,
    reach = step * B * 0.95;
  const X = (i: number) => lo[0] + i * step,
    Y = (j: number) => lo[1] + j * step,
    Z = (k: number) => lo[2] + k * step,
    at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k0 = 0; k0 < nz; k0 += B)
    for (let j0 = 0; j0 < ny; j0 += B)
      for (let i0 = 0; i0 < nx; i0 += B) {
        const m = f(X(i0 + B / 2), Y(j0 + B / 2), Z(k0 + B / 2));
        const far = Math.abs(m) > reach * 1.5;
        for (let k = k0; k < Math.min(nz, k0 + B); k++)
          for (let j = j0; j < Math.min(ny, j0 + B); j++)
            for (let i = i0; i < Math.min(nx, i0 + B); i++) V[at(i, j, k)] = far ? m : f(X(i), Y(j), Z(k));
      }
  const id = new Int32Array(nx * ny * nz).fill(-1),
    pos: number[] = [],
    nor: number[] = [],
    col: number[] = [],
    pol: number[] = [],
    idx: number[] = [],
    c = new THREE.Color(),
    e = step * 0.35;
  const E = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a0 = i + nx * (j + ny * k),
          a1 = a0 + nx,
          a2 = a0 + nx * ny,
          a3 = a2 + nx,
          neg = V[a0] < 0;
        if (
          V[a0 + 1] < 0 === neg &&
          V[a1] < 0 === neg &&
          V[a1 + 1] < 0 === neg &&
          V[a2] < 0 === neg &&
          V[a2 + 1] < 0 === neg &&
          V[a3] < 0 === neg &&
          V[a3 + 1] < 0 === neg
        )
          continue;
        const v = [V[a0], V[a0 + 1], V[a1], V[a1 + 1], V[a2], V[a2 + 1], V[a3], V[a3 + 1]];
        let x = 0,
          y = 0,
          z = 0,
          m = 0;
        for (const [a, b] of E)
          if (v[a] < 0 !== v[b] < 0) {
            const u = v[a] / (v[a] - v[b]);
            x += (a & 1) + u * ((b & 1) - (a & 1));
            y += ((a >> 1) & 1) + u * (((b >> 1) & 1) - ((a >> 1) & 1));
            z += (a >> 2) + u * ((b >> 2) - (a >> 2));
            m++;
          }
        x = X(i + x / m);
        y = Y(j + y / m);
        z = Z(k + z / m);
        let gx = 0,
          gy = 0,
          gz = 0;
        for (let r = 0; r < 2; r++) {
          gx = f(x + e, y, z) - f(x - e, y, z);
          gy = f(x, y + e, z) - f(x, y - e, z);
          gz = f(x, y, z + e) - f(x, y, z - e);
          const l = Math.hypot(gx, gy, gz) || 1,
            d = Math.max(-step * 0.6, Math.min(step * 0.6, f(x, y, z)));
          gx /= l;
          gy /= l;
          gz /= l;
          if (r < 1) {
            x -= gx * d;
            y -= gy * d;
            z -= gz * d;
          }
        }
        id[at(i, j, k)] = pos.length / 3;
        pos.push(x, y, z);
        nor.push(gx, gy, gz);
        pol.push(paint(x, y, z, gx, gy, gz, c) ?? 1);
        const q =
          1 -
          (typeof deep === "number" ? deep : deep(x, y, z)) * (1 - cl(f(x + gx * ao, y + gy * ao, z + gz * ao) / ao));
        col.push(c.r * q, c.g * q * (0.94 + 0.06 * q), c.b * q * (0.9 + 0.1 * q));
      }
  const quad = (a: number, b: number, c2: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c2 < 0 || d < 0) return;
    if (flip) idx.push(a, c2, b, a, d, c2);
    else idx.push(a, b, c2, a, c2, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = V[at(i, j, k)] < 0;
        if (s !== V[at(i + 1, j, k)] < 0)
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
        if (s !== V[at(i, j + 1, k)] < 0)
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
        if (s !== V[at(i, j, k + 1)] < 0)
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("mark", new THREE.Float32BufferAttribute(pol, 1));
  g.setIndex(idx);
  return g;
};
/** material for a skin whose paint returns a distance: markings get a sharp edge, however coarse the skin is */
export const marked = <M extends THREE.MeshPhysicalMaterial>(m: M, color: string, dim = 1): M => {
  // dim < 1 also dims the shine on the marking (inside of a mouth)
  const c = new THREE.Color(color);
  m.onBeforeCompile = (s) => {
    s.uniforms.uMark = { value: c };
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float mark; varying float vMark;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMark = mark;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uMark; varying float vMark;")
      .replace(
        "#include <color_fragment>",
        "float kMark = 1.0 - smoothstep(-fwidth(vMark) * 0.7, fwidth(vMark) * 0.7, vMark); float gMark = max(vColor.r, max(vColor.g, vColor.b));\n#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uMark * clamp(gMark * 1.25, 0.45, 1.0), kMark);",
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight *= mix(1.0, ${dim.toFixed(3)}, kMark);\n#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "mark" + color + dim;
  return m;
};
