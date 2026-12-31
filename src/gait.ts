/**
 * Running and walking as pure functions of time. Metres, the body faces negative x.
 * While a foot carries weight, the ball of the foot stays on ONE spot of the ground, so nobody skates.
 */
import * as THREE from "three";
import { mixN, sm, track } from "./core";

/** v = speed in m/s, T = seconds for two steps, down = part of the cycle a foot is on the ground */
export const RUN = { v: 2.8, T: 0.74, down: 0.347 };
export const WALK = { v: 0.95, T: 1.0, down: 0.59 };
type Gait = typeof RUN;

/** two bones a-b of length l1 and l2, the middle joint bends towards the pole point */
export const twoBone = (a: THREE.Vector3, b: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) => {
  const d = b.clone().sub(a),
    L = Math.min(l1 + l2 - 0.002, d.length()),
    u = d.normalize(),
    k = (l1 * l1 - l2 * l2 + L * L) / (2 * L),
    h = Math.sqrt(Math.max(0, l1 * l1 - k * k)),
    q = pole.clone().sub(a);
  q.addScaledVector(u, -q.dot(u)).normalize();
  return { mid: a.clone().addScaledVector(u, k).addScaledVector(q, h), end: a.clone().addScaledVector(u, L) };
};

/** ball of the foot, seen from the ankle */
const BALL = [-0.125, -0.085];
const turn = (x: number, y: number, a: number) => [
  x * Math.cos(a) - y * Math.sin(a),
  x * Math.sin(a) + y * Math.cos(a),
];
/** ankle [x, y, pitch] while the foot stands, q 0..1. pitch > 0 = heel up */
const stand = (g: Gait, pitch: (t: number) => number[], front: number) => (q: number) => {
  const a = pitch(q)[0],
    [ox, oy] = turn(-BALL[0], -BALL[1], a);
  return [front + BALL[0] + g.v * g.T * g.down * q + ox, a < 0 ? 0.085 + Math.sin(-a) * 0.045 : oy, a];
};
/** the leg in the air: leaves and lands with the speed of the ground, so there is no jerk */
const cycle =
  (
    g: Gait,
    onGround: (q: number) => number[],
    pitch: (t: number) => number[],
    lift: (u: number) => number,
    ease: number,
  ) =>
  (p: number) => {
    const c = ((p % 1) + 1) % 1;
    if (c < g.down) return onGround(c / g.down);
    const u = (c - g.down) / (1 - g.down),
      a = onGround(1),
      b = onGround(0),
      m = g.v * g.T * (1 - g.down) * ease,
      u2 = u * u,
      u3 = u2 * u;
    return [
      (2 * u3 - 3 * u2 + 1) * a[0] + (u3 - 2 * u2 + u) * m + (3 * u2 - 2 * u3) * b[0] + (u3 - u2) * m,
      mixN(a[1], b[1], sm(u, 0, 1)) + lift(u),
      pitch(u)[0],
    ];
  };

const runUp = track([
  [0, 0],
  [0.32, 0.4],
  [0.58, 0.3],
  [0.84, 0.09],
  [1, 0],
]);
/** ankle [x, y, pitch] seen from the hips at phase p = time / T. The other foot is half a cycle later */
export const runFoot = cycle(
  RUN,
  stand(RUN, track([[0, -0.2], [0.18, 0], [0.5, 0.02], [0.78, 0.4], [1, 0.85]]), -0.41 - BALL[0]), // prettier-ignore
  track([[0, 0.85], [0.3, 1.35], [0.62, 0.7], [0.86, -0.1], [1, -0.2]]), // prettier-ignore
  (u) => runUp(u)[0],
  0.55,
);
export const walkFoot = cycle(
  WALK,
  stand(WALK, track([[0, -0.27], [0.16, 0], [0.55, 0.02], [0.8, 0.28], [1, 0.62]]), -0.28), // prettier-ignore
  track([[0, 0.62], [0.3, 0.75], [0.62, 0.2], [0.86, -0.24], [1, -0.27]]), // prettier-ignore
  (u) => 0.055 * Math.sin(Math.PI * u) ** 2,
  0.7,
);
/** for checks: where the ball of the foot stands in the world, or null while it is in the air. Must not move during a step */
export const footprint = (gait: "run" | "walk", t: number) => {
  const g = gait === "run" ? RUN : WALK,
    p = t / g.T;
  if (p - Math.floor(p) >= g.down) return null;
  const f = (gait === "run" ? runFoot : walkFoot)(p),
    b = turn(BALL[0], BALL[1], f[2]);
  return { x: f[0] + b[0] - g.v * t, y: f[1] + b[1] };
};
