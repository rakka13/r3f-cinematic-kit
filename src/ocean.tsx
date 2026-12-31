/** Bright morning sky and sea in real metres, seen from above and from below the surface. */
import React, { useMemo } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Inst, type It, type V3, c01, rnd, sm } from "./core";
import { grid, limb, loft } from "./geometry";
import { MIRROR_GLSL, type Mirror } from "./reflection";

const WAVES = [
  [0.3, 38, 0.5, 0.2],
  [1.1, 21, 0.3, 1.7],
  [-0.6, 13, 0.18, 4.1],
  [2.0, 7.5, 0.1, 2.2],
  [-1.4, 4.6, 0.055, 5.3],
].map(([a, L, A, p]) => {
  const k = (Math.PI * 2) / L;
  return { x: Math.cos(a) * k, z: Math.sin(a) * k, w: Math.sqrt(9.8 * k), A, p };
});
/** height of the water at (x, z): the same waves as in the shader. amp = the `swell` of Ocean */
export const waveH = (x: number, z: number, t: number, amp = 1) =>
  amp * WAVES.reduce((s, w) => s + w.A * Math.sin(w.x * x + w.z * z - w.w * t + w.p), 0);
/** direction towards the sun, used by sky, sea and reflections */
export const SUN = new THREE.Vector3(0.34, 0.36, -0.86).normalize();
const n = (v: number) => v.toFixed(5),
  WAVE_GLSL = WAVES.map(
    (w) =>
      `{ float q = ${n(w.x)}*p.x + ${n(w.z)}*p.y - ${n(w.w)}*t + ${n(w.p)}; h.x += ${n(w.A)}*sin(q); float c = ${n(w.A)}*cos(q); h.y += c*${n(w.x)}; h.z += c*${n(w.z)}; }`,
  ).join("\n");
export const SKY_GLSL = `
const vec3 SUN = vec3(${n(SUN.x)}, ${n(SUN.y)}, ${n(SUN.z)});
float hs(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float ns(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(hs(i), hs(i+vec2(1,0)), f.x), mix(hs(i+vec2(0,1)), hs(i+vec2(1,1)), f.x), f.y);
}
float fb(vec2 p){
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++){
    s += a*ns(p);
    p = p*2.03 + 17.1;
    a *= 0.5;
  }
  return s;
}
vec3 sky(vec3 d, float cl){
  float h = max(d.y, 0.0), s = max(dot(d, SUN), 0.0);
  vec3 k = mix(vec3(0.74, 0.66, 0.55), vec3(0.20, 0.46, 0.80), smoothstep(0.0, 0.24, h));
  k = mix(k, vec3(0.045, 0.19, 0.56), smoothstep(0.16, 0.85, h));
  if (cl > 0.0) {
    vec2 u = d.xz / (h + 0.10);
    float c = smoothstep(0.50, 0.74, fb(u*0.9 + 3.0)), li = smoothstep(0.42, 0.8, fb(u*0.9 + 3.0 + SUN.xz*0.10));
    k = mix(k, mix(vec3(1.05, 0.98, 0.92), vec3(0.62, 0.68, 0.78), li*0.75), c*cl*smoothstep(0.02, 0.14, h));
  }
  return k + vec3(1.0, 0.74, 0.42)*(pow(s, 9.0)*0.13 + pow(s, 140.0)*0.6) + vec3(1.0, 0.92, 0.75)*smoothstep(0.9993, 0.9997, s)*10.0;
}
`;
const UNDERWATER_GLSL = `
vec3 water(vec3 d, float t){
  float up = d.y;
  vec3 k = mix(vec3(0.010, 0.17, 0.30), vec3(0.05, 0.50, 0.60), smoothstep(-0.8, 0.35, up));
  k = mix(k, vec3(0.34, 0.86, 0.86), smoothstep(0.25, 1.0, up)*0.8);
  vec3 S = normalize(vec3(SUN.x*0.72, 0.86, SUN.z*0.72)), U = normalize(cross(S, vec3(0.0, 0.0, 1.0))), V = cross(S, U);
  float a = atan(dot(d, U), dot(d, V)), c = max(dot(d, S), 0.0);
  float r = ns(vec2(a*9.0 + 40.0, t*0.35)) * ns(vec2(a*19.0 + 90.0, 7.0 - t*0.5));
  return k + vec3(0.55, 0.95, 0.85)*r*pow(c, 1.6)*0.95 + vec3(0.8, 1.0, 0.9)*pow(c, 14.0)*0.6;
}
`;

