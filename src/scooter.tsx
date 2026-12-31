/**
 * Generic automatic scooter built from curved sections, no real brand. Metres, faces -x, left side = +z.
 * Wheels roll by distance; handlebar, fork and front wheel turn about the raked steering axis.
 */
import React, { useMemo } from "react";
import * as THREE from "three";
import { Rod, type V3 } from "./core";
import { loft } from "./geometry";
import type { Ride } from "./motion";
import { Hand, Rider } from "./rider";
import { type Surface, grainSurface, tyreSurface } from "./surfaces";

export const SCOOTER_WHEEL_RADIUS = 0.285,
  SCOOTER_WHEELBASE = 1.27,
  SCOOTER_REAR_X = 0.64;
const FRONT_X = SCOOTER_REAR_X - SCOOTER_WHEELBASE;
const useMats = (col: string) =>
  useMemo(() => {
    const paint = grainSurface(3, [1, 1], 0.45, 1, 0.5),
      plast = grainSurface(9, [3, 3], 0.7, 1, 1),
      cast = grainSurface(15, [2, 2], 0.45, 1, 1),
      tyre = tyreSurface(),
      P = (o: THREE.MeshPhysicalMaterialParameters, s: Surface, b: number) =>
        new THREE.MeshPhysicalMaterial({
          ...o,
          bumpMap: s.bumpMap,
          bumpScale: b,
          roughnessMap: s.roughnessMap,
          side: THREE.DoubleSide,
        });
    return {
      paint: P({ color: col, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09 }, paint, 0.15),
      white: P({ color: "#e9ebec", roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09 }, paint, 0.15),
      plast: P({ color: "#1b1d20", roughness: 0.7 }, plast, 1.2),
      seat: P({ color: "#121315", roughness: 0.8 }, plast, 2.4),
      cast: P({ color: "#a9afb5", metalness: 0.85, roughness: 0.55 }, cast, 1.4),
      rim: P({ color: "#2a2d31", metalness: 0.7, roughness: 0.4, clearcoat: 0.5 }, cast, 0.4),
      chrome: P({ color: "#d8dde2", metalness: 1, roughness: 0.22 }, cast, 0.2),
      tyre: P({ color: "#17181a", roughness: 0.95 }, tyre, 5),
      dark: P({ color: "#0b0c0e", roughness: 0.6 }, plast, 0.8),
      disc: P({ color: "#b9bfc5", metalness: 1, roughness: 0.35 }, cast, 0.4),
      lens: new THREE.MeshPhysicalMaterial({ color: "#0e1319", roughness: 0.06, clearcoat: 1 }),
      cloth: P({ color: "#e39a1d", roughness: 0.9 }, plast, 1.6),
      jeans: P({ color: "#2c4566", roughness: 0.95 }, plast, 4),
      skin: P({ color: "#1f2225", roughness: 0.8 }, plast, 1.5),
    };
  }, [col]);
type Materials = ReturnType<typeof useMats>;

