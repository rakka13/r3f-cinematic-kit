/**
 * One cylinder four-stroke engine, cut open: two camshafts, timing chain, valves, piston, spark and moving gas.
 * Generic teaching model in real metres (bore and stroke 58 mm), no real product. The gasket plane is y = 0, seen from +z.
 * One number drives everything: `deg`, the crank angle in degrees. 0 = piston at the top, start of the intake stroke.
 */
import React, { useMemo } from "react";
import * as THREE from "three";
import { Inst, type It, type V3, c01, mixN, rnd, sm } from "./core";
import { type P2, beltLoop, grid, limb, onLoop, shapeOf } from "./geometry";
import { noStrobe } from "./motion";

const RAD = Math.PI / 180,
  BORE = 0.029,
  CRANK_R = 0.029,
  ROD = 0.1,
  CROWN = 0.026, // piston pin to crown
  CRANK_Y = -(CRANK_R + ROD + CROWN + 0.001);
/* valves: closed position of the head, tilt, cam */
const TILT = 14 * RAD,
  SEAT_X = 0.0145,
  SEAT_Y = 0.0076,
  TAPPET = 0.066, // valve head to the flat cam follower
  LIFT = 0.008,
  BASE = 0.024, // base circle of the cams
  POCKET_R = 0.0132,
  POCKET_D = 0.041, // floor of the spring pocket, from the valve head
  HALF_CAM = 65 * RAD; // half opening time in cam degrees
const INTAKE_PEAK = 110,
  EXHAUST_PEAK = 610;
const bump = (a: number) => {
  const x = Math.abs(a) / HALF_CAM;
  return x >= 1 ? 0 : LIFT * (0.5 + 0.5 * Math.cos(Math.PI * x));
};
const wrap = (d: number) => ((((d + 360) % 720) + 720) % 720) - 360;

export type EngineState = {
  deg: number;
  /** 0 intake, 1 compression, 2 power, 3 exhaust */
  stroke: 0 | 1 | 2 | 3;
  /** crown height, 0 = gasket plane */
  crown: number;
  pin: number;
  intake: number;
  exhaust: number;
  spark: number;
  /** 0..1 how far the flame has spread, and how hot the gas still glows */
  burn: number;
  heat: number;
};
export const STROKES = ["Intake", "Compression", "Power", "Exhaust"] as const;
/** everything that moves, from the crank angle in degrees (720 = one full cycle) */
export const engineState = (deg: number): EngineState => {
  const c = ((deg % 720) + 720) % 720,
    a = c * RAD,
    pin = CRANK_Y + CRANK_R * Math.cos(a) + Math.sqrt(ROD ** 2 - (CRANK_R * Math.sin(a)) ** 2);
  return {
    deg,
    stroke: Math.floor(c / 180) as 0 | 1 | 2 | 3,
    crown: pin + CROWN,
    pin,
    intake: bump((wrap(c - INTAKE_PEAK) / 2) * RAD),
    exhaust: bump((wrap(c - EXHAUST_PEAK) / 2) * RAD),
    spark: sm(c, 340, 343) * (1 - sm(c, 352, 362)),
    burn: sm(c, 345, 395),
    heat: sm(c, 345, 372) * (1 - sm(c, 400, 560)),
  };
};
/** Throws when the chain or sprockets would seem to run backwards on video. Limit at 30 fps: about 270 degrees per second. */
export const checkEngineSpeed = (degPerSecond: number, fps = 30) =>
  noStrobe("timing chain", degPerSecond / fps, 360 / CRANK_TEETH);

/** sizes in metres, seat = middle of the closed intake valve head */
export const ENGINE_SIZE = {
  bore: BORE * 2,
  stroke: CRANK_R * 2,
  rod: ROD,
  tilt: TILT,
  seat: [SEAT_X, SEAT_Y],
  valveR: 0.0125,
};

const CRANK_TEETH = 14,
  CHAIN_R = 0.0135;
