/** Close-up street set in metres: asphalt (dry or after rain), kerb, brick wall, trees with single leaves. */
import React, { useCallback, useMemo } from "react";
import * as THREE from "three";
import { Inst, type It, rnd } from "./core";
import { asphaltSurface, brickSurface, grainSurface } from "./surfaces";

const TREES = [-11, -6.4, -2.2, 2.4];
/**
 * wet 0 = dry, 1 = after rain with puddles. xc / len = centre and length of the street along x, trees = x positions.
 * Pass `trees` as a constant made once, not as a new list in every frame.
 */
export const Roadside: React.FC<{ wet?: number; xc?: number; len?: number; trees?: number[] }> = ({
  wet = 0,
  xc = -5,
  len = 30,
  trees = TREES,
}) => {
  const m = useMemo(() => {
    const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
    const road = asphaltSurface([(len + 6) * (22 / 36), 22], wet),
      brick = brickSurface([len * (7 / 30), 1.2]),
      stone = grainSurface(21, [len * (14 / 30), 1], 0.6, 1, 1.6),
      bark = grainSurface(27, [2, 2], 0.6, 1, 1.5);
    return {
      road: M({ ...road, bumpScale: 1.5, envMapIntensity: 1.25 }),
      wall: M({ ...brick, bumpScale: 9 }),
      kerb: M({ color: "#a9a69e", roughness: 0.95, ...stone, bumpScale: 1.6 }),
      trunk: M({ color: "#5a4433", ...bark, bumpScale: 12 }),
      leaf: M({ roughness: 0.75, side: THREE.DoubleSide }),
    };
  }, [wet, len]);
  const leaves = useMemo(
    () =>
      trees.flatMap((x, k) =>
        Array.from({ length: 5200 }, (_, i): It => {
          const a = rnd(i + k * 6000) * 6.283,
            u = rnd(i + 0.3 + k * 6000) * 2 - 1,
            r = 0.62 + 0.42 * rnd(i + 0.6 + k * 6000) + 0.14 * Math.sin(a * 3 + u * 4),
            q = Math.sqrt(1 - u * u);
          return {
            p: [x + Math.cos(a) * q * r, 2.7 + u * r * 0.9, -1.75 + Math.sin(a) * q * r],
            s: 0.034 + 0.034 * rnd(i + 0.8),
            r: [rnd(i) * 6, rnd(i + 0.2) * 6, rnd(i + 0.4) * 6],
          };
        }),
      ),
    [trees],
  );
  const tint = useCallback(
    (o: THREE.Group | null) => {
      const im = o?.children[0] as THREE.InstancedMesh | undefined;
      if (!im) return;
      for (let i = 0; i < leaves.length; i++)
        im.setColorAt(i, new THREE.Color("#3f7a35").offsetHSL((rnd(i) - 0.5) * 0.06, 0, (rnd(i + 0.5) - 0.5) * 0.16));
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      m.leaf.needsUpdate = true;
    },
    [leaves, m],
  );
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[xc, 0, 7]} receiveShadow material={m.road}>
        <planeGeometry args={[len + 6, 36]} />
      </mesh>
      <mesh position={[xc, 1.6, -2.7]} receiveShadow material={m.wall}>
        <boxGeometry args={[len, 3.2, 0.2]} />
      </mesh>
      <mesh position={[xc, 3.26, -2.7]} material={m.kerb} castShadow>
        <boxGeometry args={[len, 0.12, 0.34]} />
      </mesh>
      <mesh position={[xc, 0.07, -1.9]} receiveShadow castShadow material={m.kerb}>
        <boxGeometry args={[len, 0.15, 1.4]} />
      </mesh>
      {trees.map((x) => (
        <mesh key={x} position={[x, 1.05, -1.75]} material={m.trunk} castShadow>
          <cylinderGeometry args={[0.07, 0.11, 2.1, 18]} />
        </mesh>
      ))}
      <group ref={tint}>
        <Inst items={leaves} max={leaves.length} shadow>
          <circleGeometry args={[1, 5]} />
          <primitive object={m.leaf} attach="material" />
        </Inst>
      </group>
    </group>
  );
};
