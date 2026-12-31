/** Up along the towers. The sweep line changes a plain window grid into detailed facades. */
import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import {
  type Cam,
  CityGround,
  DayCity,
  DaylightPost,
  MirrorPass,
  OFF,
  ON,
  Ocean,
  Streets,
  createMirror,
  sweepLine,
  track,
} from "../src";
import { CITY, FPS, SUN_DIR, World, useCity } from "./world";

export const FACADES_FRAMES = 240;
const ON_AT = 1.4;
/** no trees in the water in front of the quay */
const offshore = (_x: number, z: number) => z < -665;
const path = track([
  [0, 34, 16, 380, 34, 88, 700, 50],
  [2.6, 40, 30, 440, 40, 104, 720, 50],
  [5.2, 62, 96, 530, 56, 140, 760, 50],
  [8, 44, 205, 610, 24, 215, 800, 50],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: FACADES_FRAMES }, (_, i) => camAt(i / FPS));

export const Facades: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const { width, height } = useVideoConfig();
  const city = useCity();
  const cam = useMemo(() => camAt(t), [t]);
  const mirror = useMemo(() => createMirror(width, height), [width, height]);
  const sweep = sweepLine(t, ON_AT, 1.7, 5.5, 11);
  if (!city) return null;
  return (
    <World cam={cam} t={t} label={t < ON_AT ? "Window texture" : "Shader facades"}>
      <Ocean cam={cam.p} t={t} swell={0.15} ripple={0.35} mirror={mirror} />
      <group position={CITY}>
        <DayCity data={city} sweep={sweep} />
        <Streets data={city} t={t} center={[0, -300]} radius={600} y={0.12} skip={offshore} />
      </group>
      <CityGround r={1400} y={2} center={[0, 1964]} />
      <MirrorPass mirror={mirror} />
      <DaylightPost sun={SUN_DIR} aoRadius={1.6} bloom={0.18} skyEdge={10.6} extraLine={sweep === ON ? OFF : sweep} />
    </World>
  );
};