/** cam axis: on the valve axis, one base circle above the closed follower */
const axis = (k: number): P2 => [k * Math.sin(TILT), Math.cos(TILT)]; // k = 1 intake (right), -1 exhaust (left)
const along = (k: number, d: number): P2 => [k * SEAT_X + axis(k)[0] * d, SEAT_Y + axis(k)[1] * d];
const camAt = (k: number) => along(k, TAPPET + BASE);
/** cam outline for a flat follower: the distance to the follower is exactly BASE + lift at every angle */
const camShape = (k: number) => {
  const peak = Math.atan2(-axis(k)[1], -axis(k)[0]) + ((k > 0 ? INTAKE_PEAK : EXHAUST_PEAK) / 2) * RAD,
    pts: P2[] = [];
  for (let i = 0; i < 240; i++) {
    const q = (i / 240) * Math.PI * 2,
      d = Math.atan2(Math.sin(q - peak), Math.cos(q - peak)),
      e = 1e-4,
      s = BASE + bump(d),
      ds = (bump(d + e) - bump(d - e)) / (2 * e);
    pts.push([s * Math.cos(q) - ds * Math.sin(q), s * Math.sin(q) + ds * Math.cos(q)]);
  }
  return shapeOf(pts);
};
/** ports: from the valve up along its axis, then out to the side */
const portLine = (k: number): V3[] => {
  const a = along(k, 0.004),
    b = along(k, 0.013);
  return [
    [a[0], a[1], 0],
    [b[0] + k * 0.001, b[1], 0],
    [k * 0.031, 0.0275, 0],
    [k * 0.046, 0.031, 0],
    [k * 0.064, 0.033, 0],
  ];
};
const PORT_R = 0.0105;
const portWall = (k: number, side: number) => {
  const c = new THREE.CatmullRomCurve3(portLine(k).map((p) => new THREE.Vector3(...p)));
  return Array.from({ length: 25 }, (_, i): P2 => {
    const p = c.getPoint(i / 24),
      d = c.getTangent(i / 24);
    return [p.x - d.y * k * side * PORT_R, p.y + d.x * k * side * PORT_R];
  });
};