const NO_MIRROR = { noMirror: true };
/** bright sky dome around the camera (or the inside of the sea when under water) */
export const SkyDome: React.FC<{ cam: V3; t: number; under?: boolean; r?: number; cloud?: number }> = ({
  cam,
  t,
  under = false,
  r = 7000,
  cloud = 1,
}) => {
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { t: { value: 0 }, un: { value: 0 }, cl: { value: 1 } },
        vertexShader:
          "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `
uniform float t, un, cl;
varying vec3 d;
${SKY_GLSL}\n${UNDERWATER_GLSL}\nvoid main(){
  vec3 q = normalize(d);
  gl_FragColor = vec4(un > 0.5 ? water(q, t) : sky(q, cl), 1.0);
}
`,
      }),
    [],
  );
  m.uniforms.t.value = t;
  m.uniforms.un.value = under ? 1 : 0;
  m.uniforms.cl.value = cloud;
  return (
    <mesh position={cam} material={m} userData={NO_MIRROR} frustumCulled={false} renderOrder={-10} scale={r}>
      <sphereGeometry args={[1, 48, 32]} />
    </mesh>
  );
};
/** reflections that match the dome */
export const SkyEnvironment: React.FC<{ k?: number }> = ({ k = 0.8 }) => {
  const { gl, scene } = useThree();
  useMemo(() => {
    const w = new THREE.Scene();
    w.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(40, 48, 32),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader:
            "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader: `
varying vec3 d;
${SKY_GLSL}\nvoid main(){
  vec3 q = normalize(d);
  vec3 c = min(sky(q, 1.0), vec3(6.0));
  if (q.y < 0.0) c = mix(vec3(0.42, 0.42, 0.40), vec3(0.16, 0.18, 0.18), smoothstep(0.0, -0.4, q.y));
  gl_FragColor = vec4(c, 1.0);
}
`,
        }),
      ),
    );
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(w, 0.01).texture;
    scene.environmentIntensity = k;
    pm.dispose();
  }, [gl, scene, k]);
  return null;
};
/** where a layer is already on: same jagged line as in DaylightPost */
export const SWEEP_GLSL = `
uniform float mg;
uniform vec2 mR;
float gh(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float gn(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y);
}
float mk(vec3 P, float D){
  vec2 u = gl_FragCoord.xy / mR;
  float n = gn(u * vec2(9.0, 16.0)) + 0.5 * gn(u * vec2(34.0, 60.0)) + 0.35 * gn(P.xz * 3.0 + P.y * 4.0) - 0.9;
  return smoothstep(-0.02, 0.02, mg - log2(D) - 0.38 * n);
}
`;
const NO_EXIT = { x: 0, z: 0, t: 1e6 };
/**
 * The sea, 5 km around the camera, in real metres.
 * swell = wave height (0.12 calm bay, 1 open sea), ripple = strength of the small ripples (0.3 .. 1),
 * mirror = reflection of objects, sweep = sweepLine() value that switches the reflection on,
 * exit = where and when the camera broke the surface (a foam ring spreads from there).
 */
export const Ocean: React.FC<{
  cam: V3;
  t: number;
  exit?: { x: number; z: number; t: number };
  swell?: number;
  ripple?: number;
  mirror?: Mirror;
  sweep?: number;
}> = ({ cam, t, exit = NO_EXIT, swell = 1, ripple = 1, mirror, sweep = 99 }) => {
  const g = useMemo(() => {
    const R = 250,
      S = 420,
      q = grid(
        R,
        S,
        (u, v) => {
          const i = u * R,
            r = 0.1 * i + 0.9 * (Math.exp(i * 0.0356) - 1),
            a = v * Math.PI * 2;
          return [Math.cos(a) * r, 0, Math.sin(a) * r];
        },
        true,
      );
    q.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    return q;
  }, []);
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: {
          t: { value: 0 },
          C: { value: new THREE.Vector3() },
          ex: { value: new THREE.Vector3() },
          un: { value: 0 },
          amp: { value: 1 },
          rk: { value: 1 },
          ...(mirror
            ? {
                mT: { value: mirror.rt.texture },
                mD: { value: mirror.rt.depthTexture },
                mP: { value: mirror.mP },
                mI: { value: mirror.mI },
                mC: { value: mirror.mC },
                mR: { value: mirror.res },
                mg: { value: 99 },
              }
            : {}),
        },
        vertexShader: `
uniform float t, amp;
uniform vec3 C;
varying vec3 P;
vec3 wv(vec2 p){
  vec3 h = vec3(0.0);
  ${WAVE_GLSL} return h * amp;
}
void main(){
  vec3 q = position;
  q.x += C.x;
  q.z += C.z;
  float r = length(position.xz);
  q.y = wv(q.xz).x * (1.0 - smoothstep(500.0, 2500.0, r));
  P = q;
  gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
}
`,
        fragmentShader: `
uniform float t, un, amp, rk;
uniform vec3 C, ex;
varying vec3 P;
${SKY_GLSL}\n${UNDERWATER_GLSL}\n${mirror ? MIRROR_GLSL + "\n" + SWEEP_GLSL : ""}\nvec3 wv(vec2 p){
  vec3 h = vec3(0.0);
  ${WAVE_GLSL} return h * amp;
}
void main(){
  vec3 V = P - C;
  float D = length(V);
  vec3 rd = V / D, h = wv(P.xz);
  float near = exp(-D/90.0);
  vec2 q = P.xz, e = vec2(0.06, 0.0);
#define RP(p) (fb((p)*0.9 + vec2(t*0.5, t*0.23)) + 0.5*fb((p)*2.6 - vec2(t*0.7, -t*0.4)))
  float r0 = RP(q);
  vec2 dn = vec2(RP(q + e.xy) - r0, RP(q + e.yx) - r0) / 0.06 * mix(0.05, 0.16, near) * rk;
  vec3 N = normalize(vec3(-h.y - dn.x, 1.0, -h.z - dn.y));
  vec3 c;
  if (un > 0.5) {
    vec3 T = refract(rd, -N, 1.33), w = water(rd, t);
    vec3 up = dot(T, T) < 0.01 ? water(reflect(rd, -N), t)*0.9 : sky(normalize(vec3(T.x, abs(T.y), T.z)), 1.0)*vec3(0.80, 1.0, 1.0);
    c = mix(w, min(up, vec3(3.5)), exp(-D*0.055));
  }
  else {
    vec3 R = reflect(rd, N);
    R.y = abs(R.y) + 0.01;
    float F = 0.02 + 0.98*pow(1.0 - max(dot(-rd, N), 0.0), 5.0);
    vec3 deep = mix(vec3(0.004, 0.10, 0.18), vec3(0.02, 0.36, 0.42), clamp(h.x*0.45 + 0.42, 0.0, 1.0));
    vec3 sk = min(sky(normalize(R), 1.0), vec3(5.0));
    ${
      mirror
        ? `
float K = mk(P, D);
if (K > 0.0) {
  float far = smoothstep(40.0, 420.0, D), sg = (0.010 + 0.022 * smoothstep(8.0, 160.0, D)) * (0.35 + 0.65 * rk);
  vec2 v2 = normalize(rd.xz);
  vec4 o = vec4(0.0); // far away many small waves share one pixel: smear along the view instead of flicker
  for (int i = -2; i <= 2; i++) {
    vec3 Ni = normalize(vec3(vec2(-h.y, -h.z) * (1.0 - 0.6 * far) - dn * (1.0 - far) * (1.0 - 0.75 * smoothstep(8.0, 70.0, D)) + v2 * sg * float(i), 1.0).xzy), Q = reflect(rd, Ni);
    Q.y = abs(Q.y) + 0.004;
    o += traceMirror(P, normalize(Q), 1.4 + 1.6 * rk) * (i == 0 ? 0.30 : abs(i) == 1 ? 0.22 : 0.13);
  }
  sk = mix(sk, sk * (1.0 - o.a) + min(o.rgb, vec3(5.0)), K);
}
`
        : ""
    }
    c = mix(deep, sk, clamp(F, 0.0, 0.82));
    float cap = smoothstep(0.62, 0.95, h.x + 0.5*fb(q*0.5 + t*0.1))*smoothstep(0.45, 0.62, fb(q*3.2 + vec2(t*0.4, 0.0)))*near;
    float a = t - ex.z, rr = length(q - ex.xy), fo = a > 0.0 ? smoothstep(1.2 + a*2.2, 0.4 + a*1.2, rr + 1.4*fb(q*1.6))*exp(-a*0.42)*smoothstep(0.30, 0.62, fb(q*4.5 - t*0.2)) : 0.0;
    c = mix(c, vec3(0.92, 0.97, 1.0), clamp(cap*0.6 + fo*1.1, 0.0, 0.92));
    c = mix(c, sky(normalize(vec3(rd.x, 0.015, rd.z)), 0.0), 1.0 - exp(-D/3200.0));
  }
  gl_FragColor = vec4(c, 1.0);
}
`,
      }),
    [mirror],
  );
  m.uniforms.amp.value = swell;
  m.uniforms.rk.value = ripple;
  if (mirror) m.uniforms.mg.value = sweep;
  m.uniforms.t.value = t;
  m.uniforms.C.value.set(...cam);
  m.uniforms.ex.value.set(exit.x, exit.z, exit.t);
  m.uniforms.un.value = cam[1] < waveH(cam[0], cam[2], t, swell) ? 1 : 0;
  return <mesh geometry={g} material={m} userData={NO_MIRROR} frustumCulled={false} />;
};
/** bubbles + a school of small fish, only under water */
export const UnderwaterLife: React.FC<{ cam: V3; t: number }> = ({ cam, t }) => {
  const bub: It[] = Array.from({ length: 240 }, (_, i) => {
    const a = rnd(i) * 6.283,
      r = 0.5 + 5 * rnd(i + 50),
      y = -11 + ((rnd(i + 100) * 13 + t * (1.2 + 1.5 * rnd(i + 150))) % 13);
    return {
      p: [Math.cos(a) * r + 0.05 * Math.sin(t * 7 + i), Math.min(y, -0.4), -2.5 + Math.sin(a) * r * 1.2],
      s: 0.012 + 0.05 * rnd(i + 200) ** 3,
    };
  });
  const fish: It[] = Array.from({ length: 90 }, (_, i) => {
    const u = rnd(i + 0.2),
      v = rnd(i + 0.6),
      w = rnd(i + 0.8),
      x = -5.5 + 5.5 * u + t * 1.9;
    return {
      p: [x, -4.6 + 2.6 * v + 0.12 * Math.sin(t * 3 + i), -7.5 - 4 * w + 0.4 * Math.sin(x)],
      s: [0.16, 0.05, 0.022],
      r: [0, 0.14 * Math.sin(t * 16 + i * 2), 0.12],
    };
  });
  return (
    <>
      <Inst items={bub} max={240}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshPhysicalMaterial
          color="#eaffff"
          roughness={0.02}
          transparent
          opacity={0.55}
          envMapIntensity={1.6}
          depthWrite={false}
        />
      </Inst>
      <Inst items={fish} max={90}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshStandardMaterial color="#b9d6de" metalness={0.75} roughness={0.25} />
      </Inst>
    </>
  );
};
/** drops thrown up by the drone when it breaks the surface */
export const Splash: React.FC<{ a: number; at: V3; tex: THREE.Texture }> = ({ a, at, tex }) => {
  if (a < 0 || a > 2.4) return null;
  const it: It[] = Array.from({ length: 620 }, (_, i) => {
    const an = rnd(i) * 6.283,
      o = 0.8 + 4.2 * rnd(i + 700),
      up = 5 + 8.5 * rnd(i + 1400),
      r0 = 0.5 + 3.4 * rnd(i + 2800),
      y = up * a - 4.9 * a * a + 1.5 * rnd(i + 3500) - 0.9,
      s = (0.008 + 0.035 * rnd(i + 2100) ** 3) * (y > -0.3 ? 1 : 0);
    return {
      p: [at[0] + Math.cos(an) * (r0 + o * a), at[1] + y, at[2] - 1.6 + Math.sin(an) * (r0 + o * a)],
      s: [s, s * 1.5, s],
    };
  });
  return (
    <>
      <Inst items={it} max={620}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshPhysicalMaterial
          color="#f4fdff"
          roughness={0.04}
          envMapIntensity={2}
          emissive="#9fd8e6"
          emissiveIntensity={0.25}
        />
      </Inst>
      {Array.from({ length: 16 }, (_, i) => {
        const an = rnd(i + 0.3) * 6.283,
          r = 1.2 + 2.6 * a,
          s = 1.2 + 3.2 * a;
        return (
          <sprite
            key={i}
            position={[
              at[0] + Math.cos(an) * r,
              at[1] + 0.3 + 2.6 * a * rnd(i + 9) - 1.2 * a * a,
              at[2] - 2.2 + Math.sin(an) * r,
            ]}
            scale={[s, s, 1]}
          >
            <spriteMaterial
              map={tex}
              color="#f4fbff"
              transparent
              opacity={0.5 * (1 - sm(a, 0.15, 1.3)) * c01(a / 0.05)}
              depthWrite={false}
            />
          </sprite>
        );
      })}
    </>
  );
};

/** small outrigger sail boats (Balinese jukung), 6 m long, riding the waves. at = [x, z, heading, sail colour] */
export const SailBoats: React.FC<{ t: number; at: [number, number, number, string][]; swell?: number }> = ({
  t,
  at,
  swell = 1,
}) => {
  const g = useMemo(
    () => ({
      hull: loft(
        [
          { x: -3.3, y: 0.95, h: 0.08, w: 0.05 },
          { x: -2.6, y: 0.42, h: 0.26, w: 0.22 },
          { x: -1, y: 0.22, h: 0.34, w: 0.36 },
          { x: 1, y: 0.22, h: 0.34, w: 0.36 },
          { x: 2.6, y: 0.42, h: 0.26, w: 0.22 },
          { x: 3.2, y: 0.85, h: 0.08, w: 0.05 },
        ],
        8,
        24,
      ),
      arm: [-1.2, 1.2].map((x) =>
        limb(
          [
            [x, 0.15, -2.1],
            [x, 0.75, -1.3],
            [x, 0.8, 0],
            [x, 0.75, 1.3],
            [x, 0.15, 2.1],
          ],
          [0.05, 0.05, 0.06, 0.05, 0.05],
          24,
          8,
        ),
      ),
      float: [-1, 1].map((k) =>
        limb(
          [
            [-2.6, 0.2, k * 2.1],
            [0, 0.06, k * 2.1],
            [2.6, 0.2, k * 2.1],
          ],
          [0.05, 0.09, 0.05],
          20,
          10,
        ),
      ),
      sail: grid(16, 16, (u, v) => [
        -2.4 + 5.2 * u,
        0.9 + (0.2 + 5.2 * u) * v + 0.4 * u,
        0.55 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI),
      ]),
      boom: limb(
        [
          [-2.4, 0.9, 0],
          [0.4, 1.2, 0.02],
          [2.8, 1.35, 0],
        ],
        [0.04, 0.05, 0.04],
        12,
        8,
      ),
      mast: limb(
        [
          [-2.4, 0.9, 0],
          [0.3, 3.8, 0.02],
          [2.8, 6.75, 0],
        ],
        [0.04, 0.06, 0.03],
        16,
        8,
      ),
    }),
    [],
  );
  return (
    <>
      {at.map(([x, z, r, c], i) => {
        const w = (p: number, q: number) => waveH(p, q, t, swell),
          h = w(x, z),
          a = (w(x + 2, z) - w(x - 2, z)) / 4,
          b = (w(x, z + 2) - w(x, z - 2)) / 4;
        return (
          <group key={i} position={[x, h - 0.05, z]} rotation={[b, r, -a]}>
            <mesh geometry={g.hull}>
              <meshStandardMaterial color="#f2efe6" roughness={0.5} side={THREE.DoubleSide} />
            </mesh>
            {[...g.arm, ...g.float, g.boom, g.mast].map((q, j) => (
              <mesh key={j} geometry={q}>
                <meshStandardMaterial color="#c79a54" roughness={0.7} />
              </mesh>
            ))}
            <mesh geometry={g.sail}>
              <meshStandardMaterial
                color={c}
                roughness={0.9}
                side={THREE.DoubleSide}
                emissive={c}
                emissiveIntensity={0.18}
              />
            </mesh>
          </group>
        );
      })}
    </>
  );
};
/** low clouds that rush past on the way */
export const PassingClouds: React.FC<{ cam: V3; tex: THREE.Texture; z0: number; z1: number }> = ({
  cam,
  tex,
  z0,
  z1,
}) => (
  <>
    {Array.from({ length: 46 }, (_, i) => {
      const z = z0 + (z1 - z0) * (i / 46),
        s = 36 + 60 * rnd(i + 5),
        x = (rnd(i) < 0.5 ? -1 : 1) * (26 + 110 * rnd(i + 80)),
        y = 88 + 62 * rnd(i + 160),
        d = Math.hypot(x - cam[0], y - cam[1], z - cam[2]);
      return z > cam[2] ? null : (
        <sprite key={i} position={[x, y, z]} scale={[s, s * 0.5, 1]}>
          <spriteMaterial
            map={tex}
            color="#fbf7f2"
            transparent
            opacity={0.75 * c01((d - 8) / 30) * (1 - sm(d, 420, 620))}
            depthWrite={false}
          />
        </sprite>
      );
    })}
  </>
);
