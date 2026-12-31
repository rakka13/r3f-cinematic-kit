# r3f-cinematic-kit

Cinematic 3D shots in **React Three Fiber**, in two parts:

- **Drone shots**: water with real reflections, cities from map data with believable facades, traffic, sun shafts and a
  filmic colour grade.
- **Vehicles and machines**: a scooter with a rider, a family car, a belt drive (CVT) and a four-stroke engine cut open,
  with wheels, belts and gears that turn the right way.

No textures, no 3D models to download: everything is code and shaders. Every animation is a pure function of
time, so it renders frame by frame in [Remotion](https://www.remotion.dev/) without flicker.

![A plain city turns into a finished picture, layer by layer](docs/layers.gif)

| Real reflections on moving water                            | Facades drawn in the shader                                            |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![Boats and towers reflected in a bay](docs/reflection.gif) | ![A plain window grid changes into detailed facades](docs/facades.gif) |

![Low flight over a boulevard with traffic](docs/streets.gif)

| Four-stroke engine, cut open                                                  | CVT: the pulleys change size, the belt does not            |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------- |
| ![Cams, valves, piston and spark working in the right order](docs/engine.gif) | ![Clutch closes, then the belt changes gear](docs/cvt.gif) |

| Scooter: steering, lean, rolling wheels         | Car: curved body, spokes blur at speed     |
| ----------------------------------------------- | ------------------------------------------ |
| ![A scooter rides an S curve](docs/scooter.gif) | ![A car turns and speeds up](docs/car.gif) |

## Made with it

<a href="https://www.youtube.com/shorts/P6-McYqlAZI"><img src="docs/youtube-short.jpg" width="220" alt="Watch the Short on YouTube"></a>

**[Standing under Monas, next to a 679 m tower](https://www.youtube.com/shorts/P6-McYqlAZI)**, a Short from the
Indonesian scale comparison channel [Segede Apa?](https://www.youtube.com/@SegedeApa). It uses the camera tools and
the map city approach of this kit, with an earlier look. The daylight look in the clips above is newer.

## What is inside

| File             | What it does                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `core.tsx`       | Smooth camera paths (`track`, `trackM`), `Rig`, instancing, 3D point to pixel (`project`)      |
| `post.tsx`       | `DaylightPost`: ambient occlusion, sun shafts, colour grade, bloom, and the glowing sweep line |
| `reflection.tsx` | `createMirror` + `MirrorPass`: reflections that bend and break on the waves                    |
| `ocean.tsx`      | `Ocean`, `SkyDome`, `SkyEnvironment`, underwater life, splash, sail boats                      |
| `facade.ts`      | One material for a whole city: 5 facade styles, tilted panes, blinds, lit rooms, no moire      |
| `city.tsx`       | `DayCity`: buildings with roofs from OpenStreetMap outlines                                    |
| `streets.tsx`    | `Streets`, `CityGround`: lane lines, zebra crossings, trees, cars, buses, motorbikes           |
| `scooter.tsx`    | `Scooter`: generic automatic scooter, steers and leans, with or without `Rider`                |
| `car.tsx`        | `Car`: generic family car, petrol or electric front, steering wheels, spokes that blur         |
| `cvt.tsx`        | `Cvt`: variable pulleys, belt of constant length, centrifugal clutch                           |
| `engine.tsx`     | `Engine`: piston, cams, valves, chain, spark and gas from one number, the crank angle          |
| `roadside.tsx`   | `Roadside`: close-up street, dry or after rain, with a brick wall and leafy trees              |
| `closeup.tsx`    | Warm street light, studio light, a sun that follows, `BloomPost`                               |
| `surfaces.ts`    | Procedural asphalt, brick, tyre tread, paint and plastic                                       |
| `geometry.ts`    | Curved shapes without modelling: `loft`, `limb`, `grid`, and `beltLoop` for belts and chains   |
| `motion.ts`      | Wheels and gears that never seem to turn backwards on video                                    |

## Try the examples

You need Node 20 or newer.

```bash
git clone https://github.com/rakka13/r3f-cinematic-kit.git
cd r3f-cinematic-kit
npm install
npm run studio
```

Render one: `npm run render -- Reflection out/reflection.mp4`

The examples are `Layers`, `Reflection`, `Facades`, `StreetFlight`, `ScooterRide`, `CarDrive`, `CvtDrive` and
`EngineCycle`, 8 seconds each.

## Use it in your own scene

This is a source kit, not an npm package yet: copy `src/` into your project.

```tsx
import * as THREE from "three";
import { useMemo } from "react";
import {
  DaylightPost,
  MirrorPass,
  Ocean,
  Rig,
  SUN,
  SailBoats,
  SkyDome,
  SkyEnvironment,
  createMirror,
  track,
} from "./cinematic-kit";

// time, camera position x y z, look-at point x y z, field of view
const path = track([
  [0, 0, 3, -40, 0, 4, 0, 46],
  [6, 0, 9, -20, 0, 6, 60, 46],
]);

export const Bay = ({ t, width, height }: { t: number; width: number; height: number }) => {
  const [x, y, z, lx, ly, lz, fov] = path(t);
  const mirror = useMemo(() => createMirror(width, height), [width, height]);
  return (
    <>
      <Rig cam={{ p: [x, y, z], l: [lx, ly, lz], fov }} />
      <SkyEnvironment />
      <SkyDome cam={[x, y, z]} t={t} />
      <directionalLight position={SUN.clone().multiplyScalar(100)} intensity={3.4} color="#ffdcae" />
      <Ocean cam={[x, y, z]} t={t} swell={0.15} ripple={0.3} mirror={mirror} />
      <SailBoats t={t} swell={0.15} at={[[0, 10, 0.5, "#e8502f"]]} />
      <MirrorPass mirror={mirror} />
      <DaylightPost sun={[SUN.x, SUN.y, SUN.z]} aoRadius={1.6} bloom={0.18} skyEdge={10.6} />
    </>
  );
};
```

Good to know:

- `DaylightPost` replaces the normal render, so use only one per canvas.
- Set `toneMapping: THREE.ACESFilmicToneMapping` and an exposure of about 0.95 on the canvas.
- Give `Ocean` and `SailBoats` the same `swell`: 0.12 is a calm bay, 1 is open sea.
- The sun direction is fixed in `SUN`. Sky, sea and reflections all follow it.
- Traffic drives on the left. Use `<Streets leftHand={false} />` for the right.

## Vehicles and machines

All of them are driven by distance or angle, never by separate guesses, so parts cannot slip against each other.

```tsx
// a vehicle: speed and steering in, position, wheel angles and lean out
const s = ride(
  t,
  () => 1.7,
  (x) => 0.3 * Math.sin(x),
  SCOOTER_WHEELBASE,
);
<Scooter s={s} t={t} color="#d01522" />;

// an engine: 720 degrees are one full cycle (intake, compression, power, exhaust)
<Engine deg={t * 180} />;

// a CVT: engine speed, gear ratio 0..1 and clutch grip 0..1 over time
<Cvt s={cvtState(t, cvtPullAway.speed, cvtPullAway.ratio, cvtPullAway.grip)} />;
```

- Everything is in real metres. Small parts are easier to film inside `<group scale={10}>`.
- A pattern that moves more than about a third of its spacing per frame looks reversed on video. `noStrobe`, `cvtState`
  and `checkEngineSpeed` stop with an error before that happens.
- `npm run check:machines` checks the numbers: belt length, gear ratio, valve timing, distance between valve and piston.
- The models are generic and simplified for explaining. They copy no real product and are not engineering data.

## Your own city

```bash
npm run fetch:osm -- 48.8584 2.2945 800 examples/public/city.json
```

This downloads buildings and streets around a point (latitude, longitude, radius in metres) from OpenStreetMap.
Credit **© OpenStreetMap contributors** in everything you publish with it.

## Use it with an AI agent

The repository has a skill that teaches an AI agent how to build shots with this kit: the order of work, a template, and
the mistakes to avoid.

- **Claude Code**: open this folder, the skill in `.claude/skills/r3f-cinematic-kit` is found automatically. To use it in your
  other projects, copy that folder to `~/.claude/skills/`.
- **Codex and other agents**: they start from [AGENTS.md](AGENTS.md).

Then ask for something like: _"Make a 6 second drone shot that rises from the bay to the towers."_ or _"Show in slow
motion why a scooter clutch slips when it is wet."_

## Check a shot before the long render

```bash
npm run check:camera -- examples/Reflection.tsx
npm run storyboard -- Reflection out/sheet.png 0,2,4,6 2 0.5
```

The first finds jumps and turns that are too fast, without rendering. The second puts still pictures on one sheet.

## Speed

Each 8 second example (240 frames, 1280 x 720) renders in about 15 to 45 seconds on a laptop with integrated AMD Radeon
graphics, four frames at a time.

It is made for rendering video. It has not been tuned for real time use in a browser.

## Licence

[MIT](LICENSE). Map data, a hash function and the libraries have their own terms, see [THIRD_PARTY.md](THIRD_PARTY.md).
