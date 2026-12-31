/** Shared set for the examples: a sunny bay with a piece of a real city map behind a quay (a test set, not a real place). */
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useVideoConfig } from "remotion";
import { type Cam, type Osm, Rig, SUN, SkyDome, SkyEnvironment } from "../src";

export const FPS = 30;
/** where the centre of the map stands: the quay is at z = 580 */
export const CITY: [number, number, number] = [0, 2.2, 1255];
export const SUN_DIR: [number, number, number] = [SUN.x, SUN.y, SUN.z];

export const useCity = () => {
  const [data, setData] = useState<Osm | null>(null);
  const [handle] = useState(() => delayRender("city map"));
  useEffect(() => {
    fetch(staticFile("city.json"))
      .then((r) => r.json())
      .then((d) => {
        setData(d);
        continueRender(handle);
      })
      .catch(cancelRender);
  }, [handle]);
  return data;
};

export const World: React.FC<{ cam: Cam; t: number; label: string; children: React.ReactNode }> = ({
  cam,
  t,
  label,
  children,
}) => {
  const { width, height } = useVideoConfig();
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0, 850);
    return o;
  }, []);
  return (
    <AbsoluteFill style={{ background: "#4a8fd0" }}>
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1}
        shadows
        camera={{ fov: 50, near: 0.5, far: 9000 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.95,
        }}
      >
        <Rig cam={cam} />
        <SkyEnvironment k={0.85} />
        <SkyDome cam={cam.p} t={t} r={7500} />
        <fogExp2 attach="fog" args={["#cfd3d2", 0.00032]} />
        <hemisphereLight args={["#cfe4ff", "#7f8a86", 0.9]} />
        <primitive object={target} />
        <directionalLight
          target={target}
          position={[SUN.x * 1200, SUN.y * 1200, 850 + SUN.z * 1200]}
          intensity={3.4}
          color="#ffdcae"
          castShadow
          shadow-mapSize={[4096, 4096]}
          shadow-camera-left={-700}
          shadow-camera-right={700}
          shadow-camera-top={700}
          shadow-camera-bottom={-700}
          shadow-camera-near={50}
          shadow-camera-far={2600}
          shadow-bias={-0.0006}
          shadow-normalBias={0.6}
        />
        <mesh position={[0, -2.1, 1360]} receiveShadow>
          <boxGeometry args={[2400, 8, 1600]} />
          <meshStandardMaterial color="#a9a498" roughness={0.95} />
        </mesh>
        {children}
      </ThreeCanvas>
      <div
        style={{
          position: "absolute",
          left: 40,
          top: 34,
          color: "#fff",
          font: "800 40px 'Segoe UI', Helvetica, Arial, sans-serif",
          textShadow: "0 2px 12px rgba(0,0,0,0.6)",
        }}
      >
        {label}
      </div>
      <div
        style={{
          position: "absolute",
          right: 16,
          bottom: 10,
          color: "rgba(255,255,255,0.8)",
          font: "500 17px 'Segoe UI', Helvetica, Arial, sans-serif",
          textShadow: "0 1px 5px rgba(0,0,0,0.7)",
        }}
      >
        Map data © OpenStreetMap contributors
      </div>
    </AbsoluteFill>
  );
};
