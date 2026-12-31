/** The picture gets richer layer by layer: a glowing line runs from near to far and switches each layer on. */
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { type Cam, CityGround, DayCity, DaylightPost, Streets, sweepLine, track } from "../src";
import { CITY, FPS, SUN_DIR, World, useCity } from "./world";

export const LAYERS_FRAMES = 240;
const START = [0.9, 2.6, 4.1, 5.6];
const NAMES = ["Plain geometry", "+ materials and sky", "+ ambient occlusion", "+ sun shafts", "+ colour grade"];
const path = track([
  [0, -165, 58, 1330, -60, 42, 1100, 52],
  [8, -120, 74, 1290, -20, 46, 1060, 50],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: LAYERS_FRAMES }, (_, i) => camAt(i / FPS));

export const Layers: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const city = useCity();
  const cam = useMemo(() => camAt(t), [t]);
  const layers = START.map((s) => sweepLine(t, s, 1.2, 4, 11)) as [number, number, number, number];
  if (!city) return null;
  return (
    <World cam={cam} t={t} label={NAMES[START.filter((s) => t >= s).length]}>
      <group position={CITY}>
        <DayCity data={city} />
        <Streets data={city} t={t} center={[-130, 25]} radius={600} y={0.12} />
      </group>
      <CityGround r={1400} y={2} center={[0, 1964]} />
      <DaylightPost layers={layers} sun={SUN_DIR} aoRadius={2.2} bloom={0.18} skyEdge={10.6} />
    </World>
  );
};
