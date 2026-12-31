/** Daylight city from OpenStreetMap building outlines. */
import React, { useMemo } from "react";
import * as THREE from "three";
import { rnd } from "./core";
import { createFacadeMaterial, facadeStyle } from "./facade";
import { type Osm, ribbon } from "./osm";

/** facade: 16 x 16 windows of 3.5 m, glass a bit different in every window */
const facade = () => {
  const N = 16,
    px = 32,
    mk = (f: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement("canvas");
      c.width = c.height = N * px;
      f(c.getContext("2d")!);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 16;
      return t;
    };
  const win = (g: CanvasRenderingContext2D, col: (i: number) => string, bg: string) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < N * N; i++) {
      g.fillStyle = col(i);
      g.fillRect((i % N) * px + 5, Math.floor(i / N) * px + 8, px - 10, px - 14);
    }
  };
  const map = mk((g) =>
    win(
      g,
      (i) => {
        const k = 0.7 + 0.5 * rnd(i * 3);
        return `rgb(${62 * k},${86 * k},${108 * k})`;
      },
      "#ffffff",
    ),
  );
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, rough: mk((g) => win(g, () => "#282828", "#dddddd")) };
};
/**
 * All buildings of a map as two meshes (walls, roofs).
 * detailed = facades from facade.ts + plant rooms on the roofs, sweep = sweepLine() value that switches them on,
 * roads = also draw plain grey streets (leave it off when you use Streets), skip = leave out buildings at (x, z).
 */