const build = () => {
  const ex = (s: THREE.Shape, depth: number, bevel = 0) =>
    new THREE.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 48,
    });
  const lathe = (p: P2[], half = false) =>
    new THREE.LatheGeometry(
      p.map(([x, y]) => new THREE.Vector2(x, y)),
      72,
      half ? Math.PI / 2 : 0,
      half ? Math.PI : Math.PI * 2,
    );
  const roof = (x: number) => 0.0112 - Math.abs(x) * Math.tan(TILT);
  const upL = portWall(-1, 1),
    upR = portWall(1, 1),
    lowL = portWall(-1, -1),
    lowR = portWall(1, -1);
  const TOP = 0.07,
    X = 0.056;
  const cut = (w: P2[]) => w.filter(([x]) => Math.abs(x) <= X);
  const edge = (w: P2[]): P2 => [Math.sign(w[24][0]) * X, w[24][1]];
  // cut faces of the head: under both ports, and the middle with the roof
  const under = (w: P2[], k: number): P2[] => [
    [k * BORE, 0],
    [k * X, 0],
    edge(w),
    ...cut(w).reverse(),
    [k * BORE, roof(BORE)],
  ];
  /** pocket for spring and follower around the valve axis, from its top outer corner round to the inner one */
  const pocket = (k: number): P2[] => {
    const at = (d: number, side: number): P2 => {
      const [x, y] = along(k, d);
      return [x + side * POCKET_R * Math.cos(TILT), y - side * k * POCKET_R * Math.sin(TILT)];
    };
    const top = (side: number) => (TOP - at(0, side)[1]) / Math.cos(TILT);
    return [at(top(k), k), at(POCKET_D, k), at(POCKET_D, -k), at(top(-k), -k)];
  };
  const middle: P2[] = [
    ...cut(upL).reverse(),
    [0, roof(0)],
    ...cut(upR),
    edge(upR),
    [X, TOP],
    ...pocket(1),
    ...pocket(-1).reverse(),
    [-X, TOP],
    edge(upL),
  ];
  const wall: P2[] = [
    [BORE, 0],
    [BORE + 0.008, 0],
    [BORE + 0.008, -0.108],
    [BORE, -0.108],
  ];
  // crankcase: ring around the crank with an opening for the cylinder
  const ringPts = (r: number, a0: number, a1: number): P2[] =>
    Array.from({ length: 61 }, (_, i) => {
      const a = mixN(a0, a1, i / 60);
      return [r * Math.cos(a), CRANK_Y + r * Math.sin(a)];
    });
  const open = Math.acos((BORE + 0.002) / 0.058),
    open2 = Math.acos((BORE + 0.01) / 0.066);
  const crankcase = shapeOf([...ringPts(0.066, open2, -Math.PI - open2), ...ringPts(0.058, -Math.PI - open, open)]);
  const web: P2[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = mixN(-Math.PI * 0.93, -Math.PI * 0.07, i / 40);
    web.push([0.045 * Math.cos(a), 0.045 * Math.sin(a)]);
  }
  for (let i = 0; i <= 20; i++) {
    const a = mixN(0.15, Math.PI - 0.15, i / 20);
    web.push([0.0165 * Math.cos(a), CRANK_R + 0.0165 * Math.sin(a) - 0.001]);
  }
  const rod = shapeOf([
    [-0.0085, 0.014],
    [-0.0055, 0.03],
    [-0.0045, ROD - 0.012],
    [-0.0065, ROD],
    [0.0065, ROD],
    [0.0045, ROD - 0.012],
    [0.0055, 0.03],
    [0.0085, 0.014],
  ]);
  const eye = (r0: number, r1: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, 0, Math.PI * 2, false);
    const h = new THREE.Path();
    h.absarc(0, 0, r0, 0, Math.PI * 2, true);
    s.holes.push(h);
    return s;
  };
  const halfRing = (r0: number, r1: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, 0, Math.PI, false);
    s.absarc(0, 0, r0, Math.PI, 0, true);
    return s;
  };
  const sprocket = (n: number, r: number) => {
    const p: P2[] = [];
    for (let i = 0; i < n * 8; i++) {
      const a = (i / (n * 8)) * Math.PI * 2;
      p.push([
        Math.cos(a) * (r - 0.0008 + 0.0016 * Math.cos(a * n)),
        Math.sin(a) * (r - 0.0008 + 0.0016 * Math.cos(a * n)),
      ]);
    }
    return ex(shapeOf(p), 0.003, 0.0004);
  };
  const piston: P2[] = [
    [0, CROWN],
    [BORE - 0.0016, CROWN],
    [BORE - 0.0006, CROWN - 0.0008],
    ...[0, 1, 2].flatMap((i): P2[] => {
      const y = CROWN - 0.004 - i * 0.0042;
      return [
        [BORE - 0.0006, y],
        [BORE - 0.0022, y],
        [BORE - 0.0022, y - 0.0016],
        [BORE - 0.0006, y - 0.0016],
      ];
    }),
    [BORE - 0.0005, CROWN - 0.018],
    [BORE - 0.0005, -0.016],
    [BORE - 0.004, -0.016],
    [BORE - 0.004, CROWN - 0.02],
    [0, CROWN - 0.02],
  ];
  const chain = beltLoop([
    [0, CRANK_Y, CHAIN_R],
    [...camAt(1), CHAIN_R * 2],
    [...camAt(-1), CHAIN_R * 2],
  ]);
  return {
    faces: [
      shapeOf(under(lowL, -1)),
      shapeOf(under(lowR, 1)),
      shapeOf(middle),
      shapeOf(wall),
      shapeOf(wall.map(([x, y]): P2 => [-x, y])),
      crankcase,
    ].map((s) => ({
      face: new THREE.ShapeGeometry(s, 48),
      body: ex(s, 0.0375),
    })),
    liner: grid(1, 48, (u, v) => [Math.cos(v * Math.PI) * BORE, mixN(0.004, -0.108, u), -Math.sin(v * Math.PI) * BORE]),
    roof: grid(24, 24, (u, v) => {
      const x = mixN(-BORE, BORE, u),
        z = -Math.sqrt(Math.max(0, BORE ** 2 - x * x)) * v;
      return [x, roof(x), z];
    }),
    ports: [-1, 1].map((k) => {
      const c = new THREE.CatmullRomCurve3(portLine(k).map((p) => new THREE.Vector3(...p)));
      return grid(30, 24, (u, v) => {
        const p = c.getPoint(u),
          d = c.getTangent(u),
          q = v * Math.PI;
        return [p.x - d.y * Math.cos(q) * PORT_R, p.y + d.x * Math.cos(q) * PORT_R, -Math.sin(q) * PORT_R];
      });
    }),
    fin: ex(halfRing(BORE + 0.007, 0.055), 0.0028)
      .rotateX(-Math.PI / 2)
      .translate(0, -0.0014, 0),
    fins: Array.from({ length: 8 }, (_, i) => -0.008 - i * 0.0105),
    piston: lathe(piston, true),
    pistonCut: [1, -1].map((k) => new THREE.ShapeGeometry(shapeOf(piston.map(([x, y]): P2 => [k * x, y])))),
    rings: [0, 1, 2].map((i) =>
      new THREE.TorusGeometry(BORE - 0.0011, 0.0008, 8, 72, Math.PI)
        .rotateX(-Math.PI / 2)
        .translate(0, CROWN - 0.0048 - i * 0.0042, 0),
    ),
    web: ex(shapeOf(web), 0.01, 0.0015),
    rod: ex(rod, 0.007, 0.0012).translate(0, 0, -0.0035),
    big: ex(eye(0.0105, 0.0165), 0.011, 0.001).translate(0, 0, -0.0055),
    small: ex(eye(0.0065, 0.0105), 0.011, 0.001).translate(0, ROD, -0.0055),
    valve: lathe([
      [0, 0],
      [0.0118, 0],
      [0.0125, 0.0012],
      [0.0095, 0.0032],
      [0.0045, 0.0065],
      [0.0024, 0.013],
      [0.0024, TAPPET - 0.003],
      [0, TAPPET - 0.003],
    ]),
    tappet: lathe([
      [0, 0],
      [0.0125, 0],
      [0.0125, -0.009],
      [0.0112, -0.009],
      [0.0112, -0.002],
      [0, -0.002],
    ]),
    guide: lathe([
      [0.0027, 0.03],
      [0.005, 0.03],
      [0.005, 0.045],
      [0.0027, 0.045],
    ]),
    cams: [1, -1].map((k) => ex(camShape(k), 0.013, 0.0006).translate(0, 0, -0.0065)),
    camGear: sprocket(CRANK_TEETH * 2, CHAIN_R * 2),
    crankGear: sprocket(CRANK_TEETH, CHAIN_R),
    chain,
    links: Math.round(chain.length / ((2 * Math.PI * CHAIN_R) / CRANK_TEETH)),
    plugBody: lathe([
      [0, 0.004],
      [0.0042, 0.004],
      [0.0042, 0.02],
      [0.0085, 0.021],
      [0.0085, 0.029],
      [0.006, 0.03],
      [0, 0.03],
    ]),
    plugWhite: lathe([
      [0, 0.03],
      [0.005, 0.03],
      [0.0046, 0.036],
      [0.005, 0.039],
      [0.0042, 0.042],
      [0.0044, 0.045],
      [0.003, 0.053],
      [0, 0.053],
    ]),
    gas: new THREE.CylinderGeometry(BORE - 0.0006, BORE - 0.0006, 1, 72, 1),
  };
};

