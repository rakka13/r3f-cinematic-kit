/**
 * Richer picture for daylight scenes, all from the depth of the same render:
 * ambient occlusion, sun shafts and a filmic colour grade, plus an optional glowing
 * "sweep line" that runs from near to far and switches a layer on behind it.
 */
import React, { useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { TexturePass } from "three/examples/jsm/postprocessing/TexturePass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { CLEAN, type V3 } from "./core";

const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const POS = `
uniform sampler2D tD;
uniform mat4 iP;
varying vec2 vUv;
float vz(vec2 u){
  return -1.0 / (iP[2][3] * (texture2D(tD, u).x * 2.0 - 1.0) + iP[3][3]);
}
vec3 vp(vec2 u){
  float z = vz(u);
  return vec3((u * 2.0 - 1.0) * vec2(iP[0][0], iP[1][1]) * -z, z);
}
float h1(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;
/** how much of the space around a point is blocked. rad = world units */
const AO = `
${POS} uniform mat4 Pm;
uniform vec2 px;
uniform float rad;
void main(){
  float z0 = texture2D(tD, vUv).x;
  if (z0 > 0.99999) {
    gl_FragColor = vec4(1.0);
    return;
  }
  vec3 p = vp(vUv), a = vp(vUv + vec2(px.x, 0.0)) - p, b = p - vp(vUv - vec2(px.x, 0.0)), c = vp(vUv + vec2(0.0, px.y)) - p, d = p - vp(vUv - vec2(0.0, px.y));
  vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float R = clamp(rad * Pm[1][1] * 0.5 / -p.z, px.y * 3.0, 0.12), f = h1(gl_FragCoord.xy) * 6.283, s = 0.0;
  for (int i = 0; i < 20; i++) {
    float r = (float(i) + 0.5) / 20.0, q = f + float(i) * 2.39996;
    vec2 u = vUv + vec2(cos(q) * px.x / px.y, sin(q)) * R * r;
    vec3 v = vp(clamp(u, 0.001, 0.999)) - p;
    float L = length(v);
    s += max(dot(v / max(L, 1e-5), N) - 0.12, 0.0) * smoothstep(1.0, 0.0, L / (rad * 1.6));
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - s / 20.0 * 3.8, 0.0, 1.0)), 1.0);
}
`;
/** light of the open sky smeared away from the sun */
const RAYS = `
uniform sampler2D tC, tD;
uniform vec2 sun;
uniform float asp;
varying vec2 vUv;
float h1(vec2 p){
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main(){
  vec2 d = (sun - vUv) * 0.92 / 64.0, u = vUv + d * h1(gl_FragCoord.xy);
  float s = 0.0, w = 1.0;
  for (int i = 0; i < 64; i++) {
    if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0 && texture2D(tD, u).x > 0.99999) {
      float r = length((u - sun) * vec2(asp, 1.0));
      s += w * smoothstep(0.42, 0.0, r) * min(dot(texture2D(tC, u).rgb, vec3(0.333)), 1.4);
    }
    u += d;
    w *= 0.975;
  }
  gl_FragColor = vec4(vec3(s / 26.0), 1.0);
}
`;
const MIX = `
${POS} uniform sampler2D tA, tB, tO, tR;
uniform mat4 iV;
uniform vec2 px;
uniform vec4 on;
uniform vec2 edge;
uniform float shaft, amt, extraLine;
uniform vec3 sweep;
float ns(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.0-2.0*f);
  return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y);
}
void main(){
  float z = texture2D(tD, vUv).x;
  vec3 v = vp(vUv), w = (iV * vec4(v, 1.0)).xyz;
  float sky = step(0.99999, z), D = length(v);
  float n = ns(vUv * vec2(9.0, 16.0)) + 0.5 * ns(vUv * vec2(34.0, 60.0)) + 0.35 * (1.0 - sky) * ns(w.xz * 3.0 + w.y * 4.0) - 0.9 + 0.17 * sky;
  float g = mix(log2(D), edge.y + 3.2 * vUv.y, sky) + 0.38 * n; // near -> far, the sky comes last, from the horizon up
  vec4 k = smoothstep(vec4(-0.02), vec4(0.02), on - g);
  vec3 b = texture2D(tB, vUv).rgb, c = mix(texture2D(tA, vUv).rgb, b, k.x);
  float o = 0.0, s = 0.0, z0 = -v.z;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 u = vUv + vec2(float(i), float(j)) * px * 2.6;
    float q = exp(-abs(-vz(u) - z0) / (0.02 * z0));
    o += texture2D(tO, u).x * q;
    s += q;
  }
  o /= max(s, 1e-4);
  float L = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(1.0), mix(vec3(0.16, 0.19, 0.27), vec3(1.0), mix(o, 1.0, smoothstep(0.5, 1.6, L) * 0.6)), k.y * amt * (1.0 - sky));
  c += texture2D(tR, vUv).x * vec3(1.0, 0.70, 0.36) * shaft * k.z * (1.0 - 0.8 * sky);
  vec3 t = c;
  float l = max(dot(t, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  t *= 0.80 * pow(l / 0.30, 0.30);
  t = mix(vec3(dot(t, vec3(0.2126, 0.7152, 0.0722))), t, 1.22);
  t *= mix(vec3(0.80, 0.98, 1.16), vec3(1.10, 0.99, 0.84), smoothstep(0.03, 0.65, l));
  vec2 q = vUv - 0.5;
  t *= 1.0 - 0.42 * dot(q, q);
  c = mix(c, t, k.w);
  vec4 e = abs(on - g), glow = exp(-e * e * 9000.0) * 5.0 + exp(-e * 26.0) * 0.55;
  vec4 run = step(vec4(-7.5), on) * step(on, vec4(edge.y + 4.2));
  c += sweep * dot(glow, run);
  float e2 = extraLine - g;
  c += sweep * (exp(-e2 * e2 * 9000.0) * 5.0 + exp(-abs(e2) * 26.0) * 0.55) * step(-7.5, extraLine) * step(extraLine, edge.y + 4.2) * (1.0 - sky);
  gl_FragColor = vec4(max(c, 0.0), 1.0);
}
`;

const LINE_BEFORE = -99,
  LINE_PAST = 99;
/** layer values that do not move: fully off / fully on */
export const OFF = LINE_BEFORE,
  ON = LINE_PAST;
/** Position of the sweep line at time t: it starts at the camera at `at` seconds, runs to the horizon, then up the sky. */
export const sweepLine = (t: number, at: number, len = 1.1, nearLog = -0.6, farLog = 10.4) =>
  t < at ? LINE_BEFORE : t > at + len ? LINE_PAST : nearLog + (farLog - nearLog) * Math.pow((t - at) / len, 1.1);

export type DaylightPostProps = {
  /** [materials, ambient occlusion, sun shafts, colour grade]: ON, OFF or a sweepLine() value. Default: everything ON */
  layers?: [number, number, number, number];
  /** direction towards the sun */
  sun: V3;
  /** ambient occlusion radius in world units: about 0.6 for small sets, 1.5 to 3 for scenes in metres */
  aoRadius: number;
  bloom?: number;
  shaft?: number;
  ao?: number;
  /** sky colour of the plain picture in front of the first sweep line */
  plainSky?: string;
  /** one more glowing line without a layer of its own, for sweeps inside Ocean or DayCity */
  extraLine?: number;
  /** log2(distance) where the sky starts: 6.4 for small sets, 10.6 for scenes in metres */
  skyEdge?: number;
};

/** Replaces the normal render pass. Needs a multisampled depth texture, so WebGL2. */
export const DaylightPost: React.FC<DaylightPostProps> = ({
  layers: on = [ON, ON, ON, ON],
  sun,
  aoRadius: rad,
  bloom = 0.26,
  shaft = 0.6,
  ao = 1,
  plainSky = "#4a8fd0",
  extraLine = LINE_BEFORE,
  skyEdge = 6.4,
}) => {
  const { gl, scene, camera, size } = useThree(),
    W = size.width,
    H = size.height;
  const q = useMemo(() => {
    const rt = (w: number, h: number, depth: boolean) => {
      const r = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: depth ? 4 : 0 });
      if (depth) {
        r.depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
      }
      return r;
    };
    const A = rt(W, H, true),
      B = rt(W, H, true),
      O = rt(W / 2, H / 2, false),
      R = rt(W / 2, H / 2, false),
      S = rt(W, H, false),
      px = new THREE.Vector2(1 / W, 1 / H),
      I = () => new THREE.Matrix4();
    const mk = (fragmentShader: string, u: Record<string, unknown>) =>
      new THREE.ShaderMaterial({
        vertexShader: VS,
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])),
      });
    const mo = mk(AO, { tD: B.depthTexture, iP: I(), Pm: I(), px: new THREE.Vector2(2 / W, 2 / H), rad }),
      mr = mk(RAYS, { tC: B.texture, tD: B.depthTexture, sun: new THREE.Vector2(), asp: W / H });
    const mm = mk(MIX, {
      tA: A.texture,
      tB: B.texture,
      tO: O.texture,
      tR: R.texture,
      tD: B.depthTexture,
      iP: I(),
      iV: I(),
      px,
      on: new THREE.Vector4(),
      edge: new THREE.Vector2(0, 6.4),
      shaft,
      amt: ao,
      extraLine: LINE_BEFORE,
      sweep: new THREE.Color(1.0, 0.86, 0.62),
    });
    const comp = new EffectComposer(gl, rt(W, H, false));
    comp.addPass(new TexturePass(S.texture));
    comp.addPass(new ShaderPass(CLEAN));
    comp.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), bloom, 0.7, 0.9));
    comp.addPass(new OutputPass());
    return {
      A,
      B,
      O,
      R,
      S,
      mo,
      mr,
      mm,
      comp,
      fs: new FullScreenQuad(),
      plain: new Map<string, THREE.MeshLambertMaterial>(),
    };
  }, [gl, W, H, rad, bloom, shaft, ao]);
  /** the same scene without textures, shadows, fog or sky */
  const renderPlain = () => {
    const back: (() => void)[] = [],
      fog = scene.fog,
      bg = scene.background;
    scene.fog = null;
    scene.background = new THREE.Color(plainSky);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const old = m.material as THREE.MeshStandardMaterial,
        rs = m.receiveShadow,
        vis = m.visible;
      if ((old as unknown as THREE.ShaderMaterial).isShaderMaterial) {
        m.visible = false;
        back.push(() => {
          m.visible = vis;
        });
        return;
      }
      let p = q.plain.get(old.uuid);
      if (!p) {
        p = new THREE.MeshLambertMaterial({
          color: old.color ?? "#ccc",
          vertexColors: old.vertexColors,
          side: old.side,
          fog: false,
        });
        q.plain.set(old.uuid, p);
      }
      m.material = p;
      m.receiveShadow = false;
      back.push(() => {
        m.material = old;
        m.receiveShadow = rs;
      });
    });
    gl.setRenderTarget(q.A);
    gl.clear();
    gl.render(scene, camera);
    back.forEach((f) => f());
    scene.fog = fog;
    scene.background = bg;
  };
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera,
      pass = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => {
        q.fs.material = m;
        gl.setRenderTarget(to);
        q.fs.render(gl);
      };
    gl.setRenderTarget(q.B);
    gl.clear();
    gl.render(scene, cam);
    if (on[0] < LINE_PAST) {
      const au = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      renderPlain();
      gl.shadowMap.autoUpdate = au;
    }
    q.mo.uniforms.iP.value.copy(cam.projectionMatrixInverse);
    q.mo.uniforms.Pm.value.copy(cam.projectionMatrix);
    if (on[1] > LINE_BEFORE) pass(q.mo, q.O);
    const s = new THREE.Vector3(...sun).multiplyScalar(100).add(cam.position),
      f = new THREE.Vector3(...sun).dot(cam.getWorldDirection(new THREE.Vector3()));
    s.project(cam);
    q.mr.uniforms.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5);
    if (on[2] > LINE_BEFORE) pass(q.mr, q.R);
    const u = q.mm.uniforms;
    u.iP.value.copy(cam.projectionMatrixInverse);
    u.iV.value.copy(cam.matrixWorld);
    u.on.value.set(...on);
    u.extraLine.value = extraLine;
    u.edge.value.y = skyEdge;
    u.shaft.value = shaft * Math.max(0, Math.min(1, (f - 0.2) / 0.4));
    pass(q.mm, q.S);
    gl.setRenderTarget(null);
    q.comp.render();
  }, 1);
  return null;
};
