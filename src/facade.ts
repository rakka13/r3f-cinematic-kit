/**
 * Believable building facades drawn in the shader from metres along the wall, so no texture repeats.
 * Five styles: 0 glass wall, 1 ribbon windows, 2 punched windows, 3 flats with balconies, 4 small house.
 * Every pane is tilted a little so the sky breaks up in the glass; blinds, a few lit rooms, a fake skyline
 * in the reflection, lobby, plant floor and parapet. Lines are averaged over the pixel: no moire far away.
 *
 * The geometry needs two attributes:
 *   fa = (metres along the wall, metres up, wall length, building height)
 *   fb = (seed 0..1, style)
 */
import * as THREE from "three";
import { SWEEP_GLSL } from "./ocean";

const PALETTE = `
vec3 kc(float s){
  return s < 0.30 ? vec3(0.30, 0.43, 0.54) : s < 0.50 ? vec3(0.26, 0.45, 0.48) : s < 0.68 ? vec3(0.40, 0.44, 0.47) : s < 0.82 ? vec3(0.20, 0.31, 0.44) : s < 0.92 ? vec3(0.50, 0.42, 0.33) : vec3(0.34, 0.48, 0.42);
}
`;
const FACADE_HEAD = `
varying vec4 vFA;
varying vec2 vFB;
varying vec3 vWP, vWN;
${SWEEP_GLSL}
float gG, gT, gTx, gTy, gDs, gR;
${PALETTE}
float hh(vec3 p){
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float it(float x, float a, float b){
  return floor(x) * (b - a) + clamp(fract(x) - a, 0.0, b - a);
}
/* share of the pixel covered by the stripe a..b of every cell */
float pl(float x, float a, float b, float w){
  w = max(w, 1e-4);
  return clamp((it(x + 0.5 * w, a, b) - it(x - 0.5 * w, a, b)) / w, 0.0, 1.0);
}
`;
const FACADE_COLOR = `
{
  vec2 m = vFA.xy;
  float L = vFA.z, T = vFA.w, sd = vFB.x * 977.0, h0 = hh(vec3(sd, 1.0, 2.0)), h1 = hh(vec3(sd, 5.0, 3.0));
  int ty = int(vFB.y + 0.5);
  vec3 wall = diffuseColor.rgb;
  float fl = ty == 3 ? 3.2 : ty == 4 ? 3.1 : 3.9, nF = max(1.0, floor(T / fl + 0.5)), bay = (ty == 0 ? 1.7 : ty == 1 ? 1.9 : ty == 2 ? 3.3 : ty == 3 ? 4.4 : 3.6) * (0.85 + 0.35 * h0), nB = max(1.0, floor(L / bay + 0.5));
  vec2 q = vec2(m.x / L * nB, m.y / T * nF), w = fwidth(q), c = floor(q), f = fract(q);
  gDs = smoothstep(0.30, 0.95, max(w.x, w.y));
  vec3 id = vec3(c + 0.5, sd);
  float r1 = mix(hh(id), 0.5, gDs), r2 = mix(hh(id + 17.3), 0.5, gDs), r3 = mix(hh(id + 41.9), 0.5, gDs), g = 0.0, sp = 0.0, sh = 0.0, rail = 0.0;
  if (ty == 0) {
    float mu = pl(q.x, 0.03, 0.97, w.x), sl = pl(q.y, 0.02, 0.98, w.y);
    g = mu * sl;
    sp = pl(q.y, 0.0, 0.27, w.y);
    if (h1 > 0.6) g *= 1.0 - 0.9 * pl(q.x / 3.0, 0.0, 0.07, w.x / 3.0);
  }
  else if (ty == 1) {
    g = pl(q.y, 0.36, 0.88, w.y) * pl(q.x, 0.03, 0.97, w.x);
    sh = pl(q.y, 0.76, 0.88, w.y);
  }
  else if (ty == 2) {
    float a = 0.14 + 0.12 * h1;
    g = pl(q.x, a, 1.0 - a, w.x) * pl(q.y, 0.26, 0.82, w.y) * (1.0 - 0.8 * pl(q.x, 0.485, 0.515, w.x));
    sh = pl(q.y, 0.70, 0.82, w.y);
  }
  else if (ty == 3) {
    float b = step(0.45, hh(vec3(mod(c.x, 4.0), sd, 9.0))), rc = pl(q.x, 0.07, 0.93, w.x);
    g = mix(pl(q.x, 0.24, 0.76, w.x) * pl(q.y, 0.30, 0.80, w.y), rc * pl(q.y, 0.10, 0.88, w.y), b);
    sh = mix(pl(q.y, 0.7, 0.8, w.y), pl(q.y, 0.48, 0.88, w.y) * 1.2, b);
    rail = b * rc * pl(q.y, 0.06, 0.36, w.y);
  }
  else {
    g = pl(q.x, 0.27, 0.73, w.x) * pl(q.y, 0.34, 0.76, w.y) * step(0.3, hh(id + 3.1));
    sh = pl(q.y, 0.66, 0.76, w.y);
  }
  float ed = ty == 0 ? 0.0 : ty == 4 ? 0.3 : 0.7;
  g *= smoothstep(ed, ed + 0.05 + fwidth(m.x), m.x) * smoothstep(ed, ed + 0.05 + fwidth(m.x), L - m.x + 0.0001 * step(ed, 0.0)) * (ty != 0 && L < 2.6 ? 0.0 : 1.0);
  if (ty == 0) g = max(g, 0.0);
  float ob = 0.0;
  if (T > 13.0) {
    if (ty != 0 && m.y > T - 1.3) {
      g = 0.0;
      sh = 0.0;
      rail = 0.0;
    }
    if (m.y < 5.2 && ty != 3) {
      float s = m.x / L * max(1.0, floor(L / 5.5 + 0.5));
      g = pl(s, 0.06, 0.94, fwidth(s)) * step(0.4, m.y) * step(m.y, 4.4);
      sp = 0.0;
      sh = smoothstep(3.0, 4.4, m.y);
      r1 = 0.2;
      ob = 1.0;
    }
    if (T > 85.0 && abs(c.y - floor(nF * (0.48 + 0.14 * h0))) < 0.5) {
      g = 0.0;
      sp = 0.0;
      rail = 0.0;
      wall = mix(wall, vec3(0.20), 0.55) * (0.65 + 0.5 * pl(q.y * 9.0, 0.0, 0.5, w.y * 9.0));
    }
  }
  vec3 tint = kc(hh(vec3(sd, 8.0, 1.0)));
  if (ty > 1) tint = mix(tint, vec3(0.30, 0.36, 0.40), 0.7);
  tint = mix(tint, uT.rgb, uT.a);
  float fy = clamp((f.y - 0.27) / 0.7, 0.0, 1.0), bl = step(ty == 0 ? 0.80 : 0.66, r1) * (1.0 - gDs) * smoothstep(1.0 - r2 * 0.75 - w.y, 1.0 - r2 * 0.75 + w.y, fy) + gDs * 0.10;
  bl *= (ty == 0 ? 0.42 : 0.8) * (1.0 - sp) * (1.0 - ob);
  float n = gn(m * vec2(0.55, 0.16) + sd) * 0.6 + gn(m * vec2(2.6, 0.35) + sd) * 0.4;
  wall *= (0.84 + 0.26 * n) * (1.0 - 0.10 * pl(q.y, 0.0, 0.035, w.y)) * (ty == 0 ? 0.62 : 1.0);
  vec3 gl2 = tint * (0.86 + 0.28 * r3) * mix(1.0, 0.70, sp);
  gl2 = mix(gl2, vec3(0.66, 0.63, 0.57), bl * 0.55);
  gl2 *= 1.0 - 0.62 * clamp(sh, 0.0, 1.0);
  gG = g;
  gR = rail;
  gT = mix(0.86, 0.35, bl) * (1.0 - 0.25 * sp);
  gTx = (hh(id + 71.0) - 0.5) * (1.0 - gDs);
  gTy = (hh(id + 93.0) - 0.5) * (1.0 - gDs);
  vec3 fresh = mix(wall, gl2, g);
  fresh = mix(fresh, mix(wall * 1.06, vec3(0.42, 0.52, 0.55), step(0.5, h1)), rail * 0.8);
  gL = step(0.975, hh(id + 7.7)) * g * (1.0 - sp) * (1.0 - gDs) * (1.0 - ob);
  gK = 1.0;
  if (mg < 90.0) {
    gK = mk(vWP, distance(vWP, cameraPosition));
    vec2 o = m / 3.5, ow = fwidth(o);
    float og = pl(o.x, 0.156, 0.844, ow.x) * pl(o.y, 0.25, 0.81, ow.y);
    vec3 plain = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.048, 0.093, 0.15) * (0.7 + 0.5 * hh(vec3(floor(o), sd))), og);
    fresh = mix(plain, fresh, gK);
    gG = mix(0.0, gG, gK);
    gT *= gK;
    gTx *= gK;
    gTy *= gK;
    gL *= gK;
  }
  diffuseColor.rgb = fresh;
}
`;
const SKYLINE = `
{
  vec3 V = normalize(vWP - cameraPosition), N2 = normalize(vWN);
  if (dot(N2, V) > 0.0) N2 = -N2;
  vec3 R = reflect(V, normalize(N2 + vec3(-N2.z, 0.0, N2.x) * gTx * 0.05 + vec3(0.0, gTy * 0.05, 0.0)));
  float a = atan(R.z, R.x) * 9.0 + vFB.x * 40.0 + vWP.x * uK * 0.004, i = floor(a), tp = (0.10 + 0.55 * hh(vec3(i, vFB.x * 91.0, 4.0))) * (1.0 - 0.8 * smoothstep(20.0, 230.0, vFA.y)) - 0.05, e = R.y / max(length(R.xz), 0.05), ob = smoothstep(tp + 0.02, tp - 0.02, e) * gG;
  vec3 kt = mix(vec3(0.20, 0.22, 0.24), vec3(0.40, 0.38, 0.34), hh(vec3(i, 7.0, 1.0))) * (0.75 + 0.35 * step(0.5, fract(e * 34.0)));
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, kt * material.specularColor * 1.5, ob * 0.72);
}
`;

