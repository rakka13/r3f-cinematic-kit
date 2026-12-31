/** Motion rules for machines and vehicles. All angles are pure functions of distance, never guessed separately. */
/** A repeating pattern (belt teeth, spokes, fins) that moves more than ~1/3 of its spacing per frame looks slower, frozen or REVERSED on video. */
export const noStrobe = (name: string, step: number, pitch: number, max = 0.35) => {
  const k = Math.abs(step / pitch);
  if (k > max)
    throw new Error(
      `${name}: ${k.toFixed(2)} of its spacing per frame (max ${max}): it will look reversed. Slow it down or use fewer marks.`,
    );
  return k;
};
/** rolling without slipping: angle = distance / radius */
export const roll = (dist: number, r: number) => dist / r;
/** pulley or gear driven by another one: belt = same direction, touching gears = opposite */
export const driven = (angle: number, rDrive: number, rDriven: number, touching = false) =>
  ((touching ? -1 : 1) * angle * rDrive) / rDriven;
/** two-wheeler ridden along a path. x = forward is -x at heading 0, steer > 0 = left. Reference = rear contact point. */
export const ride = (
  t: number,
  v: (x: number) => number,
  steer: (x: number) => number,
  L: number,
  start: [number, number] = [0, 0],
) => {
  const n = Math.max(1, Math.ceil(t * 60)),
    h = t / n;
  let x = start[0],
    z = start[1],
    yaw = 0,
    rear = 0,
    front = 0;
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) * h,
      s = v(q) * h,
      d = steer(q),
      m = yaw + (s * Math.tan(d)) / L / 2;
    x -= Math.cos(m) * s;
    z += Math.sin(m) * s;
    yaw += (s * Math.tan(d)) / L;
    rear += s;
    front += s / Math.cos(d);
  }
  const k = Math.tan(steer(t)) / L;
  return { x, z, yaw, rear, front, steer: steer(t), lean: Math.atan((v(t) ** 2 * k) / 9.81) };
};

/** where a vehicle is and how far its wheels rolled: the result of ride() */
export type Ride = ReturnType<typeof ride>;
/** total of a speed v(x) from 0 to t, so frame n never depends on frame n - 1 */
export const integrate = (t: number, v: (x: number) => number, perSecond = 60) => {
  const n = Math.max(1, Math.ceil(t * perSecond)),
    h = t / n;
  let a = 0;
  for (let i = 0; i < n; i++) a += v((i + 0.5) * h) * h;
  return a;
};
