/** Map data made by scripts/fetch-osm.mjs. All numbers are metres: x = east, z = south, origin = centre of the map. */
import * as THREE from "three";

export type Osm = {
  /** buildings: [height, x0, z0, x1, z1, ...] */
  b: number[][];
  /** streets: [width, x0, z0, x1, z1, ...] */
  r: number[][];
};

/** flat ribbons along lines, for simple streets without markings */
export const ribbon = (lines: { w: number; p: number[] }[], k: number, y: number) => {
  const pos: number[] = [];
  for (const { w, p } of lines)
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i],
        az = p[i + 1],
        bx = p[i + 2],
        bz = p[i + 3],
        L = Math.hypot(bx - ax, bz - az) || 1,
        nx = ((-(bz - az) / L) * w) / 2,
        nz = (((bx - ax) / L) * w) / 2,
        ex = ((bx - ax) / L) * w * 0.3,
        ez = ((bz - az) / L) * w * 0.3;
      const A = [ax - ex + nx, az - ez + nz],
        B = [ax - ex - nx, az - ez - nz],
        C = [bx + ex + nx, bz + ez + nz],
        D = [bx + ex - nx, bz + ez - nz];
      for (const q of [A, C, B, B, C, D]) pos.push(q[0] * k, y, q[1] * k);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
};
