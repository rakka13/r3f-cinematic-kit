import React from "react";
import { useCurrentFrame } from "remotion";
import { type Cam, Engine, STROKES, checkEngineSpeed, engineState, track } from "../src";
import { Studio } from "./closeupWorld";
import { FPS } from "./world";

export const ENGINE_FRAMES = 240;
const DEG_PER_SECOND = 180; // slow motion: one stroke per second
checkEngineSpeed(DEG_PER_SECOND);
const path = track([
  [0, 1.5, 0.3, 7.0, -0.1, -0.5, 0, 31],
  [2, 0.8, 0.3, 6.5, -0.1, -0.42, 0, 31],
  [4.4, -0.9, 0.3, 6.5, -0.1, -0.42, 0, 31],
  [8, 0.4, 0.2, 7.0, -0.1, -0.5, 0, 31],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: ENGINE_FRAMES }, (_, i) => camAt(i / FPS));

export const EngineCycle: React.FC = () => {
  const deg = (useCurrentFrame() / FPS) * DEG_PER_SECOND,
    now = engineState(deg).stroke;
  return (
    <Studio
      cam={camAt(deg / DEG_PER_SECOND)}
      label={STROKES.map((name, i) => (
        <div key={name} style={{ opacity: i === now ? 1 : 0.35 }}>
          {i + 1} {name}
        </div>
      ))}
    >
      <group scale={10}>
        <Engine deg={deg} />
      </group>
    </Studio>
  );
};