const Spring: React.FC<{ y0: number; y1: number; mat: THREE.Material }> = ({ y0, y1, mat }) => {
  const g = useMemo(
    () =>
      limb(
        Array.from({ length: 89 }, (_, i): V3 => {
          const u = i / 88,
            a = u * Math.PI * 2 * 5.5;
          return [Math.cos(a) * 0.0082, mixN(y0, y1, u), Math.sin(a) * 0.0082];
        }),
        [0.0011, 0.0011],
        220,
        8,
      ),
    [y0, y1],
  );
  return <mesh geometry={g} material={mat} castShadow />;
};

const N_GAS = 130;
const GAS = [
  new THREE.Color("#4fb4ff"),
  new THREE.Color("#2f7dff"),
  new THREE.Color("#ff7a1c"),
  new THREE.Color("#8f8a86"),
];

/** the whole engine. cutColor = colour of the sawn faces, showGas = particles and flame in the cylinder */
export const Engine: React.FC<{ deg: number; cutColor?: string; showGas?: boolean }> = ({
  deg,
  cutColor = "#d8452f",
  showGas = true,
}) => {
  const g = useMemo(build, []),
    s = engineState(deg);
  const m = useMemo(() => {
    const S = (color: string, metalness: number, roughness: number) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide });
    return {
      cut: S(cutColor, 0, 0.6),
      cast: S("#aeb5bc", 0.55, 0.5),
      liner: S("#a3acb5", 0.6, 0.32),
      port: S("#70777e", 0.5, 0.55),
      piston: S("#d5dadf", 0.75, 0.3),
      ring: S("#4b5158", 0.9, 0.35),
      steel: S("#d6dce2", 0.75, 0.25),
      dark: S("#77818c", 0.6, 0.42),
      rod: S("#cdd4da", 0.6, 0.3),
      cam: S("#e6bd5c", 0.55, 0.32),
      spring: S("#5b9bd8", 0.6, 0.35),
      chain: S("#8a939c", 0.7, 0.35),
      white: S("#f2f0ea", 0, 0.25),
      mark: new THREE.MeshStandardMaterial({ color: "#ffb21a", emissive: "#ff9a10", emissiveIntensity: 0.6 }),
    };
  }, [cutColor]);
  const crank = -s.deg * RAD,
    a = (s.deg % 720) * RAD,
    pinX = CRANK_R * Math.sin(a),
    pinY = CRANK_Y + CRANK_R * Math.cos(a);
  const links = useMemo(
    () =>
      Array.from({ length: g.links }, (_, i): It => {
        // the loop is stored counter-clockwise, the engine turns clockwise
        const [x, y, d] = onLoop(g.chain.points, i / g.links - (s.deg * RAD * CHAIN_R) / g.chain.length);
        return { p: [x, y, -0.0535], r: [0, 0, d], s: i % 2 ? [0.0066, 0.0036, 0.0042] : [0.0066, 0.0028, 0.0026] };
      }),
    [g, s.deg],
  );
  /* gas: every particle has a fixed place in the cylinder and comes in / leaves through the ports at its own moment */
  const c = ((s.deg % 720) + 720) % 720;
  const gas = useMemo(() => {
    const o: It[] = [],
      h = s.crown,
      roof = 0.0055;
    const port = (k: number) => new THREE.CatmullRomCurve3(portLine(k).map((p) => new THREE.Vector3(...p)));
    const P = [port(-1), port(1)];
    for (let i = 0; i < N_GAS; i++) {
      const q = rnd(i) * 6.283 + c * 0.004 * (0.5 + rnd(i + 7)),
        r = Math.sqrt(rnd(i + 200)) * (BORE - 0.003),
        inside: V3 = [Math.cos(q) * r, mixN(h + 0.0015, roof, rnd(i + 400)), Math.sin(q) * r],
        travel = (k: number, u: number): V3 => {
          // u 0..1: outer end of the port -> past the valve head -> own place
          if (u < 0.6) {
            const v = P[k > 0 ? 1 : 0].getPoint(1 - u / 0.6),
              w = 0.0065;
            return [v.x, v.y + (rnd(i + 31) - 0.5) * w * 1.6, (rnd(i + 57) - 0.5) * w * 2];
          }
          const v = u / 0.4 - 1.5,
            e = v * v * (3 - 2 * v),
            side = k * (SEAT_X + (i % 2 ? 0.0125 : -0.0125));
          return [
            mixN(side, inside[0], e),
            mixN(SEAT_Y - 0.002, inside[1], e),
            mixN((rnd(i + 57) - 0.5) * 0.013, inside[2], e),
          ];
        };
      let p: V3 | null = inside,
        size = 0.00115;
      if (c < 235) {
        const u = (c - 8 - 185 * rnd(i + 90)) / 45;
        p = u <= 0 ? null : u < 1 ? travel(1, u) : inside;
      } else if (c > 495) {
        const u = (c - 500 - 165 * rnd(i + 90)) / 50;
        p = u >= 1 ? null : u > 0 ? travel(-1, 1 - u) : inside;
      }
      if (c > 345 && c < 495) size *= 1 + 0.9 * s.heat;
      if (p) o.push({ p, s: size });
    }
    return o;
  }, [c, s.crown, s.heat]);
  const glow = s.stroke === 1 ? sm(c, 200, 345) : 0,
    tone = c < 345 ? GAS[0].clone().lerp(GAS[1], glow) : GAS[2].clone().lerp(GAS[3], sm(c, 470, 570)),
    height = 0.006 - s.crown;
  return (
    <group>
      {/* sawn metal: coloured front face, grey body behind it */}
      {g.faces.map((f, i) => (
        <group key={i}>
          <mesh geometry={f.face} material={m.cut} receiveShadow />
          <mesh geometry={f.body} material={m.cast} position={[0, 0, -0.0378]} castShadow receiveShadow />
        </group>
      ))}
      <mesh geometry={g.liner} material={m.liner} receiveShadow />
      <mesh geometry={g.roof} material={m.port} />
      {g.ports.map((q, i) => (
        <mesh key={i} geometry={q} material={m.port} receiveShadow />
      ))}
      {g.fins.map((y) => (
        <group key={y}>
          <mesh geometry={g.fin} position={[0, y, 0]} material={m.cast} castShadow receiveShadow />
          {[-1, 1].map((k) => (
            <mesh key={k} position={[k * 0.046, y, 0.0002]} material={m.cut}>
              <planeGeometry args={[0.018, 0.0028]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* back walls */}
      <mesh position={[0, CRANK_Y, -0.0385]} rotation={[Math.PI / 2, 0, 0]} material={m.port} receiveShadow>
        <cylinderGeometry args={[0.066, 0.066, 0.002, 90]} />
      </mesh>

      {/* crank: only the back web is drawn, so the rod can be seen */}
      <group position={[0, CRANK_Y, 0]} rotation={[0, 0, crank]}>
        <mesh geometry={g.web} material={m.dark} position={[0, 0, -0.022]} castShadow receiveShadow />
        <mesh position={[0, 0, -0.03]} rotation={[Math.PI / 2, 0, 0]} material={m.steel}>
          <cylinderGeometry args={[0.0095, 0.0095, 0.06, 40]} />
        </mesh>
        <mesh position={[0, CRANK_R, -0.002]} rotation={[Math.PI / 2, 0, 0]} material={m.steel} castShadow>
          <cylinderGeometry args={[0.0105, 0.0105, 0.022, 48]} />
        </mesh>
        <mesh position={[0, 0, 0.0005]} material={m.mark}>
          <circleGeometry args={[0.003, 24]} />
        </mesh>
        <mesh geometry={g.crankGear} material={m.cam} position={[0, 0, -0.055]} />
      </group>
      <group position={[pinX, pinY, 0]} rotation={[0, 0, Math.atan2(pinX, s.pin - pinY)]}>
        <mesh geometry={g.rod} material={m.rod} castShadow receiveShadow />
        <mesh geometry={g.big} material={m.rod} castShadow />
        <mesh geometry={g.small} material={m.rod} castShadow />
      </group>
      {/* piston cut open like the cylinder, so the pin and the rod stay visible */}
      <group position={[0, s.pin, 0]}>
        <mesh geometry={g.piston} material={m.piston} castShadow receiveShadow />
        {g.pistonCut.map((q, i) => (
          <mesh key={i} geometry={q} material={m.cut} receiveShadow />
        ))}
        {g.rings.map((q, i) => (
          <mesh key={i} geometry={q} material={m.ring} />
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.008]} material={m.steel} castShadow>
          <cylinderGeometry args={[0.0065, 0.0065, 0.03, 36]} />
        </mesh>
      </group>

      {/* valves, springs, followers and cams */}
      {[1, -1].map((k) => {
        const lift = k > 0 ? s.intake : s.exhaust,
          [x, y] = along(k, 0),
          [cx, cy] = camAt(k);
        return (
          <React.Fragment key={k}>
            <group position={[x, y, 0]} rotation={[0, 0, -k * TILT]}>
              <mesh geometry={g.guide} material={m.cam} />
              <mesh position={[0, POCKET_D + 0.012, 0]} material={m.port} receiveShadow>
                <cylinderGeometry args={[POCKET_R, POCKET_R, 0.024, 40, 1, true, Math.PI / 2, Math.PI]} />
              </mesh>
              <group position={[0, -lift, 0]}>
                <mesh geometry={g.valve} material={m.steel} castShadow />
                <mesh geometry={g.tappet} material={m.steel} position={[0, TAPPET, 0]} castShadow />
              </group>
              <Spring y0={POCKET_D + 0.001} y1={TAPPET - 0.0035 - lift} mat={m.spring} />
            </group>
            <group position={[cx, cy, 0]} rotation={[0, 0, crank / 2]}>
              <mesh geometry={g.cams[k > 0 ? 0 : 1]} material={m.cam} castShadow receiveShadow />
              <mesh position={[0, 0, -0.022]} rotation={[Math.PI / 2, 0, 0]} material={m.steel} castShadow>
                <cylinderGeometry args={[0.0085, 0.0085, 0.066, 40]} />
              </mesh>
              <mesh geometry={g.camGear} material={m.cam} position={[0, 0, -0.055]} castShadow />
              <mesh position={[0, 0.0045, 0.0115]} material={m.mark}>
                <circleGeometry args={[0.0018, 20]} />
              </mesh>
            </group>
          </React.Fragment>
        );
      })}
      <Inst items={links} max={links.length}>
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={m.chain} attach="material" />
      </Inst>

      {/* spark plug, comes in from the front between the valves */}
      <group position={[0, 0.0068, 0.004]} rotation={[0.42, 0, 0]}>
        <mesh geometry={g.plugBody} material={m.steel} castShadow />
        <mesh geometry={g.plugWhite} material={m.white} castShadow />
        <mesh position={[0, 0.0025, 0]} material={m.steel}>
          <cylinderGeometry args={[0.0009, 0.0009, 0.004, 12]} />
        </mesh>
        <mesh position={[0, 0.056, 0]} material={m.steel}>
          <cylinderGeometry args={[0.0022, 0.0022, 0.007, 16]} />
        </mesh>
        {s.spark > 0.01 && (
          <mesh position={[0, -0.0006, 0]} scale={0.6 + 0.5 * s.spark}>
            <sphereGeometry args={[0.0022, 16, 12]} />
            <meshBasicMaterial color={[6 * s.spark, 7 * s.spark, 11 * s.spark]} toneMapped={false} />
          </mesh>
        )}
      </group>
      {showGas && (
        <>
          <mesh geometry={g.gas} position={[0, s.crown + height / 2, 0]} scale={[1, height, 1]} renderOrder={2}>
            <meshBasicMaterial
              color={tone.clone().multiplyScalar(1 + 1.6 * s.heat)}
              transparent
              opacity={c01(0.1 + 0.22 * glow + 0.5 * s.heat)}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <Inst items={gas} max={N_GAS}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshBasicMaterial color={tone.clone().multiplyScalar(1.15 + 1.8 * s.heat)} toneMapped={false} />
          </Inst>
          {s.heat > 0.01 && (
            <pointLight position={[0, s.crown * 0.5, 0.012]} color="#ff8a30" intensity={0.02 * s.heat} distance={0.2} />
          )}
        </>
      )}
    </group>
  );
};
