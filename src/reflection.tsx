/**
 * Real reflections on moving water. The scene is drawn once more by a camera mirrored
 * under the surface; the water shader then follows every reflected ray through that
 * picture (colour + depth), so waves bend and break the image like real water.
 *
 *   const mirror = useMemo(() => createMirror(width, height), [width, height]);
 *   <MirrorPass mirror={mirror} />
 *   <Ocean mirror={mirror} ... />
 *
 * Objects with userData.noMirror and all sprites stay out of the reflection.
 */
import React, { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

export type Mirror = {
  rt: THREE.WebGLRenderTarget;
  mP: THREE.Matrix4;
  mI: THREE.Matrix4;
  mC: THREE.Vector3;
  res: THREE.Vector2;
};
/** the reflection picture and its matrices; keep it in useMemo */
export const createMirror = (w: number, h: number, resolution = 0.8): Mirror => {
  const rt = new THREE.WebGLRenderTarget(Math.round(w * resolution), Math.round(h * resolution), {
    type: THREE.HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height, THREE.FloatType);
  return {
    rt,
    mP: new THREE.Matrix4(),
    mI: new THREE.Matrix4(),
    mC: new THREE.Vector3(),
    res: new THREE.Vector2(w, h),
  };
};
const WIDEN = 1.2; // the mirror camera sees a bit more than the screen, tilted waves look past the edge
/** y = mean water level, below = how far below it objects still count (deeper than the lowest wave trough) */
export const MirrorPass: React.FC<{ mirror: Mirror; y?: number; below?: number; active?: boolean }> = ({
  mirror: c,
  y = 0,
  below = 1.2,
  active = true,
}) => {
  const v = useMemo(() => new THREE.PerspectiveCamera(), []);
  useFrame(({ gl, scene, camera }) => {
    if (!active) return;
    const cam = camera as THREE.PerspectiveCamera,
      p = cam.getWorldPosition(new THREE.Vector3()),
      f = cam.getWorldDirection(new THREE.Vector3()),
      up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    v.position.set(p.x, 2 * y - p.y, p.z);
    v.up.set(up.x, -up.y, up.z);
    v.lookAt(p.x + f.x, 2 * y - p.y - f.y, p.z + f.z);
    v.fov = (Math.atan(Math.tan((cam.fov * Math.PI) / 360) * WIDEN) * 360) / Math.PI;
    v.aspect = cam.aspect;
    v.near = cam.near;
    v.far = cam.far;
    v.updateProjectionMatrix();
    v.updateMatrixWorld();
    c.mP.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    c.mI.copy(c.mP).invert();
    c.mC.copy(v.position);
    const back: THREE.Object3D[] = [],
      bg = scene.background,
      old = gl.getClearColor(new THREE.Color()),
      oa = gl.getClearAlpha(),
      clip = gl.clippingPlanes;
    scene.traverse((o) => {
      if (o.visible && (o.userData.noMirror || (o as THREE.Sprite).isSprite)) {
        o.visible = false;
        back.push(o);
      }
    });
    scene.background = null;
    gl.setClearColor(0x000000, 0);
    gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), below - y)];
    gl.setRenderTarget(c.rt);
    gl.clear();
    gl.render(scene, v);
    gl.setRenderTarget(null);
    gl.clippingPlanes = clip;
    gl.setClearColor(old, oa);
    scene.background = bg;
    back.forEach((o) => {
      o.visible = true;
    });
    gl.shadowMap.autoUpdate = false; // the shadows of this frame are ready, the main picture reuses them
  }, 0.5);
  useFrame(({ gl }) => {
    gl.shadowMap.autoUpdate = true;
  }, 2);
  return null;
};
/** GLSL: traceMirror(P, R, lod) = premultiplied colour + coverage of what a ray from water point P in direction R hits. lod = blur, hides window grids finer than the waves */
export const MIRROR_GLSL = `
uniform sampler2D mT, mD;
uniform mat4 mP, mI;
uniform vec3 mC;
vec2 mirrorUv(vec3 X){
  vec4 q = mP * vec4(X, 1.0);
  return q.w > 0.01 ? q.xy / q.w * 0.5 + 0.5 : vec2(-1.0);
}
float mirrorDist(vec2 u){
  float z = texture2D(mD, u).x;
  if (z > 0.999999) return 1e6;
  vec4 q = mI * vec4(u * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  return distance(q.xyz / q.w, mC);
}
vec4 traceMirror(vec3 P, vec3 R, float lod){
  float a = 0.0, s = 0.35;
  bool hit = false;
  vec2 u;
  for (int i = 0; i < 18; i++) {
    vec3 X = P + R * s;
    u = mirrorUv(X);
    if (mirrorDist(clamp(u, 0.002, 0.998)) < distance(X, mC)) {
      hit = true;
      break;
    }
    a = s;
    s *= 1.62;
  }
  if (hit) for (int i = 0; i < 6; i++) {
    float m = (a + s) * 0.5;
    vec3 X = P + R * m;
    if (mirrorDist(clamp(mirrorUv(X), 0.002, 0.998)) < distance(X, mC)) s = m;
    else a = m;
  }
  u = mirrorUv(P + R * s);
  vec2 e = smoothstep(vec2(0.0), vec2(0.03), u) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - u);
  return textureLod(mT, clamp(u, 0.002, 0.998), lod * smoothstep(1.0, 60.0, s) + 1.0 * smoothstep(150.0, 600.0, s)) * e.x * e.y;
}
`;
