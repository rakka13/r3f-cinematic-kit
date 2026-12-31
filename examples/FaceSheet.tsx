/** One picture: the eight expressions and eight mouth shapes. */
import React from "react";
import {
  type Cam,
  CLOSED,
  EMOTIONS,
  type EmotionName,
  type Face,
  Head,
  type Mouth,
  makeFace,
  usePersonMaterials,
} from "../src";
import { Studio } from "./closeupWorld";

const still = (m: Partial<Mouth>): Face => ({
  blink: 0,
  gazeX: 0,
  gazeY: 0,
  brow: 0,
  mouth: { ...CLOSED, smile: 0.12, ...m },
});
const FACES: [string, Face][] = [
  ...(Object.keys(EMOTIONS) as EmotionName[]).map((n): [string, Face] => [n, makeFace(EMOTIONS[n])]),
  ["a", still({ open: 0.95, spread: 0.1 })],
  ["i", still({ open: 0.28, spread: 0.7, teeth: 0.35 })],
  ["u", still({ open: 0.3, round: 1 })],
  ["e", still({ open: 0.5, spread: 0.35 })],
  ["o", still({ open: 0.62, round: 0.7 })],
  ["m b p", still({ press: 1 })],
  ["s", still({ open: 0.16, spread: 0.4, teeth: 0.6 })],
  ["l t n", still({ open: 0.3, tongue: 1, teeth: 0.25 })],
];
const COLS = 8,
  DX = 1.16,
  DY = 2.5;
const cam: Cam = { p: [0, 0.06, 26], l: [0, 0.06, 0], fov: 11.6 };
export const motion = () => [cam, cam];

const Heads: React.FC = () => {
  const m = usePersonMaterials();
  return FACES.map(([n, face], i) => (
    <group key={n} position={[((i % COLS) - (COLS - 1) / 2) * DX, (0.5 - Math.floor(i / COLS)) * DY + 0.19, 0]}>
      <Head m={m} r={face} />
    </group>
  ));
};
export const FaceSheet: React.FC = () => (
  <>
    <Studio cam={cam} label="" backdrop={false}>
      <Heads />
    </Studio>
    {FACES.map(([n], i) => (
      <div
        key={n}
        style={{
          position: "absolute",
          left: `${50 + (((i % COLS) - (COLS - 1) / 2) * 100) / 8.15}%`,
          top: i < COLS ? "40.5%" : "88%",
          transform: "translateX(-50%)",
          color: "#fff",
          font: "700 24px 'Segoe UI', Helvetica, Arial, sans-serif",
        }}
      >
        {n}
      </div>
    ))}
  </>
);
