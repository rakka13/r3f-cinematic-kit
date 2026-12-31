import React from "react";
import { useCurrentFrame } from "remotion";
import {
  type Cam,
  Roadside,
  SCOOTER_REAR_X,
  SCOOTER_WHEELBASE,
  SCOOTER_WHEEL_RADIUS,
  Scooter,
  mixN,
  noStrobe,
  ride,
  sm,
} from "../src";
import { Evening } from "./closeupWorld";
import { FPS } from "./world";

export const SCOOTER_FRAMES = 240;
const SPEED = 1.7; // m/s
noStrobe("wheel spokes", SPEED / SCOOTER_WHEEL_RADIUS / FPS, (Math.PI * 2) / 5);
/** handlebar angle: left, then right */
const steer = (t: number) =>
  0.42 * sm(t, 2.2, 3.1) * (1 - sm(t, 4.4, 5.2)) - 0.36 * sm(t, 5.2, 6.0) * (1 - sm(t, 6.9, 7.6));
const at = (t: number) => ride(t, () => SPEED, steer, SCOOTER_WHEELBASE, [SCOOTER_REAR_X, 0]);
const camAt = (t: number): Cam => {
  // follow the middle of the bike, averaged over a second so the picture stays calm
  const n = 8;
  let x = 0,
    z = 0;
  for (let i = 0; i < n; i++) {
    const q = at(Math.max(0, t + (i - 3.5) * 0.12));
    x += (q.x - Math.cos(q.yaw) * 0.62) / n;
    z += (q.z + Math.sin(q.yaw) * 0.62) / n;
  }
  const a = mixN(-0.62, 0.05, sm(t, 0, 8));
  return { p: [x + Math.sin(a) * 4.6, 1.2, z + Math.cos(a) * 4.6], l: [x, 0.92, z], fov: 31 };
};
export const motion = () => Array.from({ length: SCOOTER_FRAMES }, (_, i) => camAt(i / FPS));

export const ScooterRide: React.FC = () => {
  const t = useCurrentFrame() / FPS,
    s = at(t);
  return (
    <Evening cam={camAt(t)} at={[s.x, s.z]} label="Steer, lean, roll">
      <Roadside />
      <Scooter s={s} t={t} />
    </Evening>
  );
};
