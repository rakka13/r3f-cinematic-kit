/**
 * Small maths and camera helpers. Every animation is a pure function of t (seconds):
 * no clocks, no Math.random(), so a frame looks the same in every render worker.
 */
import React, { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";

export type V3 = [number, number, number];
/** clamp to 0..1 */
export const c01 = (x: number) => Math.min(1, Math.max(0, x));
/** smoothstep from a to b */
export const sm = (t: number, a: number, b: number) => {
  const x = c01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** linear mix */
export const mixN = (a: number, b: number, k: number) => a + (b - a) * k;
/** stable pseudo random number 0..1 for an index */
export const rnd = (i: number) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** smooth line through rows [t, a, b, ...]; keeps its speed through the points, slow at both ends */
export const track = (rows: number[][]) => {
  const v = (i: number, c: number) =>
    i === 0 || i === rows.length - 1 ? 0 : (rows[i + 1][c] - rows[i - 1][c]) / (rows[i + 1][0] - rows[i - 1][0]);
  return (t: number) => {
    const T = Math.min(rows[rows.length - 1][0], Math.max(rows[0][0], t));
    let i = 0;
    while (i < rows.length - 2 && T > rows[i + 1][0]) i++;
    const A = rows[i],
      B = rows[i + 1],
      d = B[0] - A[0],
      k = (T - A[0]) / d,
      k2 = k * k,
      k3 = k2 * k;
    return A.slice(1).map(
      (_, j) =>
        (2 * k3 - 3 * k2 + 1) * A[j + 1] +
        (k3 - 2 * k2 + k) * d * v(i, j + 1) +
        (3 * k2 - 2 * k3) * B[j + 1] +
        (k3 - k2) * d * v(i + 1, j + 1),
    );
  };
};

/** like track(), but never runs past a row (monotone): two equal rows = a real stop. For long flights between places. */
export const trackM = (rows: number[][]) => {
  const n = rows.length,
    d = (i: number, c: number) => (rows[i + 1][c] - rows[i][c]) / (rows[i + 1][0] - rows[i][0]);
  const v = (i: number, c: number) => {
    if (i === 0 || i === n - 1) return 0;
    const a = d(i - 1, c),
      b = d(i, c);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return (t: number) => {
    const T = Math.min(rows[n - 1][0], Math.max(rows[0][0], t));
    let i = 0;
    while (i < n - 2 && T > rows[i + 1][0]) i++;
    const A = rows[i],
      B = rows[i + 1],
      h = B[0] - A[0],
      k = (T - A[0]) / h,
      k2 = k * k,
      k3 = k2 * k;
    return A.slice(1).map(
      (_, j) =>
        (2 * k3 - 3 * k2 + 1) * A[j + 1] +
        (k3 - 2 * k2 + k) * h * v(i, j + 1) +
        (3 * k2 - 2 * k3) * B[j + 1] +
        (k3 - k2) * h * v(i + 1, j + 1),
    );
  };
};

/** p = position, l = look-at point, fov = vertical field of view in degrees */
export type Cam = { p: V3; l: V3; fov: number };
/** puts the default camera exactly where `cam` says */
export const Rig: React.FC<{ cam: Cam }> = ({ cam }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    camera.position.set(...cam.p);
    camera.fov = cam.fov;
    camera.lookAt(...cam.l);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }, [cam, camera]);
  return null;
};
/** world point -> pixels, same camera as the canvas */
export const project = (cam: Cam, p: V3, w: number, h: number) => {
  const c = new THREE.PerspectiveCamera(cam.fov, w / h, 0.05, 1e4);
  c.position.set(...cam.p);
  c.lookAt(...cam.l);
  c.updateMatrixWorld();
  const v = new THREE.Vector3(...p).project(c);
  return { x: (v.x * 0.5 + 0.5) * w, y: (0.5 - v.y * 0.5) * h };
};

/** one NaN/Inf pixel is spread over the whole picture by the bloom (black frames): test the raw bits, compilers may drop isnan() */
export const CLEAN = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader:
    "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `
uniform sampler2D tDiffuse;
varying vec2 vUv;
bool bad(float x){
  return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u;
}
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  if (bad(c.r) || bad(c.g) || bad(c.b)) c = vec4(0.05, 0.07, 0.1, 1.0);
  gl_FragColor = vec4(clamp(c.rgb, 0.0, 30.0), 1.0);
}
`,
};

/** one instance: position, scale, rotation */
export type It = { p: V3; s?: V3 | number; r?: V3 };
/** instanced mesh from a plain list */
export const Inst: React.FC<{ items: It[]; max: number; children: React.ReactNode; shadow?: boolean }> = ({
  items,
  max,
  children,
  shadow,
}) => {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.rotation.set(...(it.r ?? [0, 0, 0]));
      if (typeof it.s === "number") o.scale.setScalar(it.s);
      else o.scale.set(...(it.s ?? [1, 1, 1]));
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
    });
    ref.current.count = items.length;
    ref.current.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, max]} frustumCulled={false} castShadow={shadow}>
      {children}
    </instancedMesh>
  );
};

/** round bar from a to b; put the material inside */
export const Rod: React.FC<{ a: V3; b: V3; r: number; children: React.ReactNode }> = ({ a, b, r, children }) => {
  const A = new THREE.Vector3(...a),
    B = new THREE.Vector3(...b),
    d = B.clone().sub(A),
    L = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return (
    <mesh position={A.add(B).multiplyScalar(0.5)} quaternion={q} castShadow>
      <capsuleGeometry args={[r, L, 8, 20]} />
      {children}
    </mesh>
  );
};
