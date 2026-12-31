/**
 * Scooter CVT (belt drive with two variable pulleys) and centrifugal clutch, simplified but with honest motion.
 * The belt never changes length: when the front pulley closes and lifts the belt, the rear one opens by the matching amount.
 * Everything turns the same way round. Metres, front pulley at 0,0, rear pulley at +x, seen from +z.
 */
import React, { useMemo } from "react";
import * as THREE from "three";
import { Inst, type It, c01, mixN, sm } from "./core";
import { type P2, beltLoop, onLoop, shapeOf } from "./geometry";
import { noStrobe } from "./motion";

const DIST = 0.32,
  FRONT = [0.036, 0.066],
  REAR_LOW = 0.07,
  HUB_F = 0.0225,
  HUB_R = 0.0265, // big enough that the halves never touch, also when the pulley is closed
  TEETH = 44,
  BELT_W = 0.022,
  SLOPE = Math.tan((14 * Math.PI) / 180);
const beltLength = (a: number, b: number) =>
  2 * Math.sqrt(DIST * DIST - (b - a) ** 2) + Math.PI * (a + b) + 2 * (b - a) * Math.asin((b - a) / DIST);
const LENGTH = beltLength(FRONT[0], REAR_LOW);
/** belt radius on both pulleys. ratio 0 = low gear (pulling away), 1 = high gear (fast) */
export const cvtRadii = (ratio: number): [number, number] => {
  const a = mixN(FRONT[0], FRONT[1], c01(ratio));
  let lo = 0.02,
    hi = 0.1;
  for (let i = 0; i < 40; i++) {
    const b = (lo + hi) / 2;
    if (beltLength(a, b) > LENGTH) hi = b;
    else lo = b;
  }
  return [a, (lo + hi) / 2];
};

export type CvtState = { front: number; rear: number; bell: number; belt: number; ratio: number; grip: number };
/**
 * Angles at time t. speed = front pulley in rad/s, ratio 0..1, grip 0 (clutch open) .. 1 (clutch closed).
 * Throws when the marks would seem to turn backwards on video: use slow motion speeds.
 */
export const cvtState = (
  t: number,
  speed: (x: number) => number,
  ratio: (x: number) => number,
  grip: (x: number) => number,
  fps = 30,
): CvtState => {
  const n = Math.max(1, Math.ceil(t * 60)),
    h = t / n;
  let front = 0,
    rear = 0,
    bell = 0,
    belt = 0;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * h,
      w = speed(x),
      [a, b] = cvtRadii(ratio(x)),
      wr = (w * a) / b;
    front += w * h;
    belt += w * a * h;
    rear += wr * h;
    bell += wr * grip(x) * h;
  }
  const [a, b] = cvtRadii(ratio(t));
  noStrobe("belt teeth", (speed(t) * a) / fps, LENGTH / TEETH);
  noStrobe("fan blades", speed(t) / fps, Math.PI / 6);
  noStrobe("clutch shoes", (speed(t) * a) / b / fps, (Math.PI * 2) / 3);
  return { front, rear, bell, belt, ratio: ratio(t), grip: grip(t) };
};

const ring = (r0: number, r1: number, a0 = 0, a1 = Math.PI * 2) => {
  const q = new THREE.Shape();
  q.absarc(0, 0, r1, a0, a1, false);
  if (a1 - a0 > 6.28) {
    const h = new THREE.Path();
    h.absarc(0, 0, r0, 0, Math.PI * 2, true);
    q.holes.push(h);
  } else q.absarc(0, 0, r0, a1, a0, true);
  return q;
};
/** pulley half: cone face towards the belt (at z = r * SLOPE), flat back. dir 1 = outer half, -1 = inner half */
const sheave = (r0: number, r1: number, dir: number) => {
  const p: [number, number][] = [
      [r0, r0 * SLOPE],
      [r1, r1 * SLOPE],
      [r1, r1 * SLOPE + 0.0025],
      [r1 * 0.62, r1 * SLOPE * 0.62 + 0.007],
      [r0 + 0.004, r1 * SLOPE + 0.004],
      [r0, r1 * SLOPE + 0.004],
      [r0, r0 * SLOPE],
    ],
    g = new THREE.LatheGeometry(
      p.map(([x, y]) => new THREE.Vector2(x, y)),
      96,
    );
  return g.rotateX((dir * Math.PI) / 2);
};