const Wheel: React.FC<{ a: number; m: Materials; disc?: boolean }> = ({ a, m, disc }) => {
  const g = useMemo(() => {
    const tr = 0.047,
      R = SCOOTER_WHEEL_RADIUS - tr,
      pr: THREE.Vector2[] = [],
      n = 28;
    for (let i = 0; i <= n; i++) {
      const q = -2.2 + (4.4 * i) / n;
      pr.push(new THREE.Vector2(R + Math.cos(q) * tr, Math.sin(q) * tr * 1.02));
    }
    const spoke = new THREE.Shape();
    spoke.moveTo(-0.016, 0.03);
    spoke.quadraticCurveTo(0.012, 0.11, 0.03, 0.212);
    spoke.lineTo(0.05, 0.209);
    spoke.quadraticCurveTo(0.036, 0.1, 0.018, 0.028);
    spoke.closePath();
    const rim = new THREE.LatheGeometry(
      [
        [0.196, -0.036],
        [0.214, -0.04],
        [0.221, -0.033],
        [0.208, -0.02],
        [0.2, 0],
        [0.208, 0.02],
        [0.221, 0.033],
        [0.214, 0.04],
        [0.196, 0.036],
        [0.19, 0],
        [0.196, -0.036],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      80,
    );
    return {
      tyre: new THREE.LatheGeometry(pr, 96).rotateX(Math.PI / 2),
      rim: rim.rotateX(Math.PI / 2),
      spoke: new THREE.ExtrudeGeometry(spoke, {
        depth: 0.012,
        bevelEnabled: true,
        bevelSize: 0.004,
        bevelThickness: 0.006,
        bevelSegments: 4,
        curveSegments: 14,
      }).translate(0, 0, -0.006),
      disc: new THREE.RingGeometry(0.055, 0.1, 60, 1),
    };
  }, []);
  return (
    <group rotation={[0, 0, a]}>
      <mesh geometry={g.tyre} material={m.tyre} castShadow />
      <mesh geometry={g.rim} material={m.rim} castShadow />
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 5]}>
          <mesh geometry={g.spoke} material={m.rim} castShadow />
          <mesh geometry={g.spoke} material={m.rim} scale={[-1, 1, 1]} rotation={[0, 0, -0.16]} castShadow />
        </group>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]} material={m.cast}>
        <cylinderGeometry args={[0.036, 0.036, 0.11, 28]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={m.chrome}>
        <cylinderGeometry args={[0.012, 0.012, 0.15, 6]} />
      </mesh>
      <Rod a={[0, 0.193, 0]} b={[0.004, 0.166, 0.01]} r={0.004}>
        <meshStandardMaterial color="#e8c23a" metalness={0.7} roughness={0.3} />
      </Rod>
      {disc && (
        <group position={[0, 0, 0.05]}>
          <mesh geometry={g.disc} material={m.disc} />
          {Array.from({ length: 12 }, (_, i) => (
            <mesh
              key={i}
              position={[Math.cos(i * 0.5236) * 0.082, Math.sin(i * 0.5236) * 0.082, 0.001]}
              material={m.dark}
            >
              <circleGeometry args={[0.006, 12]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};
/* steering axis: from the head tube down to the front hub, leaning back */
const HEAD: V3 = [-0.395, 0.95, 0],
  RAKE = Math.atan2(-0.395 - (FRONT_X + 0.05), 0.95 - SCOOTER_WHEEL_RADIUS);
/** a point of the bike after the handlebar turned by d */
export const steered = (p: V3, d: number) =>
  new THREE.Vector3(...p)
    .sub(new THREE.Vector3(...HEAD))
    .applyAxisAngle(new THREE.Vector3(Math.sin(RAKE), Math.cos(RAKE), 0).normalize(), d)
    .add(new THREE.Vector3(...HEAD))
    .toArray() as V3;
const Steer: React.FC<{ d: number; children: React.ReactNode }> = ({ d, children }) => (
  <group position={HEAD}>
    <group rotation={[0, 0, -RAKE]}>
      <group rotation={[0, d, 0]}>
        <group rotation={[0, 0, RAKE]}>
          <group position={[-HEAD[0], -HEAD[1], -HEAD[2]]}>{children}</group>
        </group>
      </group>
    </group>
  </group>
);

/** s = result of ride(), t = seconds (only for the small body sway), rider = false gives a bike without a person */
export const Scooter: React.FC<{ s: Ride; t: number; color?: string; rider?: boolean }> = ({
  s,
  t,
  color = "#d01522",
  rider = true,
}) => {
  const m = useMats(color),
    g = useMemo(
      () => ({
        tail: loft([
          { x: 0.13, y: 0.6, h: 0.13, w: 0.1 },
          { x: 0.3, y: 0.62, h: 0.135, w: 0.135 },
          { x: 0.52, y: 0.68, h: 0.12, w: 0.15 },
          { x: 0.76, y: 0.77, h: 0.085, w: 0.13 },
          { x: 0.96, y: 0.85, h: 0.045, w: 0.085 },
          { x: 1.06, y: 0.89, h: 0.022, w: 0.04 },
        ]),
        under: loft([
          { x: 0.12, y: 0.42, h: 0.09, w: 0.12, e: 3 },
          { x: 0.3, y: 0.46, h: 0.1, w: 0.135, e: 3 },
          { x: 0.52, y: 0.55, h: 0.075, w: 0.13 },
          { x: 0.8, y: 0.69, h: 0.03, w: 0.1 },
        ]),
        seat: loft([
          { x: 0.1, y: 0.745, h: 0.035, w: 0.075 },
          { x: 0.26, y: 0.775, h: 0.045, w: 0.115, e: 2.8 },
          { x: 0.46, y: 0.795, h: 0.05, w: 0.14, e: 2.8 },
          { x: 0.58, y: 0.84, h: 0.055, w: 0.14, e: 2.8 },
          { x: 0.8, y: 0.905, h: 0.045, w: 0.12, e: 2.6 },
          { x: 0.95, y: 0.93, h: 0.025, w: 0.08 },
        ]),
        floor: loft([
          { x: -0.3, y: 0.36, h: 0.05, w: 0.13, e: 3.4 },
          { x: -0.16, y: 0.325, h: 0.05, w: 0.165, e: 3.6 },
          { x: 0.02, y: 0.325, h: 0.05, w: 0.165, e: 3.6 },
          { x: 0.17, y: 0.37, h: 0.065, w: 0.14, e: 3 },
        ]),
        shield: loft([
          { x: -0.26, y: 0.34, h: 0.045, w: 0.12 },
          { x: -0.31, y: 0.5, h: 0.05, w: 0.2 },
          { x: -0.36, y: 0.68, h: 0.05, w: 0.215 },
          { x: -0.41, y: 0.84, h: 0.045, w: 0.17 },
          { x: -0.43, y: 0.94, h: 0.035, w: 0.09 },
        ]),
        nose: loft([
          { x: -0.41, y: 0.52, h: 0.025, w: 0.05 },
          { x: -0.46, y: 0.64, h: 0.06, w: 0.11 },
          { x: -0.5, y: 0.77, h: 0.075, w: 0.135 },
          { x: -0.485, y: 0.9, h: 0.055, w: 0.11 },
          { x: -0.45, y: 0.97, h: 0.03, w: 0.06 },
        ]),
        grab: loft([
          { x: 0.86, y: 0.945, h: 0.012, w: 0.11 },
          { x: 1.0, y: 0.97, h: 0.014, w: 0.1 },
          { x: 1.1, y: 0.98, h: 0.012, w: 0.06 },
        ]),
        cowl: loft([
          { x: -0.335, y: 1.0, h: 0.03, w: 0.1 },
          { x: -0.4, y: 1.03, h: 0.055, w: 0.16 },
          { x: -0.47, y: 1.03, h: 0.06, w: 0.14 },
          { x: -0.52, y: 1.015, h: 0.035, w: 0.08 },
        ]),
        ffend: loft(
          Array.from({ length: 7 }, (_, i) => {
            const a = 0.35 + i * 0.32,
              k = Math.sin((i / 6) * Math.PI);
            return {
              x: FRONT_X + Math.cos(a) * 0.315,
              y: SCOOTER_WHEEL_RADIUS + Math.sin(a) * 0.315,
              h: 0.006 + 0.008 * k,
              w: 0.035 + 0.032 * k,
            };
          }),
        ),
        rfend: loft(
          Array.from({ length: 5 }, (_, i) => {
            const a = 0.15 + i * 0.27;
            return {
              x: SCOOTER_REAR_X + Math.cos(a) * 0.32,
              y: SCOOTER_WHEEL_RADIUS + Math.sin(a) * 0.32,
              h: 0.009,
              w: 0.052,
            };
          }),
        ),
        cvt: loft([
          { x: 0.08, y: 0.345, h: 0.082, w: 0.028, e: 3.2 },
          { x: 0.22, y: 0.337, h: 0.088, w: 0.034, e: 3.2 },
          { x: 0.42, y: 0.318, h: 0.094, w: 0.036, e: 3.2 },
          { x: 0.62, y: 0.293, h: 0.1, w: 0.032, e: 3.2 },
        ]),
        muff: loft([
          { x: 0.28, y: 0.29, h: 0.035, w: 0.03 },
          { x: 0.42, y: 0.32, h: 0.055, w: 0.05 },
          { x: 0.78, y: 0.42, h: 0.06, w: 0.052 },
          { x: 0.94, y: 0.465, h: 0.04, w: 0.035 },
        ]),
      }),
      [],
    );
  const M = ({ q, mat }: { q: THREE.BufferGeometry; mat: THREE.Material }) => (
    <mesh geometry={q} material={mat} castShadow receiveShadow />
  );
  return (
    <group position={[s.x, 0, s.z]} rotation={new THREE.Euler(s.lean, s.yaw, 0, "YXZ")}>
      <group position={[-SCOOTER_REAR_X, 0, 0]}>
        <group position={[SCOOTER_REAR_X, SCOOTER_WHEEL_RADIUS, 0]}>
          <Wheel a={s.rear / SCOOTER_WHEEL_RADIUS} m={m} />
        </group>
        {M({ q: g.tail, mat: m.paint })}
        {M({ q: g.under, mat: m.plast })}
        {M({ q: g.seat, mat: m.seat })}
        {M({ q: g.floor, mat: m.plast })}
        {M({ q: g.shield, mat: m.paint })}
        {M({ q: g.nose, mat: m.white })}
        {M({ q: g.rfend, mat: m.plast })}
        {M({ q: g.grab, mat: m.plast })}
        {/* engine side: CVT case, bolts, kick starter; other side: exhaust */}
        <group position={[0, 0, 0.105]}>
          {M({ q: g.cvt, mat: m.cast })}
          {[
            [0.03, 0.405],
            [0.2, 0.413],
            [0.4, 0.4],
            [0.6, 0.382],
            [0.7, 0.29],
            [0.6, 0.205],
            [0.38, 0.235],
            [0.16, 0.26],
            [0.03, 0.29],
          ].map(([x, y], i) => (
            <mesh key={i} position={[x, y, 0.024]} rotation={[Math.PI / 2, 0, 0]} material={m.chrome}>
              <cylinderGeometry args={[0.008, 0.008, 0.012, 6]} />
            </mesh>
          ))}
          <mesh position={[0.1, 0.342, 0.03]} rotation={[Math.PI / 2, 0, 0]} material={m.rim}>
            <cylinderGeometry args={[0.055, 0.06, 0.014, 40]} />
          </mesh>
        </group>
        <Rod a={[0.3, 0.33, 0.145]} b={[0.44, 0.215, 0.155]} r={0.01}>
          <primitive object={m.cast} attach="material" />
        </Rod>
        <group position={[0, 0, -0.125]}>{M({ q: g.muff, mat: m.plast })}</group>
        <Rod a={[0.66, 0.32, 0.1]} b={[0.72, 0.64, 0.085]} r={0.013}>
          <primitive object={m.chrome} attach="material" />
        </Rod>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh
            key={i}
            position={[0.668 + i * 0.0045, 0.4 + i * 0.024, 0.0975 - i * 0.0011]}
            rotation={[Math.PI / 2 + 0.12, 0.18, 0]}
            material={m.paint}
          >
            <torusGeometry args={[0.026, 0.006, 8, 24]} />
          </mesh>
        ))}
        <mesh position={[1.045, 0.875, 0]} scale={[0.035, 0.028, 0.075]}>
          <sphereGeometry args={[1, 28, 18]} />
          <meshBasicMaterial color={[2.6, 0.12, 0.08]} toneMapped={false} />
        </mesh>
        <Rod a={[0.95, 0.79, 0]} b={[1.1, 0.56, 0]} r={0.02}>
          <primitive object={m.plast} attach="material" />
        </Rod>
        <mesh position={[1.105, 0.62, 0]} rotation={[0, 0, 0.5]} material={m.white} castShadow>
          <boxGeometry args={[0.006, 0.09, 0.2]} />
        </mesh>
        <mesh position={[-0.555, 0.775, 0]} scale={[0.035, 0.05, 0.105]} material={m.lens}>
          <sphereGeometry args={[1, 32, 20]} />
        </mesh>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[-0.578, 0.778, k * 0.05]} rotation={[0, 0, 0.3]} scale={[0.02, 0.03, 0.036]}>
            <sphereGeometry args={[1, 24, 16]} />
            <meshBasicMaterial color={[2.1, 1.8, 1.35]} toneMapped={false} />
          </mesh>
        ))}
        {[-1, 1].map((k) => (
          <mesh
            key={k}
            position={[-0.49, 0.67, k * 0.115]}
            rotation={[0.25 * k, 0, 0.35]}
            scale={[0.016, 0.055, 0.018]}
          >
            <sphereGeometry args={[1, 20, 14]} />
            <meshBasicMaterial color={[1.9, 0.85, 0.1]} toneMapped={false} />
          </mesh>
        ))}
        <Steer d={s.steer}>
          <group position={[FRONT_X, SCOOTER_WHEEL_RADIUS, 0]}>
            <Wheel a={s.front / SCOOTER_WHEEL_RADIUS} m={m} disc />
          </group>
          {[-1, 1].map((k) => (
            <React.Fragment key={k}>
              <Rod
                a={[FRONT_X, SCOOTER_WHEEL_RADIUS, k * 0.075]}
                b={[FRONT_X + 0.075, SCOOTER_WHEEL_RADIUS + 0.23, k * 0.075]}
                r={0.021}
              >
                <primitive object={m.cast} attach="material" />
              </Rod>
              <Rod a={[FRONT_X + 0.07, SCOOTER_WHEEL_RADIUS + 0.21, k * 0.075]} b={[-0.42, 0.88, k * 0.06]} r={0.014}>
                <primitive object={m.chrome} attach="material" />
              </Rod>
              <Rod a={[-0.38, 1.03, k * 0.08]} b={[-0.335, 1.045, k * 0.33]} r={0.012}>
                <primitive object={m.dark} attach="material" />
              </Rod>
              <Rod a={[-0.336, 1.045, k * 0.25]} b={[-0.332, 1.046, k * 0.35]} r={0.019}>
                <primitive object={m.dark} attach="material" />
              </Rod>
              <Rod a={[-0.38, 1.05, k * 0.17]} b={[-0.405, 1.045, k * 0.33]} r={0.006}>
                <primitive object={m.chrome} attach="material" />
              </Rod>
              <Rod a={[-0.385, 1.06, k * 0.17]} b={[-0.36, 1.22, k * 0.26]} r={0.006}>
                <primitive object={m.dark} attach="material" />
              </Rod>
              <mesh position={[-0.36, 1.25, k * 0.275]} scale={[0.018, 0.043, 0.068]} material={m.plast} castShadow>
                <sphereGeometry args={[1, 24, 16]} />
              </mesh>
            </React.Fragment>
          ))}
          <mesh position={[FRONT_X + 0.055, SCOOTER_WHEEL_RADIUS + 0.075, 0.062]} material={m.cast}>
            <boxGeometry args={[0.035, 0.065, 0.035]} />
          </mesh>
          {rider && [-1, 1].map((k) => <Hand key={k} m={m} k={k} at={[-0.335, 1.045, k * 0.298]} />)}
          {M({ q: g.ffend, mat: m.paint })}
          {M({ q: g.cowl, mat: m.paint })}
          <mesh position={[-0.385, 1.088, 0]} rotation={[0, 0, -0.35]} scale={[0.05, 0.012, 0.09]} material={m.lens}>
            <sphereGeometry args={[1, 28, 16]} />
          </mesh>
        </Steer>
        {rider && (
          <Rider
            m={m}
            wrist={(k) => steered([-0.275, 1.075, k * 0.298], s.steer)}
            look={s.steer * 0.7}
            sway={0.012 * Math.sin(t * 2.1)}
          />
        )}
      </group>
    </group>
  );
};
