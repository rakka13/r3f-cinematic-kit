/** Low flight over a calm bay. The reflection is switched on by the sweep line, then the sea gets rough. */
import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import {
  type Cam,
  DayCity,
  DaylightPost,
  MirrorPass,
  OFF,
  Ocean,
  SailBoats,
  createMirror,
  mixN,
  sm,
  sweepLine,
  track,
  waveH,
} from "../src";
import { CargoShip } from "./CargoShip";
import { CITY, FPS, SUN_DIR, World, useCity } from "./world";

export const REFLECTION_FRAMES = 240;
const ON_AT = 1.6;
const ROUGH_AT = 5.2;
const BOATS: [number, number, number, string][] = [
  [-9, -20, 0.5, "#e8502f"],
  [17, 6, 2.7, "#f2c230"],
  [-14, 28, 0.2, "#2f8fd0"],
  [24, 58, 0.9, "#f7f3e8"],
  [-34, 66, 2.4, "#e8502f"],
  [6, 92, 0.7, "#f2c230"],
  [-52, 120, 0.4, "#f7f3e8"],
  [48, 135, 2.5, "#2f8fd0"],
];
const path = track([
  [0, 5, 3.4, -46, 2, 6.5, 0, 46],
  [3, 4, 3.0, -32, 1, 7, 20, 46],
  [5.4, 2, 4.4, -14, 0, 14, 90, 46],
  [8, 0, 10, 12, 0, 24, 200, 46],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: REFLECTION_FRAMES }, (_, i) => camAt(i / FPS));

export const Reflection: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const { width, height } = useVideoConfig();
  const city = useCity();
  const cam = useMemo(() => camAt(t), [t]);
  const mirror = useMemo(() => createMirror(width, height), [width, height]);
  const sweep = sweepLine(t, ON_AT, 1.5, 0.5, 14);
  const rough = sm(t, ROUGH_AT, ROUGH_AT + 1.4);
  const swell = mixN(0.12, 0.8, rough);
  if (!city) return null;
  return (
    <World cam={cam} t={t} label={t < ON_AT ? "Sky only" : t < ROUGH_AT ? "Real reflections" : "Rough sea"}>
      <Ocean cam={cam.p} t={t} swell={swell} ripple={mixN(0.3, 1, rough)} mirror={mirror} sweep={sweep} />
      <SailBoats t={t} swell={swell} at={BOATS} />
      <CargoShip p={[-150, waveH(-150, 330, t, swell) * 0.3, 330]} r={0.25} />
      <group position={CITY}>
        <DayCity data={city} />
      </group>
      <MirrorPass mirror={mirror} active={sweep !== OFF} />
      <DaylightPost sun={SUN_DIR} aoRadius={1.6} bloom={0.18} skyEdge={10.6} extraLine={sweep} />
    </World>
  );
};
