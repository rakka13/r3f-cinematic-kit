/** Low flight over a boulevard, then up: lane lines, trees and moving traffic. */
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { type Cam, CityGround, DayCity, DaylightPost, Streets, track } from "../src";
import { CITY, FPS, SUN_DIR, World, useCity } from "./world";

export const STREETS_FRAMES = 240;
const path = track([
  [0, -290, 14, 1201, -200, 7, 1223, 50],
  [3, -235, 18, 1210, -130, 8, 1238, 50],
  [5.6, -165, 44, 1218, -20, 14, 1270, 50],
  [8, -110, 90, 1205, 50, 24, 1320, 50],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: STREETS_FRAMES }, (_, i) => camAt(i / FPS));

export const StreetFlight: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const city = useCity();
  const cam = useMemo(() => camAt(t), [t]);
  if (!city) return null;
  return (
    <World cam={cam} t={t} label="Streets, trees, traffic">
      <group position={CITY}>
        <DayCity data={city} />
        <Streets data={city} t={t} center={[-130, 25]} radius={600} y={0.12} />
      </group>
      <CityGround r={1400} y={2} center={[0, 1964]} />
      <DaylightPost sun={SUN_DIR} aoRadius={1.6} bloom={0.18} skyEdge={10.6} />
    </World>
  );
};
