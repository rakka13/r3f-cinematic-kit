# Third party notices

The MIT licence of this repository does not cover the items below.

## Map data

`examples/public/city.json` is a small extract of central Jakarta, simplified from
[OpenStreetMap](https://www.openstreetmap.org/copyright).
© OpenStreetMap contributors, available under the
[Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Keep the credit visible in every picture or video you make with OpenStreetMap data.
Building heights that are missing in the map are guessed.

## Hash function

The small hash functions built on the constants `0.1031` and `33.33` follow
["Hash without Sine"](https://www.shadertoy.com/view/4djSRW),
Copyright (c) 2014 David Hoskins, MIT License.

## Shapes that melt together

The distance functions in `src/sdf.ts` (rounded bars, eggs, smooth minimum) are based on the formulas published by
[Inigo Quilez](https://iquilezles.org/articles/distfunctions/). The skin uses the published "surface nets" idea.
The workflow for characters (measured widths, one skin, sharp markings projected on it) was inspired by a video of
TikTok creator @thetruevibecoder; no code was taken from it.

## Camera check

The idea of checking a camera path for hops and whips before rendering comes from
[film-director](https://github.com/nocodehack/film-director) (Apache 2.0). The code here was written from scratch.

## Libraries

[three.js](https://github.com/mrdoob/three.js) and
[React Three Fiber](https://github.com/pmndrs/react-three-fiber) are MIT.
[Remotion](https://www.remotion.dev/) is only used by the examples and scripts. It has
[its own licence](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md), and companies may need a paid one.
