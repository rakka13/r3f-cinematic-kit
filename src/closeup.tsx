/** Light and picture for close-ups: warm evening street, neutral studio, a sun that follows the subject. */
import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { CLEAN, type V3 } from "./core";

/** sky for the reflections: same colours as the background, so wet road, paint and chrome mirror the real scene */
export const WarmEnvironment: React.FC = () => {
  const { gl, scene } = useThree();
  useMemo(() => {
    const w = new THREE.Scene(),
      add = (g: THREE.BufferGeometry, c: string, k: number, p: V3) => {
        const o = new THREE.Mesh(
          g,
          new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }),
        );
        o.position.set(...p);
        o.lookAt(0, 0, 0);
        w.add(o);
      };
    w.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(40, 32, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader:
            "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
          fragmentShader:
            "varying vec3 d; void main(){ float h = d.y; vec3 k = mix(vec3(1.0,0.56,0.3), vec3(0.46,0.5,0.72), smoothstep(0.0,0.35,h)); k = mix(k, vec3(0.16,0.3,0.62), smoothstep(0.3,0.9,h)); if (h < 0.0) k = mix(vec3(0.3,0.2,0.16), vec3(0.06,0.055,0.06), smoothstep(0.0,-0.25,h)); gl_FragColor = vec4(k,1.0); }",
        }),
      ),
    );
    add(new THREE.CircleGeometry(4, 32), "#ffc27a", 26, [-18, 15, 19]);
    add(new THREE.PlaneGeometry(26, 2.5), "#ffe2c4", 2.4, [6, 9, 24]);
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(w, 0.01).texture;
    scene.environmentIntensity = 0.75;
    pm.dispose();
  }, [gl, scene]);
  return null;
};
/** sun with sharp shadows that follows the subject */
export const FollowSun: React.FC<{ x: number; z: number }> = ({ x, z }) => {
  const { scene } = useThree(),
    L = useMemo(() => {
      const l = new THREE.DirectionalLight("#ffc489", 3.4),
        c = l.shadow.camera;
      l.castShadow = true;
      l.shadow.mapSize.set(3072, 3072);
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.014;
      c.left = c.bottom = -9;
      c.right = c.top = 9;
      c.near = 1;
      c.far = 40;
      return l;
    }, []);
  useLayoutEffect(() => {
    scene.add(L, L.target);
    return () => {
      scene.remove(L, L.target);
      L.dispose();
    };
  }, [scene, L]);
  useLayoutEffect(() => {
    L.target.position.set(x, 0.5, z);
    L.position.set(x - 9, 9, z + 11);
    L.target.updateMatrixWorld();
    L.updateMatrixWorld();
  }, [L, x, z]);
  return null;
};

/** plain render + bloom, for close-ups that do not need DaylightPost. One post component per canvas. */
export const BloomPost: React.FC<{ bloom?: number }> = ({ bloom = 0.3 }) => {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const c = new EffectComposer(
      gl,
      new THREE.WebGLRenderTarget(size.width, size.height, { type: THREE.HalfFloatType, samples: 4 }),
    );
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new ShaderPass(CLEAN));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width / 2, size.height / 2), bloom, 0.7, 0.9));
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera, size.width, size.height, bloom]);
  useFrame(() => composer.render(), 1);
  return null;
};

/** neutral reflections for machines on a table: two soft boxes, one cool side strip, dark floor */
export const StudioEnvironment: React.FC<{ k?: number }> = ({ k = 1 }) => {
  const { gl, scene } = useThree();
  useMemo(() => {
    const w = new THREE.Scene();
    w.background = new THREE.Color("#77828e");
    const box = (c: string, power: number, p: V3, a: number, b: number) => {
      const o = new THREE.Mesh(
        new THREE.PlaneGeometry(a, b),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(power), side: THREE.DoubleSide }),
      );
      o.position.set(...p);
      o.lookAt(0, 0, 0);
      w.add(o);
    };
    box("#fff1dc", 7, [6, 7, 6], 5, 3);
    box("#ffffff", 4, [-3, 9, 2], 6, 3);
    box("#a9cdf5", 4, [-8, 2, 4], 1.5, 7);
    box("#0d1014", 1, [0, -6, 0], 24, 24);
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(w, 0.03).texture;
    scene.environmentIntensity = k;
    pm.dispose();
  }, [gl, scene, k]);
  return null;
};
