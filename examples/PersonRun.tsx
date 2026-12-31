import React from "react";
import { useCurrentFrame } from "remotion";
import { type Cam, Person, RUN, Roadside, sm, track } from "../src";
import { Evening } from "./closeupWorld";
import { FPS } from "./world";

export const RUN_FRAMES = 240;
const CUT = [3.5, 5.5]; // seconds: side, over the shoulder, front
/** 0 = phone swings along, 1 = phone in front of the eyes */
const look = (t: number) => sm(t, 2.1, 2.85) * (1 - sm(t, 6.3, 7.05));
// time, camera and look-at seen from the runner, field of view
const side = track([
  [0, -2.3, 1.2, 3.6, 0, 0.92, 0, 34],
  [1.6, -2.1, 1.3, 2.9, 0, 1.02, 0, 33],
  [3.5, -1.7, 1.45, 1.8, -0.15, 1.3, 0, 32],
]);
const shoulder = track([
  [3.5, 0.3, 1.8, 0.62, -0.4, 1.34, 0.05, 36],
  [5.5, 0.18, 1.76, 0.52, -0.42, 1.34, 0.05, 33],
]);
const front = track([
  [5.5, -1.75, 1.45, 0.62, -0.15, 1.42, 0, 27],
  [6.5, -1.9, 1.42, 0.95, -0.12, 1.36, 0, 29],
  [8, -2.8, 1.25, 2.6, 0, 0.98, 0, 34],
]);
const camAt = (t: number): Cam => {
  const v = (t < CUT[0] ? side : t < CUT[1] ? shoulder : front)(t),
    x = -RUN.v * t;
  return { p: [v[0] + x, v[1], v[2]], l: [v[3] + x, v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: RUN_FRAMES }, (_, i) => camAt(i / FPS));
export const cuts = () => CUT.map((c) => Math.round(c * FPS));

export const PersonRun: React.FC = () => {
  const t = useCurrentFrame() / FPS,
    k = look(t);
  return (
    <Evening cam={camAt(t)} at={[-RUN.v * t, 0]} label="Feet that never slide">
      <Roadside xc={-11} len={56} trees={[6.5, 1.6, -3.4, -8.6, -13.4, -18.6, -23.8, -29, -34]} />
      <Person t={t} look={k} screen={sm(k, 0.55, 0.8)} />
    </Evening>
  );
};