/** s = cvtState(...). caseColor = null leaves the housing out, so the cones and the belt can be seen from the side */
export const Cvt: React.FC<{ s: CvtState; caseColor?: string | null }> = ({ s, caseColor = "#8d97a3" }) => {
  const m = useMemo(() => {
    const S = (color: string, metalness: number, roughness: number, side: THREE.Side = THREE.DoubleSide) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, side });
    return {
      front: S("#c9d0d7", 0.6, 0.3),
      rear: S("#8fb4dc", 0.55, 0.32),
      fan: S("#e3e8ec", 0.7, 0.35),
      dark: S("#737e8a", 0.6, 0.45),
      shoe: S("#a3adb7", 0.55, 0.42),
      lining: S("#d9811f", 0, 0.8),
      spring: S("#d8b04a", 0.8, 0.35),
      nut: S("#8d97a2", 0.6, 0.3),
      belt: S("#3a3430", 0, 0.7),
      tooth: S("#57504a", 0, 0.75),
      mark: new THREE.MeshStandardMaterial({ color: "#ffb21a", emissive: "#ff9a10", emissiveIntensity: 0.5 }),
      bell: new THREE.MeshPhysicalMaterial({
        color: "#dfe6ec",
        metalness: 0.4,
        roughness: 0.15,
        side: THREE.DoubleSide,
      }),
      red: new THREE.MeshStandardMaterial({ color: "#e2382c", emissive: "#c01810", emissiveIntensity: 0.4 }),
    };
  }, []);
  const g = useMemo(() => {
    const ex = (sh: THREE.Shape, depth: number, bevel = 0.001) =>
      new THREE.ExtrudeGeometry(sh, {
        depth,
        bevelEnabled: true,
        bevelSize: bevel,
        bevelThickness: bevel,
        curveSegments: 40,
      });
    const hull = (k: number) =>
      beltLoop([
        [0, 0, 0.086 - k],
        [DIST, 0, 0.1 - k],
      ]).points;
    return {
      frontIn: sheave(HUB_F, 0.072, -1),
      frontOut: sheave(HUB_F, 0.072, 1),
      rearIn: sheave(HUB_R, 0.078, -1),
      rearOut: sheave(HUB_R, 0.078, 1),
      shoe: ex(ring(0.036, 0.059, 0.05, 1.75), 0.016),
      lining: new THREE.ExtrudeGeometry(ring(0.0592, 0.0632, 0.08, 1.72), {
        depth: 0.016,
        bevelEnabled: false,
        curveSegments: 40,
      }),
      bell: ex(ring(0.0665, 0.0715), 0.024),
      wall: ex(shapeOf(hull(0), hull(0.008)), 0.078, 0.002),
      plate: new THREE.ShapeGeometry(shapeOf(hull(0.004))),
    };
  }, []);
  const [a, b] = cvtRadii(s.ratio),
    half = BELT_W / 2;
  // the outer front half and the inner rear half are fixed on their shafts; the other two slide and carry the belt sideways
  const zf = a * SLOPE,
    zr = zf; // both belt runs stay in one plane because the two pulleys slide the opposite way
  const loop = useMemo(
    () =>
      beltLoop([
        [0, 0, a],
        [DIST, 0, b],
      ]),
    [a, b],
  );
  const belt = useMemo(() => {
    const p: number[] = [],
      ix: number[] = [],
      P = loop.points,
      n = P.length;
    P.forEach((q, i) => {
      const [, , d] = onLoop(P, (i + 0.0001) / n),
        nx = Math.sin(d),
        ny = -Math.cos(d);
      // wedge section: wide outside, narrow inside
      (
        [
          [-0.0075, -half * 0.74],
          [0, -half],
          [0, half],
          [-0.0075, half * 0.74],
        ] as P2[]
      ).forEach(([o, z]) => p.push(q[0] + nx * o, q[1] + ny * o, z));
    });
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 4; k++) {
        const A = i * 4 + k,
          B = i * 4 + ((k + 1) % 4),
          j = ((i + 1) % n) * 4;
        ix.push(A, B, j + k, B, j + ((k + 1) % 4), j + k);
      }
    const o = new THREE.BufferGeometry();
    o.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    o.setIndex(ix);
    const flat = o.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
  }, [loop, half]);
  const [teeth, marks] = useMemo(() => {
    const T: It[] = [],
      M: It[] = [];
    for (let i = 0; i < TEETH; i++) {
      const [x, y, d] = onLoop(loop.points, i / TEETH + s.belt / LENGTH),
        nx = Math.sin(d),
        ny = -Math.cos(d);
      T.push({ p: [x - nx * 0.0085, y - ny * 0.0085, 0], r: [0, 0, d], s: [0.0095, 0.006, BELT_W * 0.66] });
      if (i % 11 === 0) M.push({ p: [x + nx * 0.0004, y + ny * 0.0004, 0], r: [0, 0, d], s: [0.016, 0.0016, BELT_W] });
    }
    return [T, M];
  }, [loop, s.belt]);
  const gapF = BELT_W / 2 - a * SLOPE,
    gapR = BELT_W / 2 - b * SLOPE,
    out = 0.0036 * s.grip; // the shoes swing out until the lining touches the bell
  const spin = (z: number, q: THREE.BufferGeometry, mat: THREE.Material) => (
    <mesh geometry={q} material={mat} position={[0, 0, z]} castShadow receiveShadow />
  );
  return (
    <group>
      {caseColor && (
        <>
          <mesh geometry={g.wall} position={[0, 0, -0.052]} castShadow receiveShadow>
            <meshStandardMaterial color={caseColor} metalness={0.8} roughness={0.42} />
          </mesh>
          <mesh geometry={g.plate} position={[0, 0, -0.05]} receiveShadow>
            <meshStandardMaterial color="#39434f" metalness={0.4} roughness={0.6} />
          </mesh>
        </>
      )}
      <group position={[0, 0, zf]}>
        <mesh geometry={belt} material={m.belt} castShadow receiveShadow />
        <Inst items={teeth} max={TEETH} shadow>
          <boxGeometry args={[1, 1, 1]} />
          <primitive object={m.tooth} attach="material" />
        </Inst>
        <Inst items={marks} max={8}>
          <boxGeometry args={[1, 1, 1]} />
          <primitive object={m.mark} attach="material" />
        </Inst>
      </group>
      {/* front pulley: driven by the engine, fan blades on the outer half */}
      <group rotation={[0, 0, s.front]}>
        {spin(zf - gapF, g.frontIn, m.front)}
        {spin(zf + gapF, g.frontOut, m.fan)}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.004]} material={m.dark}>
          <cylinderGeometry args={[HUB_F, HUB_F, 0.05, 48]} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <group key={i} rotation={[0, 0, (i * Math.PI) / 6]} position={[0, 0, zf + gapF + 0.024]}>
            <mesh position={[0.05, 0, 0]} rotation={[0, 0, 0.35]} material={i ? m.fan : m.red} castShadow>
              <boxGeometry args={[0.038, 0.0035, 0.014]} />
            </mesh>
          </group>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.045]} material={m.nut}>
          <cylinderGeometry args={[0.0125, 0.0125, 0.02, 6]} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.045]} material={m.nut}>
          <cylinderGeometry args={[0.011, 0.011, 0.06, 32]} />
        </mesh>
      </group>
      <group position={[DIST, 0, 0]}>
        {/* rear pulley and clutch shoes always turn together with the belt */}
        <group rotation={[0, 0, s.rear]}>
          {spin(zr - gapR, g.rearIn, m.rear)}
          {spin(zr + gapR, g.rearOut, m.rear)}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.012]} material={m.dark}>
            <cylinderGeometry args={[HUB_R, HUB_R, 0.062, 48]} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.045]} material={m.nut}>
            <cylinderGeometry args={[0.011, 0.011, 0.06, 32]} />
          </mesh>
          <group position={[0, 0, 0.048]}>
            {[0, 1, 2].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
                <group position={[Math.cos(0.9) * out, Math.sin(0.9) * out, 0]}>
                  <mesh geometry={g.shoe} material={m.shoe} castShadow />
                  <mesh geometry={g.lining} material={m.lining} />
                </group>
                <mesh
                  position={[Math.cos(0.25) * 0.047, Math.sin(0.25) * 0.047, 0.018]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={m.fan}
                >
                  <cylinderGeometry args={[0.005, 0.005, 0.008, 16]} />
                </mesh>
                <mesh
                  position={[Math.cos(1.95) * 0.047, Math.sin(1.95) * 0.047, 0.008]}
                  rotation={[0, 0, 1.95 + Math.PI / 2]}
                  scale={[1 + s.grip * 0.25, 1, 1]}
                  material={m.spring}
                >
                  <boxGeometry args={[0.022, 0.005, 0.005]} />
                </mesh>
              </group>
            ))}
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={m.dark}>
              <cylinderGeometry args={[0.055, 0.055, 0.003, 64]} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.006]} material={m.nut}>
              <cylinderGeometry args={[0.017, 0.017, 0.024, 6]} />
            </mesh>
          </group>
        </group>
        {/* the bell drives the wheel: it only turns when the shoes grip */}
        <group rotation={[0, 0, s.bell]} position={[0, 0, 0.044]}>
          <mesh geometry={g.bell} material={m.bell} castShadow />
          {Array.from({ length: 12 }, (_, i) => (
            <mesh
              key={i}
              position={[Math.cos(i * 0.5236) * 0.069, Math.sin(i * 0.5236) * 0.069, 0.0255]}
              material={i ? m.dark : m.red}
            >
              <sphereGeometry args={[i ? 0.0018 : 0.0032, 12, 10]} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
};
/** a pull-away in slow motion for cvtState: idle, clutch bites, then the ratio climbs */
export const cvtPullAway = {
  speed: (t: number) => 1.6 + 1.6 * sm(t, 1.6, 3.2),
  grip: (t: number) => sm(t, 1.9, 3.1),
  ratio: (t: number) => sm(t, 3.4, 6.6),
};
