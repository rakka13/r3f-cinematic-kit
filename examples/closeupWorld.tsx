import React from "react";
import * as THREE from "three";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { BloomPost, type Cam, FollowSun, Rig, StudioEnvironment, WarmEnvironment } from "../src";

const FONT = "'Segoe UI', Helvetica, Arial, sans-serif";
const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: "absolute",
      left: 40,
      top: 34,
      color: "#fff",
      font: `800 40px ${FONT}`,
      textShadow: "0 2px 12px rgba(0,0,0,0.6)",
    }}
  >
    {children}
  </div>
);
const Canvas: React.FC<{ exposure: number; children: React.ReactNode }> = ({ exposure, children }) => {
  const { width, height } = useVideoConfig();
  return (
    <ThreeCanvas
      width={width}
      height={height}
      dpr={1}
      shadows
      camera={{ near: 0.05, far: 200 }}
      gl={{
        antialias: true,
        preserveDrawingBuffer: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: exposure,
      }}
    >
      {children}
    </ThreeCanvas>
  );
};

/** evening street, metres. The sun and its shadow follow the point `at` = [x, z] */
export const Evening: React.FC<{ cam: Cam; at: [number, number]; label: string; children: React.ReactNode }> = ({
  cam,
  at,
  label,
  children,
}) => (
  <AbsoluteFill style={{ background: "#d9a27c" }}>
    <Canvas exposure={1.12}>
      <Rig cam={cam} />
      <WarmEnvironment />
      <color attach="background" args={["#d9a27c"]} />
      <fog attach="fog" args={["#d9a27c", 16, 52]} />
      <hemisphereLight args={["#a9bde6", "#7b5a45", 0.55]} />
      <FollowSun x={at[0]} z={at[1]} />
      {children}
      <BloomPost bloom={0.3} />
    </Canvas>
    <Label>{label}</Label>
  </AbsoluteFill>
);

/** machine on a plain backdrop (backdrop={false} = no wall behind it, so no shadows on it). Use about 1 unit = 10 cm for small parts */
export const Studio: React.FC<{
  cam: Cam;
  label: React.ReactNode;
  backdrop?: boolean;
  children: React.ReactNode;
}> = ({ cam, label, backdrop = true, children }) => (
  <AbsoluteFill style={{ background: "#5d6874" }}>
    <Canvas exposure={1}>
      <Rig cam={cam} />
      <StudioEnvironment />
      <color attach="background" args={["#5d6874"]} />
      <hemisphereLight args={["#dfeaff", "#4a4440", 0.7]} />
      <directionalLight
        position={[4, 6, 7]}
        intensity={2.6}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-4}
        shadow-camera-right={4}
        shadow-camera-top={4}
        shadow-camera-bottom={-4}
        shadow-bias={-0.0005}
        shadow-normalBias={0.01}
      />
      {backdrop && (
        <mesh position={[0, 0, -2.2]} receiveShadow>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#74808c" roughness={0.9} />
        </mesh>
      )}
      {children}
      <BloomPost bloom={0.25} />
    </Canvas>
    <Label>{label}</Label>
  </AbsoluteFill>
);