export const DayCity: React.FC<{
  data: Osm;
  scale?: number;
  skip?: (x: number, z: number) => boolean;
  detailed?: boolean;
  sweep?: number;
  roads?: boolean;
}> = ({ data: d, scale: k = 1, skip, detailed = true, sweep = 99, roads = false }) => {
  const g = useMemo(() => {
      const FA: number[] = [],
        FB: number[] = [],
        wall: number[][] = [[], [], [], []],
        roof: number[][] = [[], [], []],
        U = 1 / 56,
        C = ["#d9d3c7", "#c3c6c6", "#b9ad9d", "#e4e1da", "#a9b3ba", "#cdbfa9"].map((c) => new THREE.Color(c)),
        R = ["#a5523a", "#8d4a38", "#b56a4a", "#7d7a76", "#93908a"].map((c) => new THREE.Color(c)),
        F = ["#8b8a87", "#a19e98", "#6f7274"].map((c) => new THREE.Color(c));
      d.b.forEach((q, id) => {
        const h = q[0],
          n = (q.length - 1) / 2;
        if (skip?.(q[1], q[2])) return;
        const p: THREE.Vector2[] = [];
        for (let i = 0; i < n; i++) p.push(new THREE.Vector2(q[1 + i * 2], q[2 + i * 2]));
        if (THREE.ShapeUtils.area(p) < 0) p.reverse();
        const low = h < 13,
          w = C[Math.floor(rnd(id) * 6)],
          s = 0.82 + 0.3 * rnd(id + 0.3),
          rc = low ? R[Math.floor(rnd(id + 0.7) * 5)] : F[Math.floor(rnd(id + 0.7) * 3)];
        let u = Math.floor(rnd(id) * 16) / 16;
        const v0 = Math.floor(rnd(id + 0.5) * 16) / 16;
        for (let i = 0; i < n; i++) {
          const a = p[i],
            c = p[(i + 1) % n],
            L = a.distanceTo(c);
          if (L < 0.2) continue;
          const nx = (c.y - a.y) / L,
            nz = -(c.x - a.x) / L,
            u1 = u + L * U,
            v1 = v0 + h * U;
          for (const [q2, y, uu, vv] of [
            [a, 0, u, v0],
            [a, h, u, v1],
            [c, h, u1, v1],
            [a, 0, u, v0],
            [c, h, u1, v1],
            [c, 0, u1, v0],
          ] as [THREE.Vector2, number, number, number][]) {
            wall[0].push(q2.x * k, y * k, q2.y * k);
            wall[1].push(uu, vv);
            wall[2].push(nx, 0, nz);
            if (detailed) {
              FA.push(q2 === a ? 0 : L, y, L, h);
              FB.push(rnd(id + 0.11), facadeStyle(h, rnd(id + 0.23)));
            }
            const ao = s * (y === 0 ? 0.7 : 1);
            wall[3].push(w.r * ao, w.g * ao, w.b * ao);
          }
          u = u1;
        }
        let cx = 0,
          cz = 0;
        p.forEach((q2) => {
          cx += q2.x / n;
          cz += q2.y / n;
        });
        const top = low ? h + 1.6 + 1.6 * rnd(id + 0.9) : h;
        if (low)
          for (let i = 0; i < n; i++) {
            const a = p[i],
              c = p[(i + 1) % n],
              A = new THREE.Vector3(a.x, h, a.y),
              B = new THREE.Vector3(cx, top, cz),
              D = new THREE.Vector3(c.x, h, c.y),
              N = B.clone().sub(A).cross(D.clone().sub(A)).normalize();
            if (N.y < 0) N.negate();
            for (const v of [A, B, D]) {
              roof[0].push(v.x * k, v.y * k, v.z * k);
              roof[1].push(N.x, N.y, N.z);
              roof[2].push(rc.r * s, rc.g * s, rc.b * s);
            }
          }
        else
          for (const f of THREE.ShapeUtils.triangulateShape(p, []))
            for (const j of [f[0], f[2], f[1]]) {
              roof[0].push(p[j].x * k, h * k, p[j].y * k);
              roof[1].push(0, 1, 0);
              roof[2].push(rc.r * s, rc.g * s, rc.b * s);
            }
        if (detailed && !low) {
          const A = Math.sqrt(Math.abs(THREE.ShapeUtils.area(p))),
            inside = (x: number, y: number) => {
              let o = false;
              for (let i = 0, j = n - 1; i < n; j = i++)
                if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x)
                  o = !o;
              return o;
            };
          const e = p[1].clone().sub(p[0]).normalize(),
            box = (x: number, z: number, a: number, b: number, H: number, sh: number) => {
              const P = [
                [-a, -b],
                [a, -b],
                [a, b],
                [-a, b],
              ].map(([i, j]) => [x + e.x * i - e.y * j, z + e.y * i + e.x * j]);
              if (!P.every(([i, j]) => inside(i, j))) return;
              const T = (v: number[][], N: number[]) =>
                [0, 1, 2, 0, 2, 3].forEach((i) => {
                  roof[0].push(v[i][0] * k, v[i][1] * k, v[i][2] * k);
                  roof[1].push(...N);
                  roof[2].push(sh, sh * 0.99, sh * 0.96);
                });
              T(
                P.map(([i, j]) => [i, h + H, j]),
                [0, 1, 0],
              );
              P.forEach((u, i) => {
                const w = P[(i + 1) % 4],
                  l = Math.hypot(w[0] - u[0], w[1] - u[1]);
                T(
                  [
                    [u[0], h, u[1]],
                    [w[0], h, w[1]],
                    [w[0], h + H, w[1]],
                    [u[0], h + H, u[1]],
                  ],
                  [(w[1] - u[1]) / l, 0, -(w[0] - u[0]) / l],
                );
              });
            };
          if (A > 12)
            box(
              cx + A * 0.1 * (rnd(id + 0.41) - 0.5),
              cz,
              A * 0.2,
              A * 0.13,
              3 + 2.5 * rnd(id + 0.37),
              0.42 + 0.2 * rnd(id + 0.47),
            );
          if (A > 9)
            for (let i = 0; i < 7; i++)
              box(
                cx + A * 0.8 * (rnd(id * 7 + i) - 0.5),
                cz + A * 0.8 * (rnd(id * 7 + i + 0.5) - 0.5),
                1.3,
                0.9,
                1.5,
                0.5,
              );
        }
      });
      const G = (p: number[], nn: number[], c: number[], uv?: number[]) => {
        const b = new THREE.BufferGeometry();
        b.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
        b.setAttribute("normal", new THREE.Float32BufferAttribute(nn, 3));
        b.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
        if (uv) b.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        return b;
      };
      const gw = G(wall[0], wall[2], wall[3], wall[1]);
      if (detailed) {
        gw.setAttribute("fa", new THREE.Float32BufferAttribute(FA, 4));
        gw.setAttribute("fb", new THREE.Float32BufferAttribute(FB, 2));
      }
      return {
        w: gw,
        r: G(roof[0], roof[1], roof[2]),
        road: ribbon(
          (detailed && skip
            ? d.r.filter((q) => {
                for (let i = 1; i < q.length; i += 2) if (skip(q[i], q[i + 1])) return false;
                return true;
              })
            : d.r
          ).map((q) => ({ w: q[0], p: q.slice(1) })),
          k,
          0.012,
        ),
      };
    }, [d, k, detailed]),
    f = useMemo(facade, []),
    bg = useMemo(() => (detailed ? createFacadeMaterial(k) : null), [detailed, k]);
  if (bg) bg.userData.u.mg.value = sweep;
  return (
    <>
      {bg ? (
        <mesh geometry={g.w} material={bg} castShadow receiveShadow frustumCulled={false} />
      ) : (
        <mesh geometry={g.w} castShadow receiveShadow frustumCulled={false}>
          <meshStandardMaterial
            vertexColors
            map={f.map}
            roughnessMap={f.rough}
            roughness={1}
            metalness={0.1}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      <mesh geometry={g.r} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      {roads && (
        <mesh geometry={g.road} receiveShadow frustumCulled={false}>
          <meshBasicMaterial color="#5c5f63" side={THREE.DoubleSide} />
        </mesh>
      )}
    </>
  );
};
