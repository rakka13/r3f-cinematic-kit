/** Rider with a real silhouette: bent sleeves in one piece, jacket, full-face helmet, shoes, gloves that grip the bars. Metres, faces -x. */
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { type V3, mixN, sm } from "./core";
import { grid, limb, loft } from "./geometry";

/** helmet surface: a direction from the head centre -> a point on the shell (chin pushed forward, flat rim below) */
const shell = (x: number, y: number, z: number, k = 1): V3 => {
  const L = Math.hypot(x, y, z) || 1,
    a = x / L,
    b = y / L,
    c = z / L,
    chin = Math.max(0, -a) * sm(-b, -0.15, 0.55);
  return [
    (a * 0.152 - chin * 0.036) * k,
    Math.max(b * 0.152, -0.118 + 0.03 * (b * 0.152 + 0.118)) * k,
    c * 0.128 * k * (1 - 0.1 * sm(-b, 0.2, 0.9)),
  ];
};
const visor = (w: number, h: number, k: number) =>
  grid(18, 72, (r, q) => {
    const a = q * Math.PI * 2,
      e = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.62),
      f = e(Math.cos(a)) * r * w,
      g = 0.07 + e(Math.sin(a)) * r * h;
    return shell(-Math.cos(f) * Math.cos(g), Math.sin(g), Math.sin(f) * Math.cos(g), k);
  });
const band = (o: number, w: number, k: number) =>
  grid(48, 4, (u, v) => {
    const a = mixN(0.62, 3.0, u),
      z = o + (v - 0.5) * w;
    return shell(-Math.cos(a), Math.sin(a), z, k);
  });

/** cloth = jacket, skin = gloves, white = helmet, lens = visor */
export type RiderMaterials = Record<
  "cloth" | "jeans" | "skin" | "white" | "lens" | "dark" | "paint" | "plast",
  THREE.Material
>;
/** hands: child of the steering group, so they stay on the grips */
export const Hand: React.FC<{ m: RiderMaterials; at: V3; k: number }> = ({ m, at, k }) => (
  <group position={at}>
    {[0, 1, 2, 3].map((i) => (
      <mesh key={i} position={[0, 0, k * (-0.034 + i * 0.022)]} rotation={[0, 0, -0.5]} material={m.skin} castShadow>
        <torusGeometry args={[0.027, 0.0118 - Math.abs(i - 1.4) * 0.0008, 10, 22, 4.7]} />
      </mesh>
    ))}
    <mesh
      position={[0.026, 0.012, k * -0.002]}
      rotation={[0, 0, -0.5]}
      scale={[0.034, 0.021, 0.045]}
      material={m.skin}
      castShadow
    >
      <sphereGeometry args={[1, 24, 18]} />
    </mesh>
  </group>
);

