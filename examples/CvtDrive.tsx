import React from "react";
import { useCurrentFrame } from "remotion";
import { type Cam, Cvt, cvtPullAway, cvtState, track } from "../src";
import { Studio } from "./closeupWorld";
import { FPS } from "./world";

export const CVT_FRAMES = 240;
const path = track([
  [0, 3.9, 1.5, 4.9, 1.7, -0.05, 0.1, 34],
  [2.6, 4.2, 0.9, 4.2, 2.3, 0, 0.1, 34],
  [4.4, 1.4, 3.0, 4.6, 1.55, -0.05, 0.1, 34],
  [6.4, 0.9, 3.9, 3.9, 1.5, -0.05, 0.1, 34],
  [8, 1.0, 3.6, 4.2, 1.5, -0.05, 0.1, 34],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: CVT_FRAMES }, (_, i) => camAt(i / FPS));

export const CvtDrive: React.FC = () => {
  const t = useCurrentFrame() / FPS,
    s = cvtState(t, cvtPullAway.speed, cvtPullAway.ratio, cvtPullAway.grip);
  const text = t < 1.9 ? "Idle: the clutch is open" : t < 3.4 ? "The clutch bites" : "The belt changes gear";
  return (
    <Studio cam={camAt(t)} label={text}>
      <group scale={10}>
        <Cvt s={s} caseColor={null} />
      </group>
    </Studio>
  );
};