/** one material for a whole city. k = metres -> world units, res = picture size, glassColor = own glass colour for one special tower. Uniform `mg` = sweep position */
export const createFacadeMaterial = (k: number, res = new THREE.Vector2(1080, 1920), glassColor?: string) => {
  const T = new THREE.Color(glassColor ?? "#000"),
    u = {
      uT: { value: new THREE.Vector4(T.r, T.g, T.b, glassColor ? 1 : 0) },
      mg: { value: 99 },
      mR: { value: res },
      uK: { value: 1 / k },
    },
    m = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0,
      side: THREE.DoubleSide,
      envMapIntensity: 1.15,
    });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 fa; attribute vec2 fb; varying vec4 vFA; varying vec2 vFB; varying vec3 vWP, vWN;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFA = fa; vFB = fb; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = mat3(modelMatrix) * normal;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `
#include <common>\nuniform float uK; uniform vec4 uT; float gL, gK;
${FACADE_HEAD}
`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FACADE_COLOR}`)
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(0.07, 0.22, gDs), gG);",
      )
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = gG * gT;")
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4((vec3(-vWN.z, 0.0, vWN.x) * gTx + vec3(0.0, gTy, 0.0)) * 0.05 * gG, 0.0)).xyz);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gL * vec3(1.0, 0.78, 0.50) * 0.35;",
      )
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${SKYLINE}`);
  };
  m.customProgramCacheKey = () => "facade1";
  m.userData.u = u;
  return m;
};
/** style from the height: towers mostly glass, middle heights mixed, houses small */
export const facadeStyle = (h: number, r: number) =>
  h < 13 ? 4 : h > 60 ? (r < 0.55 ? 0 : r < 0.75 ? 1 : r < 0.86 ? 2 : 3) : r < 0.2 ? 0 : r < 0.5 ? 1 : r < 0.8 ? 2 : 3;