/** wrist = where the glove ends, in bike space; look = how far the head turns into the corner */
export const Rider: React.FC<{ m: RiderMaterials; wrist: (k: number) => V3; look: number; sway: number }> = ({
  m,
  wrist,
  look,
  sway,
}) => {
  const g = useMemo(
    () => ({
      torso: loft([
        { x: 0.418, y: 0.945, h: 0.108, w: 0.15 },
        { x: 0.41, y: 0.99, h: 0.112, w: 0.152 },
        { x: 0.375, y: 1.12, h: 0.112, w: 0.158 },
        { x: 0.33, y: 1.27, h: 0.115, w: 0.18 },
        { x: 0.305, y: 1.36, h: 0.095, w: 0.17 },
        { x: 0.292, y: 1.415, h: 0.066, w: 0.085 },
      ]),
      hem: loft(
        [
          { x: 0.42, y: 0.93, h: 0.114, w: 0.157 },
          { x: 0.414, y: 0.965, h: 0.117, w: 0.158 },
        ],
        6,
      ),
      hips: loft([
        { x: 0.47, y: 0.88, h: 0.07, w: 0.13 },
        { x: 0.36, y: 0.9, h: 0.085, w: 0.15 },
      ]),
      neck: limb(
        [
          [0.29, 1.4, 0],
          [0.265, 1.47, 0],
          [0.25, 1.54, 0],
        ],
        [0.06, 0.062, 0.054],
        8,
      ),
      leg: [-1, 1].map((k) =>
        limb(
          [
            [0.42, 0.915, k * 0.085],
            [0.2, 0.895, k * 0.115],
            [0.01, 0.835, k * 0.135],
            [-0.035, 0.66, k * 0.13],
            [-0.02, 0.455, k * 0.12],
          ],
          [0.09, 0.084, 0.07, 0.063, 0.052],
        ),
      ),
      shoe: loft([
        { x: 0.035, y: 0.435, h: 0.03, w: 0.03 },
        { x: -0.02, y: 0.43, h: 0.048, w: 0.04 },
        { x: -0.09, y: 0.42, h: 0.04, w: 0.044 },
        { x: -0.17, y: 0.405, h: 0.027, w: 0.046 },
        { x: -0.22, y: 0.4, h: 0.018, w: 0.034 },
      ]),
      sole: loft([
        { x: 0.035, y: 0.385, h: 0.011, w: 0.034, e: 3 },
        { x: -0.08, y: 0.385, h: 0.011, w: 0.043, e: 3 },
        { x: -0.18, y: 0.385, h: 0.011, w: 0.049, e: 3 },
        { x: -0.24, y: 0.387, h: 0.01, w: 0.032, e: 3 },
      ]),
      helm: grid(72, 48, (u, v) => {
        const a = u * Math.PI * 2,
          b = (v - 0.5) * Math.PI;
        return shell(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
      }),
      seal: visor(1.32, 0.36, 1.022),
      glass: visor(1.24, 0.3, 1.036),
      s1: band(0, 0.3, 1.007),
      s2: band(0.27, 0.07, 1.007),
      s3: band(-0.27, 0.07, 1.007),
    }),
    [],
  );
  const lift = sway * 0.3,
    W = [wrist(-1), wrist(1)],
    key = [...W[0], ...W[1], lift].map((v) => v.toFixed(4)).join();
  const arms = useMemo(
    () =>
      [-1, 1].map((k, i) => {
        const h = W[i],
          s: V3 = [0.31, 1.335 + lift, k * 0.15],
          e: V3 = [mixN(s[0], h[0], 0.5) + 0.035, 1.13, mixN(s[2], h[2], 0.5) + k * 0.075],
          q = (a: V3, b: V3, u: number): V3 => [mixN(a[0], b[0], u), mixN(a[1], b[1], u), mixN(a[2], b[2], u)];
        const a = q(s, e, 0.5),
          b = q(e, h, 0.5);
        a[1] += 0.012;
        return {
          sleeve: limb([s, a, e, b, h], [0.066, 0.058, 0.052, 0.046, 0.037]),
          cuff: limb([q(e, h, 0.86), q(e, h, 0.93), q(e, h, 1.0)], [0.042, 0.043, 0.04], 6),
        };
      }),
    [key],
  );
  useEffect(
    () => () =>
      arms.forEach((a) => {
        a.sleeve.dispose();
        a.cuff.dispose();
      }),
    [arms],
  );
  const X = (q: THREE.BufferGeometry, mat: THREE.Material, key?: React.Key) => (
    <mesh key={key} geometry={q} material={mat} castShadow receiveShadow />
  );
  return (
    <group>
      {X(g.hips, m.jeans)}
      {g.leg.map((q, i) => X(q, m.jeans, i))}
      <group position={[0, lift, 0]}>
        {X(g.torso, m.cloth)}
        {X(g.hem, m.dark)}
        {X(g.neck, m.dark)}
      </group>
      {arms.map((a, i) => (
        <React.Fragment key={i}>
          {X(a.sleeve, m.cloth)}
          {X(a.cuff, m.dark)}
        </React.Fragment>
      ))}
      {[-1, 1].map((k) => (
        <group key={k} position={[0, 0, k * 0.122]} rotation={[0, 0, 0]}>
          {X(g.shoe, m.dark)}
          {X(g.sole, m.white)}
        </group>
      ))}
      <group position={[0.245, 1.6 + lift, 0]} rotation={[0, look, 0.06]}>
        {X(g.helm, m.white)}
        {X(g.seal, m.plast)}
        {X(g.glass, m.lens)}
        {X(g.s1, m.paint)}
        {X(g.s2, m.dark)}
        {X(g.s3, m.dark)}
      </group>
    </group>
  );
};
