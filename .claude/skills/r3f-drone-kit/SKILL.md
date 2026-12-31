---
name: r3f-drone-kit
description: Build cinematic daylight drone shots in React Three Fiber and Remotion with r3f-drone-kit - sea with real reflections, cities from OpenStreetMap, facades, streets with traffic, sun shafts and colour grade. Use when the user asks for a drone shot, city flyover, bay or ocean scene, a before/after reveal of a 3D scene, or wants a code-rendered 3D scene to look more cinematic, and when editing scenes that import DaylightPost, Ocean, DayCity or Streets.
---

# r3f-drone-kit

Everything is a pure function of `t` (seconds). There are no texture or model files.

If the kit is not in the project yet, clone `https://github.com/rakka13/r3f-drone-kit` and copy `src/` into it
(for example as `src/drone-kit/`). Needs React 19, `@react-three/fiber` 9 and `three` 0.180 or newer.

## Order of work

1. Write the shot in one sentence: what the viewer sees first, what changes, where the camera ends.
2. Write the camera path with `track()` and export it as `motion`, then run the camera check.
3. Build the set. Start from the template below or the nearest file in `examples/`.
4. Make a storyboard of 4 to 8 moments and **look at the picture**. Fix and repeat.
5. Render the video only when every still is right, then check the finished file as well.

```bash
npm run check:camera -- examples/MyShot.tsx
npm run storyboard -- MyShot out/sheet.png 0,2,4,6 2 0.5
npm run render -- MyShot out/my-shot.mp4
```

The camera check reports NaN, HOP (a jump in one frame) and WHIP (a turn faster than 60 degrees per second).
Run only one full render at a time.

## Template

Works inside this repository, where `examples/world.tsx` gives the canvas, sun, fog, sky and map credit.
Register the component in `examples/index.tsx`.

```tsx
import React, { useMemo } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import {
  type Cam,
  CityGround,
  DayCity,
  DaylightPost,
  MirrorPass,
  Ocean,
  SailBoats,
  Streets,
  createMirror,
  track,
} from "../src";
import { CITY, FPS, SUN_DIR, World, useCity } from "./world";

export const MY_SHOT_FRAMES = 180;
// time, camera x y z, look-at x y z, field of view
const path = track([
  [0, 20, 6, 300, 10, 40, 700, 48],
  [3, 30, 40, 400, 10, 70, 760, 48],
  [6, 40, 130, 480, 0, 60, 900, 48],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: MY_SHOT_FRAMES }, (_, i) => camAt(i / FPS));
const offshore = (_x: number, z: number) => z < -665; // no trees in the water

export const MyShot: React.FC = () => {
  const t = useCurrentFrame() / FPS;
  const { width, height } = useVideoConfig();
  const city = useCity();
  const cam = useMemo(() => camAt(t), [t]);
  const mirror = useMemo(() => createMirror(width, height), [width, height]);
  if (!city) return null;
  return (
    <World cam={cam} t={t} label="">
      <Ocean cam={cam.p} t={t} swell={0.15} ripple={0.35} mirror={mirror} />
      <SailBoats t={t} swell={0.15} at={[[0, 380, 0.5, "#e8502f"]]} />
      <group position={CITY}>
        <DayCity data={city} />
        <Streets data={city} t={t} center={[0, -300]} radius={600} y={0.12} skip={offshore} />
      </group>
      <CityGround r={1400} y={2} center={[0, 1964]} />
      <MirrorPass mirror={mirror} />
      <DaylightPost sun={SUN_DIR} aoRadius={1.6} bloom={0.18} skyEdge={10.6} />
    </World>
  );
};
```

## Rules that prevent broken pictures

- No `Math.random()`, no clocks, no state from the frame before. Use `rnd(i)` for stable random numbers.
  Render workers draw frames out of order, so anything else flickers.
- One `DaylightPost` per canvas. It replaces the normal render, so do not add another composer.
- Canvas: `ACESFilmicToneMapping`, exposure 0.92 to 0.95, `preserveDrawingBuffer: true`, `dpr={1}`. Keep bloom near 0.18.
- `Ocean`, `SkyDome` and `SailBoats` are in metres. Keep sea scenes at 1 unit = 1 metre.
- For small sets, `DayCity`, `Streets` and `CityGround` take `scale` (metres to units). Then use `aoRadius` 0.6 and
  leave `skyEdge` at its default. Scenes in metres: `aoRadius` 1.5 to 3 and `skyEdge={10.6}`.
- Give `Ocean` and `SailBoats` the same `swell`. Float other objects with `waveH(x, z, t, swell)`.
- Reflections need all three parts: `createMirror` in `useMemo`, `<MirrorPass>`, and `mirror` on `<Ocean>`.
- Never lay two ground planes at the same height, they flicker. Use one `CityGround`.
- `CityGround` `center` is a world position. `Streets` `center` is a position on the map.
- The sun is fixed: use `SUN` for the light and for `DaylightPost`. Sun shafts only show when the camera looks
  roughly towards it (negative z).
- Keep the camera out of trees and buildings. Clear a spot with `skip`.
- Fast wheels and gears can look as if they turn backwards. Check them with `noStrobe()` from `motion.ts`.

## Before/after reveal

`sweepLine(t, start, length, from, to)` is a glowing line that runs from the camera to the horizon.
`from` and `to` are log2 of the distance in units: `4, 11` suits a city seen from the air.

- Layers of the picture: `<DaylightPost layers={[a, b, c, d]} />` = materials, ambient occlusion, sun shafts, colour grade.
- Facades: `sweep` on `DayCity`, and the same value as `extraLine` on `DaylightPost`.
- Reflections: `sweep` on `Ocean`, and the same value as `extraLine` on `DaylightPost`.

Use it only for a real change, such as empty land that becomes a finished building. It gets tiring in every scene.

## Another city

```bash
npm run fetch:osm -- <latitude> <longitude> <radius in metres> examples/public/city.json
```

The bundled map ends at a made-up quay. With a new map, first check where streets and buildings stand in a storyboard,
then place the camera and the sea. Always show "© OpenStreetMap contributors" in the video. Heights that are missing in
the map are guessed, so do not present them as facts.

## What to look for in the storyboard

- The subject is in the picture at every moment, and the first frame already shows something interesting.
- Nothing blocks the camera, floats, or stands in the water.
- Labels do not cover the subject, and no white area is burnt out by the bloom.
- Windows far away do not shimmer. If they do, use a wider shot or slow the camera down.
