import React, { useMemo } from "react";
import * as THREE from "three";
import { Inst, type It, grid, rnd } from "../src";

/** container ship, 190 m, no company name */
export const CargoShip: React.FC<{ p: [number, number, number]; r: number; s?: number }> = ({ p, r, s = 1 }) => {
  const h = useMemo(
      () =>
        grid(60, 24, (u, v) => {
          const x = -95 + 190 * u,
            b = (1 - Math.pow(Math.max(0, (u - 0.8) / 0.2), 1.8)) * Math.min(1, 0.75 + u * 2),
            y = -7 + 18 * Math.min(1, Math.abs(v - 0.5) * 2.6),
            w = 14 * b * Math.pow(Math.min(1, Math.abs(v - 0.5) * 3.2), 0.45);
          return [
            x + (u > 0.8 ? (y + 7) * 0.35 * ((u - 0.8) / 0.2) : 0),
            y + (u > 0.85 ? 3 * ((u - 0.85) / 0.15) : 0),
            (v < 0.5 ? -1 : 1) * w,
          ];
        }),
      [],
    ),
    box: It[][] = useMemo(() => {
      const o: It[][] = [[], [], [], []];
      for (let i = 0; i < 11; i++)
        for (let j = 0; j < 9; j++)
          for (let k = 0; k < 2 + Math.floor(rnd(i * 9 + j) * 4); k++)
            o[Math.floor(rnd(i * 91 + j * 7 + k * 3) * 4)].push({
              p: [-52 + i * 12.6, 12.4 + k * 2.65, -10.4 + j * 2.6],
              s: [12, 2.55, 2.45],
            });
      return o;
    }, []);
  return (
    <group position={p} rotation={[0, r, 0]} scale={s}>
      <mesh geometry={h}>
        <meshStandardMaterial color="#1f4e79" roughness={0.45} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[-2, 10.6, 0]}>
        <boxGeometry args={[172, 0.6, 26]} />
        <meshStandardMaterial color="#8c4a3c" roughness={0.8} />
      </mesh>
      {box.map((b, i) => (
        <Inst key={i} items={b} max={260}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={["#d8573c", "#3f86b8", "#e0b13e", "#5f9e6e"][i]} roughness={0.65} />
        </Inst>
      ))}
      <mesh position={[-76, 24, 0]}>
        <boxGeometry args={[12, 27, 24]} />
        <meshStandardMaterial color="#f1f0ea" roughness={0.5} />
      </mesh>
      <mesh position={[-69.9, 34, 0]}>
        <boxGeometry args={[0.4, 2.6, 23]} />
        <meshStandardMaterial color="#16222e" roughness={0.1} />
      </mesh>
      <mesh position={[-86, 33, 0]}>
        <cylinderGeometry args={[3, 3.6, 14, 24]} />
        <meshStandardMaterial color="#d8573c" />
      </mesh>
    </group>
  );
};
