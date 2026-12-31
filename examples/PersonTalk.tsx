/** The mouth follows real words and the loudness of a real voice. No sound is included, only its timing (talk.json). */
import React from "react";
import { useCurrentFrame } from "remotion";
import { type Cam, Person, Roadside, blinkAt, emotions, makeFace, sm, talk, track } from "../src";
import { Evening } from "./closeupWorld";
import clips from "./talk.json";
import { FPS } from "./world";

export const TALK_FRAMES = 240;
const ENGLISH = ["What?! Seven o'clock already?!", "Oh, right! It's a holiday!"];
const voice = talk(clips);
const mood = emotions([
  [0, "neutral"],
  [0.25, "surprised", 0.16],
  [2.6, "panic", 0.25],
  [3.55, "surprised", 0.14],
  [4.5, "happy", 0.35],
]);
// time, gaze x, gaze y, head turn, nod, tilt. The eyes lead, the head follows
const pose = track([
  [0, 0.05, -0.46, 0, 0.02, 0],
  [1, 0.05, -0.45, 0.02, -0.1, 0.02],
  [2.3, 0.05, -0.42, 0.02, -0.02, 0],
  [2.75, 0, 0, 0.12, -0.18, -0.04],
  [3.2, 0, 0, -0.1, -0.2, 0.05],
  [3.7, 0, 0, 0.04, -0.3, 0],
  [4.7, 0.1, 0, 0.12, -0.14, 0.03],
  [5.4, 0.12, 0, 0.2, 0.02, 0.08],
  [6.2, 0.12, 0, 0.12, -0.06, -0.05],
  [7.1, 0.12, 0, 0.2, 0.01, 0.06],
  [8, 0.12, 0, 0.17, -0.02, 0],
]);
const path = track([
  [0, -2.35, 1.62, 1.0, -0.13, 1.5, 0, 21],
  [3.2, -2.1, 1.62, 0.75, -0.12, 1.52, 0, 20],
  [8, -2.4, 1.58, 0.95, -0.1, 1.48, 0, 21.5],
]);
const camAt = (t: number): Cam => {
  const v = path(t);
  return { p: [v[0], v[1], v[2]], l: [v[3], v[4], v[5]], fov: v[6] };
};
export const motion = () => Array.from({ length: TALK_FRAMES }, (_, i) => camAt(i / FPS));

const Subtitle: React.FC<{ t: number }> = ({ t }) => {
  const i = t < clips[1].start - 0.1 ? 0 : 1,
    c = clips[i];
  return (
    <div
      style={{
        position: "absolute",
        bottom: 36,
        width: "100%",
        textAlign: "center",
        color: "#fff",
        font: "700 38px 'Segoe UI', Helvetica, Arial, sans-serif",
        textShadow: "0 2px 12px rgba(0,0,0,0.8)",
      }}
    >
      {c.words.map((w, k) => (
        <span key={k} style={{ color: t >= c.start + w.s && t < c.start + w.e ? "#ffd23f" : "#fff" }}>
          {w.w}{" "}
        </span>
      ))}
      <div style={{ fontSize: 24, fontWeight: 500 }}>{ENGLISH[i]}</div>
    </div>
  );
};

export const PersonTalk: React.FC = () => {
  const t = useCurrentFrame() / FPS,
    [gazeX, gazeY, turn, nod, tilt] = pose(t),
    face = makeFace(mood(t), voice.mouth(t), voice.loudness(t), blinkAt(t, [2.55, 4.45, 6.0, 7.4]), gazeX, gazeY);
  return (
    <>
      <Evening cam={camAt(t)} at={[0, 0]} label="The mouth follows the voice">
        <Roadside xc={8} len={56} trees={[8.2, 13.5, 19, 25, -7]} />
        <Person
          t={t}
          gait="stand"
          look={1 - sm(t, 4.6, 5.4)}
          clock={["07:00", "Friday, 1 January", "New Year's Day"]}
          face={face}
          headTurn={[turn, nod + 0.012 * Math.sin(t * 2.1), tilt]}
        />
      </Evening>
      <Subtitle t={t} />
    </>
  );
};
