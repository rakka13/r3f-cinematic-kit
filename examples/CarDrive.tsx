import React from "react";
import { useCurrentFrame } from "remotion";
import { CAR_WHEELBASE, Car, type Cam, Roadside, mixN, ride, sm } from "../src";
import { Evening } from "./closeupWorld";
import { FPS } from "./world";

export const CAR_FRAMES = 240;
const TREES = [-30, -24.5, -19.6, -14, -9.2, -4, 1.3, 6.2, 11, 16, 21];
const speed = (t: number) => mixN(2.4, 6.8, sm(t, 5.1, 7.3));
const hump = (t: number, a: number, b: number) => sm(t, a, a + 0.7) * (1 - sm(t, b - 0.7, b));
const steer = (t: number) => 0.4 * hump(t, 0.7, 2.5) - 0.4 * hump(t, 2.7, 4.5);
const at = (t: number) => ride(t, speed, steer, CAR_WHEELBASE, [6, 0.5]);
const camAt = (t: number): Cam => {
  const n = 8;
  let x = 0,
    z = 0;
  for (let i = 0; i < n; i++) {
    const q = at(Math.max(0, t + (i - 3.5) * 0.12));
    x += (q.x - (Math.cos(q.yaw) * CAR_WHEELBASE) / 2) / n;
    z += (q.z + (Math.sin(q.yaw) * CAR_WHEELBASE) / 2) / n;
  }
  const a = mixN(-0.85, -0.05, sm(t, 0, 7.6)),
    r = mixN(8.2, 9.2, sm(t, 3, 7));
  return { p: [x + Math.sin(a) * r, 1.5, z + Math.cos(a) * r], l: [x, 1, z], fov: 32 };
};
export const motion = () => Array.from({ length: CAR_FRAMES }, (_, i) => camAt(i / FPS));

export const CarDrive: React.FC = () => {
  const t = useCurrentFrame() / FPS,
    s = at(t),
    acceleration = (speed(t + 0.05) - speed(t - 0.05)) / 0.1;
  return (
    <Evening cam={camAt(t)} at={[s.x - 1.3, s.z]} label="Wheels that never spin backwards">
      <Roadside xc={-5} len={70} trees={TREES} />
      <Car s={s} v={speed(t)} pitch={acceleration * 0.006} />
    </Evening>
  );
};
