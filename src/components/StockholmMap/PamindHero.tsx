import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import {
  addBuilding,
  Builder,
  CityBuilding,
  Hero,
  hash,
  normalizePolygon
} from "./cityGeometry";
import { useBuildingMaterial } from "./buildingMaterial";
import { Look } from "./CameraRig";
import { Nav } from "./nav";
import {
  anims,
  HeroAnim,
  HeroPin,
  spring,
  targetAt,
  TimelineConfig,
  windowLook
} from "./heroShared";
import {
  along,
  Crane,
  craneRig,
  fillInstances,
  InstanceList,
  pathOf,
  ringArea,
  scaffoldAround,
  setCrane,
  Truck,
  TruckKind,
  XZ
} from "./construction";
import { FONTS } from "./heroLetters";

/*
 * Påmind, exaggerated (Kevin's sketch, after the Silicon Valley logo): the block turns into a
 * giant P. It stands on Påmind's long wall along the street, its stem running north from the
 * corner and its bowl reaching east into the block next door (taken in; the rest of that block
 * stays). Cream walls with a grid of windows, glass ribbons round the bowl, the counter an open
 * courtyard, a pink roof inside a raised ledge. "Påmind" runs down a tall billboard mounted flat on
 * the stem's street wall at its front end, letter under letter.
 *
 * Arriving plays the construction: trucks and cranes, the old blocks down floor by floor, the P up
 * on one floor clock inside one scaffold, the pink roof and its ledge popping on, the scaffold off,
 * the billboard unrolling down the wall and its letters popping in from the top. Owns the "Påmind" folder.
 */

const WORD = "Påmind";

// Steps along the build progress p.
const CRANE_UP = 0.05;
const DEMO_FROM = 0.02;
const DEMO_TO = 0.1;
const GROW_FROM = 0.1;
const GROW_TO = 0.55;
const ROOF_AT = 0.57;
const SCAFFOLD_DOWN_FROM = 0.6;
const SCAFFOLD_DOWN_TO = 0.72;
const SIGN_AT = 0.7;
const LETTERS_FROM = 0.74;
const LETTERS_TO = 0.86;
const CRANE_DOWN_FROM = 0.78;
const CRANE_DOWN_TO = 0.86;
const TRUCKS_OUT = 0.8;
const ROAD_Y = 1.0;
// spring slots
const PIN = 0;
const ROOF = 1;
const SIGN = 2;
const LETTER = 3;
// the calculator: in the yard beside the stem, popping up once the cranes are gone
const CALC = LETTER + 8;
const CALC_AT = 0.88;

/*
 * The site, in map meters (x east, y north): trucks park on the street along the P's stem, on the
 * one north of the block and on the one east of it, each with the way in (they leave the way they
 * came). Spots are x, y, heading (° from east).
 */
const WEST_IN = [
  [357, 21],
  [366, -32],
  [369, -60]
];
const NORTH_IN = [
  [316, -64],
  [329, -58],
  [335, -57]
];
const EAST_IN = [
  [452, 21],
  [458, -39],
  [459, -47]
];
const back = (pts: number[][]) => [...pts].reverse();
const SITES: { kind: TruckKind; at: number[]; in: number[][] }[] = [
  { kind: "mixer", at: [374.3, -112, -84], in: WEST_IN },
  { kind: "flatbed", at: [371.6, -86, -84], in: WEST_IN },
  { kind: "dump", at: [400, -51.8, 4.6], in: NORTH_IN },
  { kind: "flatbed", at: [424, -49.8, 4.6], in: NORTH_IN },
  { kind: "mixer", at: [463.6, -100, -85], in: EAST_IN }
];

const usePamindControls = () =>
  useControls("Påmind", {
    buildTime: {
      value: 3.4,
      min: 0.5,
      max: 15,
      step: 0.1,
      label: "build (s)"
    },
    steps: {
      value: 10,
      min: 0,
      max: 30,
      step: 1,
      label: "steps per second (0 smooth)"
    },
    Building: folder(
      {
        height: { value: 57, min: 20, max: 100, step: 1, label: "height (m)" },
        stem: {
          value: 20,
          min: 8,
          max: 40,
          step: 0.5,
          label: "stem width (m)"
        },
        bowl: {
          value: 42,
          min: 20,
          max: 70,
          step: 0.5,
          label: "bowl height (m)"
        },
        width: { value: 48, min: 30, max: 80, step: 0.5, label: "width (m)" },
        stroke: {
          value: 13,
          min: 5,
          max: 25,
          step: 0.5,
          label: "bowl stroke (m)"
        },
        roof: { value: "#FD968F", label: "roof" },
        ledge: { value: "#EFE6D6", label: "roof ledge" },
        ledgeHeight: {
          value: 1.6,
          min: 0.2,
          max: 5,
          step: 0.1,
          label: "ledge height (m)"
        },
        ledgeWidth: {
          value: 1.2,
          min: 0.3,
          max: 4,
          step: 0.1,
          label: "ledge width (m)"
        },
        walls: { value: "#EFE6D6", label: "walls" },
        glass: { value: "#8FA6B4", label: "windows" },
        lit: { value: "#FFE3A3", label: "lit windows" },
        litShare: {
          value: 0.12,
          min: 0,
          max: 1,
          step: 0.01,
          label: "lit share"
        },
        bay: {
          value: 3.2,
          min: 2,
          max: 10,
          step: 0.1,
          label: "window bay (m)"
        }
      },
      { collapsed: true }
    ),
    Sign: folder(
      {
        sign: { value: true, label: "billboard" },
        signAt: {
          value: 11,
          min: 2,
          max: 60,
          step: 0.5,
          label: "from the front (m)"
        },
        signWidth: {
          value: 20,
          min: 4,
          max: 30,
          step: 0.5,
          label: "width (m)"
        },
        signBase: {
          value: 6,
          min: 0,
          max: 30,
          step: 0.5,
          label: "starts at (m)"
        },
        signTop: {
          value: 3,
          min: 0,
          max: 20,
          step: 0.5,
          label: "under the roof (m)"
        },
        signColor: { value: "#2A2326", label: "panel" },
        signFrame: { value: "#FD968F", label: "frame" },
        letterColor: { value: "#FFFFFF", label: "letters" },
        // the wall is seen at a slant from the Påmind stop: wider letters read as normal there
        stretch: {
          value: 1.8,
          min: 1,
          max: 3,
          step: 0.05,
          label: "letters wider along the wall"
        },
        letterDepth: {
          value: 0.6,
          min: 0.2,
          max: 4,
          step: 0.1,
          label: "raised (m)"
        }
      },
      { collapsed: true }
    ),
    Calculator: folder(
      {
        calculator: { value: true, label: "giant calculator" },
        calcHeight: {
          value: 52,
          min: 10,
          max: 80,
          step: 1,
          label: "height (m)"
        },
        calcBody: { value: "#30353C", label: "body" },
        calcKeys: { value: "#ECEDEF", label: "keys" },
        calcAccent: { value: "#FD968F", label: "operator keys" },
        calcScreen: { value: "#BFD9B4", label: "screen" }
      },
      { collapsed: true }
    ),
    Construction: folder(
      {
        downTime: {
          value: 1.5,
          min: 0.3,
          max: 15,
          step: 0.1,
          label: "take down (s)"
        },
        scaffold: true,
        scaffoldSteel: { value: "#C9CED3", label: "scaffold" },
        boards: { value: "#D99A4E", label: "boards" },
        cranes: true,
        craneColor: { value: "#F2B705", label: "cranes" },
        trucks: true,
        truckColor: { value: "#F2B705", label: "trucks" }
      },
      { collapsed: true }
    )
  });

type UV = [number, number];

/*
 * The P's frame, in map meters: it stands on the building's longest wall (Påmind's, along the
 * street), u to the right of it and v up it, from its south end.
 */
interface Frame {
  ox: number;
  oy: number;
  U: UV;
  V: UV;
  L: number;
}
const frameOf = (b: CityBuilding): Frame => {
  const ring = normalizePolygon(b.r).outer;
  let best = 0;
  let a = ring[0];
  let c = ring[1];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const len = p.distanceTo(q);
    if (len > best) {
      best = len;
      a = p;
      c = q;
    }
  }
  const [s, n] = a.y < c.y ? [a, c] : [c, a];
  const V: UV = [(n.x - s.x) / best, (n.y - s.y) / best];
  return { ox: s.x, oy: s.y, U: [V[1], -V[0]], V, L: best };
};
const toMap = (f: Frame, u: number, v: number): UV => [
  f.ox + u * f.U[0] + v * f.V[0],
  f.oy + u * f.U[1] + v * f.V[1]
];
const toUV = (f: Frame, x: number, y: number): UV => [
  (x - f.ox) * f.U[0] + (y - f.oy) * f.U[1],
  (x - f.ox) * f.V[0] + (y - f.oy) * f.V[1]
];

// Keep the part of a polygon where g(p) >= 0 (g linear): Sutherland-Hodgman against one line.
const clip = (poly: UV[], g: (p: UV) => number): UV[] => {
  const out: UV[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ga = g(a);
    const gb = g(b);
    if (ga >= 0) out.push(a);
    if (ga >= 0 !== gb >= 0) {
      const t = ga / (ga - gb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
};

/*
 * The P in its frame: the stem (L long, S wide) and the bowl at its top (Hb tall, W out to the
 * far side, round at the end, a stroke k thick round the counter). Offset by `off` (the roof sits
 * that far in from the walls). Each edge is flagged when it is part of a curve.
 */
interface PDims {
  L: number;
  S: number;
  Hb: number;
  W: number;
  k: number;
}
interface PShape {
  outer: UV[];
  outerCurve: boolean[];
  hole: UV[];
  holeCurve: boolean[];
}
const pShape = ({ L, S, Hb, W, k }: PDims, off: number): PShape => {
  const R = Hb / 2;
  const uc = W - R;
  const vc = L - R;
  const r = R - k;
  const outer: UV[] = [
    [off, off],
    [S - off, off],
    [S - off, L - Hb + off]
  ];
  const outerCurve = [false, false, false];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / n;
    outer.push([uc + (R - off) * Math.cos(a), vc + (R - off) * Math.sin(a)]);
    outerCurve.push(i < n);
  }
  outer.push([off, L - off]);
  outerCurve.push(false);
  const hole: UV[] = [
    [S - off, vc + r + off],
    [S - off, vc - r - off]
  ];
  const holeCurve = [false, false];
  const m = 16;
  for (let i = 0; i <= m; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / m;
    hole.push([uc + (r + off) * Math.cos(a), vc + (r + off) * Math.sin(a)]);
    holeCurve.push(i < m);
  }
  return { outer, outerCurve, hole, holeCurve };
};

// The P stood up as a prism of height 1 on y = 0, in the frame's local space (u, up, -v).
const prismOf = (s: PShape) => {
  const shape = new THREE.Shape(
    s.outer.map(([u, v]) => new THREE.Vector2(u, v))
  );
  shape.holes = [
    new THREE.Path(s.hole.map(([u, v]) => new THREE.Vector2(u, v)))
  ];
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 1
  });
  g.rotateX(-Math.PI / 2);
  return g;
};

// The ledge round the roof: a lip w wide along the P's edge and round its courtyard, 1 high.
const ledgeOf = (d: PDims, w: number) => {
  const a = pShape(d, 0);
  const b = pShape(d, w);
  const v2 = (pts: UV[]) => pts.map(([u, v]) => new THREE.Vector2(u, v));
  const rim = new THREE.Shape(v2(a.outer));
  rim.holes = [new THREE.Path(v2(b.outer))];
  const court = new THREE.Shape(v2(b.hole));
  court.holes = [new THREE.Path(v2(a.hole))];
  const g = new THREE.ExtrudeGeometry([rim, court], {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 1
  });
  g.rotateX(-Math.PI / 2);
  return g;
};

// Windows floor by floor (one floor clock shows them): a grid on the straight walls, glass
// ribbons round the curves, on the outside and round the courtyard. Color 0 glass, 1 lit.
const pWindows = (
  s: PShape,
  floors: number,
  fh: number,
  bay: number,
  litShare: number
) => {
  const list = new InstanceList();
  const rings = [
    { pts: s.outer, curve: s.outerCurve, flip: 1 },
    { pts: s.hole, curve: s.holeCurve, flip: -1 }
  ];
  let n = 0;
  for (let k = 0; k < floors; k++) {
    const y = (k + 0.55) * fh;
    for (const { pts, curve, flip } of rings) {
      const ring: XZ[] = pts.map(([u, v]) => [u, -v]);
      const sign = (Math.sign(ringArea(ring)) || 1) * flip;
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i];
        const [bx, bz] = ring[(i + 1) % ring.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 1) continue;
        const nx = (sign * (bz - az)) / len;
        const nz = (-sign * (bx - ax)) / len;
        const yaw = Math.atan2(-(bz - az), bx - ax);
        const round = curve[i];
        const cols = round ? 1 : Math.max(1, Math.round(len / bay));
        for (let j = 0; j < cols; j++) {
          const t = (j + 0.5) / cols;
          const x = ax + (bx - ax) * t + nx * 0.05;
          const z = az + (bz - az) * t + nz * 0.05;
          const lit = hash(n++, 53) < litShare ? 1 : 0;
          list.add(
            x,
            y,
            z,
            round ? len : (len / cols) * 0.62,
            fh * (round ? 0.62 : 0.55),
            0.4,
            lit,
            yaw
          );
        }
      }
    }
    list.level();
  }
  return list.done();
};

// One mesh per letter of the sign, centered on its own middle (1 unit = 1 em, 1 deep along +z).
const signLetters = (text: string) =>
  [...text].map(ch => {
    const g = new THREE.ExtrudeGeometry(FONTS.black.generateShapes(ch, 1), {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 6
    });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);
    return { geometry: g, w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y };
  });

const frac = (a: number, b: number, x: number) =>
  THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);

export const PamindHero = ({
  hero,
  stop,
  building,
  buildings,
  palette,
  look,
  timeline,
  navRef
}: {
  hero: Hero;
  stop: number;
  building: CityBuilding;
  // the city's buildings, for the block it takes in
  buildings: CityBuilding[];
  palette: string[];
  look: Look;
  timeline: TimelineConfig;
  navRef: React.RefObject<Nav>;
}) => {
  const c = usePamindControls();
  // the plain city buildings, shown until they come down
  const oldMat = useBuildingMaterial(palette, windowLook(look), hero.color);
  React.useEffect(() => {
    oldMat.userData.uniforms.uUseOverride.value = 0;
  }, [oldMat]);
  const mats = React.useMemo(
    () => ({
      walls: new THREE.MeshLambertMaterial({ flatShading: true }),
      deck: new THREE.MeshLambertMaterial({ color: "#A3A7AC" }),
      ledge: new THREE.MeshLambertMaterial({ flatShading: true }),
      roof: new THREE.MeshLambertMaterial(),
      windows: new THREE.MeshLambertMaterial(),
      panel: new THREE.MeshLambertMaterial({ flatShading: true }),
      frame: new THREE.MeshLambertMaterial({ flatShading: true }),
      letters: new THREE.MeshLambertMaterial({ emissiveIntensity: 0.25 })
    }),
    []
  );
  React.useEffect(() => {
    mats.walls.color.set(c.walls);
    mats.ledge.color.set(c.ledge);
    mats.roof.color.set(c.roof);
    mats.panel.color.set(c.signColor);
    mats.frame.color.set(c.signFrame);
    mats.letters.color.set(c.letterColor);
    mats.letters.emissive.set(c.letterColor);
  }, [mats, c.walls, c.ledge, c.roof, c.signColor, c.signFrame, c.letterColor]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  const fh = look.floorHeight;
  const floors = Math.max(3, Math.round(c.height / fh));
  const H = floors * fh;
  const annexIdx = hero.annexes[0]?.building;
  const annex = annexIdx !== undefined ? buildings[annexIdx] : null;
  const oldTop = Math.max(building.h, annex?.h ?? 0, 3);

  const fr = React.useMemo(() => frameOf(building), [building]);
  const dims = React.useMemo<PDims>(() => {
    const L = fr.L;
    const Hb = Math.min(c.bowl, L - 10);
    const S = Math.min(c.stem, c.width - Hb / 2 - 2);
    const W = Math.max(c.width, S + Hb / 2 + 2);
    return { L, S, Hb, W, k: Math.min(c.stroke, Hb / 2 - 3) };
  }, [fr, c.stem, c.bowl, c.width, c.stroke]);
  const shape = React.useMemo(() => pShape(dims, 0), [dims]);
  const ledgeW = Math.min(c.ledgeWidth, dims.k / 3);
  const geo = React.useMemo(
    () => ({
      body: prismOf(shape),
      roof: prismOf(pShape(dims, ledgeW / 2)),
      ledge: ledgeOf(dims, ledgeW),
      unit: new THREE.BoxGeometry(1, 1, 1)
    }),
    [shape, dims, ledgeW]
  );
  React.useEffect(
    () => () => Object.values(geo).forEach(g => g.dispose()),
    [geo]
  );
  const rot = Math.atan2(fr.U[1], fr.U[0]);

  const windows = React.useMemo(
    () => pWindows(shape, floors, fh, c.bay, c.litShare),
    [shape, floors, fh, c.bay, c.litShare]
  );

  /*
   * The block it takes in: the part under the P and round it comes down with the old Påmind,
   * the rest stays (east of the P, and south of the yard beside its stem), drawn the way the
   * city draws it. Before the work starts the whole block shows as the city has it.
   */
  const pieces = React.useMemo(() => {
    if (!annex || annexIdx === undefined) return null;
    const u0 = -3;
    const u1 = dims.W + 5;
    const v0 = -3;
    const v1 = dims.L + 8;
    const ring = normalizePolygon(annex.r).outer.map(p => toUV(fr, p.x, p.y));
    const mid = clip(
      clip(ring, p => p[0] - u0),
      p => u1 - p[0]
    );
    const kept = [
      clip(ring, p => p[0] - u1),
      clip(ring, p => u0 - p[0]),
      clip(mid, p => v0 - p[1]),
      clip(mid, p => p[1] - v1)
    ];
    const taken = clip(
      clip(mid, p => p[1] - v0),
      p => v1 - p[1]
    );
    const build = (rings: UV[][]) => {
      const g = new Builder();
      for (const r of rings) {
        if (r.length < 3 || Math.abs(ringArea(r)) < 20) continue;
        const flat = r.flatMap(([u, v]) =>
          toMap(fr, u, v).map(m => Math.round(m * 10))
        );
        addBuilding(
          g,
          { h: annex.h, mh: annex.mh, r: [flat], c: annex.c, rc: annex.rc },
          annexIdx
        );
      }
      return g.geometry();
    };
    return { kept: build(kept), taken: build([taken]) };
  }, [annex, annexIdx, fr, dims]);
  React.useEffect(
    () => () => {
      pieces?.kept.dispose();
      pieces?.taken.dispose();
    },
    [pieces]
  );

  // one scaffold round the P
  const lift = fh / 2;
  const scaffold = React.useMemo(
    () =>
      scaffoldAround(
        [
          {
            ring: shape.outer.map(([u, v]) => {
              const [x, y] = toMap(fr, u, v);
              return [x, -y] as XZ;
            }),
            top: H
          }
        ],
        lift,
        1.6,
        3,
        4
      ),
    [shape, fr, H, lift]
  );

  // cranes: one in the yard beside the stem, one in the P's courtyard
  /*
   * The giant calculator in the yard beside the stem, leaning back a little and turned to the
   * camera: a dark body, a green screen showing what you saved, a solar strip, and four columns of
   * chunky keys (the operators in pink). Tall enough to show over the block in front of the yard.
   */
  const calc = React.useMemo(() => {
    const h = c.calcHeight;
    const w = h * 0.56;
    const d = h * 0.14;
    const keys: { x: number; y: number; w: number; h: number; op: boolean }[] =
      [];
    const px = (w * 0.84) / 4;
    const py = (h * 0.56) / 5;
    for (let r = 0; r < 5; r++)
      for (let k = 0; k < 4; k++)
        keys.push({
          x: -w * 0.42 + px * (k + 0.5),
          y: h * 0.62 - py * (r + 0.5),
          w: px * 0.76,
          h: py * 0.7,
          op: k === 3 || r === 0
        });
    return {
      h,
      w,
      d,
      u: (dims.S + dims.W + 5) / 2,
      v: Math.min((dims.L - dims.Hb) * 0.38, 12),
      keys
    };
  }, [c.calcHeight, dims]);
  const calcDigits = React.useMemo(() => {
    const g = new THREE.ExtrudeGeometry(
      FONTS.black.generateShapes("+2450", 1),
      { depth: 1, bevelEnabled: false, curveSegments: 5 }
    );
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    // right-aligned, centered in height
    g.translate(-bb.max.x, -(bb.min.y + bb.max.y) / 2, 0);
    return { geometry: g, h: bb.max.y - bb.min.y };
  }, []);
  React.useEffect(() => () => calcDigits.geometry.dispose(), [calcDigits]);
  const calcRef = React.useRef<THREE.Group>(null);

  const cranesAt = React.useMemo(() => {
    const { L, S, Hb, W, k } = dims;
    const R = Hb / 2;
    const yard = toMap(fr, (S + W) / 2 + 3, (L - Hb) / 2);
    const court = toMap(fr, (S + W - R + (R - k)) / 2, L - R);
    return [yard, court].map(([x, y]) => [x, -y] as XZ);
  }, [dims, fr]);
  const paths = React.useMemo(
    () =>
      SITES.map(s => ({
        in: pathOf([...s.in, [s.at[0], s.at[1]]]),
        out: pathOf([[s.at[0], s.at[1]], ...back(s.in)])
      })),
    []
  );
  const cranes = React.useMemo(() => [craneRig(), craneRig()], []);

  // ---- the blade sign off the stem's front corner, the letters one under the other
  const letters = React.useMemo(() => signLetters(WORD), []);
  React.useEffect(
    () => () => letters.forEach(l => l.geometry.dispose()),
    [letters]
  );
  const sign = React.useMemo(() => {
    const y1 = H - c.signTop;
    const y0 = Math.min(c.signBase, y1 - 12);
    const w = c.signWidth;
    const t = 0.6;
    const margin = 1.2;
    const cell = (y1 - y0 - 2 * margin) / letters.length;
    const em = Math.min(
      (cell * 0.84) / Math.max(...letters.map(l => l.h)),
      (w * 0.8) / (c.stretch * Math.max(...letters.map(l => l.w)))
    );
    return {
      h: y1 - y0,
      y1,
      w,
      t,
      em,
      v: THREE.MathUtils.clamp(c.signAt, w / 2 + 0.5, dims.L - w / 2),
      at: letters.map((_, i) => -margin - cell * (i + 0.5))
    };
  }, [
    c.signBase,
    c.signTop,
    c.signWidth,
    c.signAt,
    c.stretch,
    H,
    letters,
    dims
  ]);

  const oldRef = React.useRef<THREE.Mesh>(null);
  const annexRef = React.useRef<THREE.Mesh>(null);
  const takenRef = React.useRef<THREE.Mesh>(null);
  const keptRef = React.useRef<THREE.Mesh>(null);
  const bodyRef = React.useRef<THREE.Mesh>(null);
  const capRef = React.useRef<THREE.Group>(null);
  const roofRef = React.useRef<THREE.Group>(null);
  const signRef = React.useRef<THREE.Group>(null);
  const letterRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const winRef = React.useRef<THREE.InstancedMesh>(null);
  const scafRef = React.useRef<THREE.InstancedMesh>(null);
  const pinRef = React.useRef<THREE.Group>(null);
  const truckRefs = React.useRef<(THREE.Group | null)[]>([]);
  const mixerRefs = React.useRef<(THREE.Group | null)[]>([]);
  React.useLayoutEffect(
    () =>
      fillInstances(winRef.current, windows, [
        new THREE.Color(c.glass),
        new THREE.Color(c.lit)
      ]),
    [windows, c.glass, c.lit]
  );
  React.useLayoutEffect(
    () =>
      fillInstances(scafRef.current, scaffold, [
        new THREE.Color(c.scaffoldSteel),
        new THREE.Color(c.boards)
      ]),
    [scaffold, c.scaffoldSteel, c.boards]
  );

  const anim = React.useMemo<HeroAnim>(() => {
    const x = new Float32Array(LETTER + 16);
    x[PIN] = 1;
    return { p: 0, x, v: new Float32Array(LETTER + 16), top: oldTop, pin: 1 };
  }, [oldTop]);
  React.useEffect(() => {
    anims.set(hero, anim);
    return () => {
      anims.delete(hero);
    };
  }, [hero, anim]);
  const st = React.useMemo(() => ({ acc: 0, tmp: [0, 0, 0] }), []);

  const build = (p: number, dt: number) => {
    const x = anim.x;
    const v = anim.v;
    const pop = (slot: number, on: boolean) => {
      spring(x, v, slot, on ? 1 : 0, dt, Math.PI * 5, 0.52);
      return Math.max(x[slot], 0);
    };

    // the old Påmind and the part of the block next door under the P come down floor by floor
    const oldFloors = Math.max(1, Math.round(oldTop / fh));
    const demo = frac(DEMO_FROM, DEMO_TO, p);
    const keep = demo >= 1 ? 0 : 1 - Math.floor(demo * oldFloors) / oldFloors;
    const working = p >= DEMO_FROM;
    if (oldRef.current) {
      oldRef.current.visible = keep > 0;
      oldRef.current.scale.y = Math.max(keep, 0.001);
    }
    if (annexRef.current) annexRef.current.visible = !working || !pieces;
    if (keptRef.current) keptRef.current.visible = working;
    if (takenRef.current) {
      takenRef.current.visible = working && keep > 0;
      takenRef.current.scale.y = Math.max(keep, 0.001);
    }

    // the P on one floor clock, a concrete deck riding on top, the pink roof and ledge popping on
    // at the end
    const F =
      p < GROW_FROM ? 0 : Math.ceil(frac(GROW_FROM, GROW_TO, p) * floors);
    const top = F * fh;
    if (bodyRef.current) {
      bodyRef.current.visible = F > 0;
      bodyRef.current.scale.y = Math.max(top, 0.001);
    }
    if (capRef.current) {
      capRef.current.visible = F > 0;
      capRef.current.position.y = top;
    }
    if (winRef.current) winRef.current.count = windows.cum[Math.min(F, floors)];
    const rk = pop(ROOF, p >= ROOF_AT);
    if (roofRef.current) {
      roofRef.current.visible = rk > 0.001;
      roofRef.current.scale.y = Math.max(rk, 0.001);
    }

    // one scaffold round it, up with the floors, off once the roof is on
    let levels = 0;
    if (c.scaffold && p >= GROW_FROM) {
      if (p < SCAFFOLD_DOWN_FROM) levels = Math.ceil((top + 1) / lift) + 1;
      else
        levels = Math.ceil(
          (1 - frac(SCAFFOLD_DOWN_FROM, SCAFFOLD_DOWN_TO, p)) * scaffold.levels
        );
    }
    levels = Math.min(levels, scaffold.levels);
    if (scafRef.current) scafRef.current.count = scaffold.cum[levels];

    // the billboard unrolls down the wall, then its letters pop in from the top
    const sk = pop(SIGN, c.sign && p >= SIGN_AT);
    if (signRef.current) {
      signRef.current.visible = sk > 0.001;
      signRef.current.scale.set(1, Math.max(sk, 0.001), 1);
    }
    const n = letters.length;
    for (let i = 0; i < n; i++) {
      const at =
        LETTERS_FROM + ((LETTERS_TO - LETTERS_FROM) * i) / Math.max(n - 1, 1);
      const k = pop(LETTER + i, c.sign && p >= at);
      const m = letterRefs.current[i];
      if (!m) continue;
      m.visible = k > 0.001;
      m.scale.set(
        sign.em * c.stretch * k,
        sign.em * k,
        c.letterDepth * Math.max(k, 0.001)
      );
    }

    // cranes up first, swinging over the floors, down at the end
    let up = 0;
    if (c.cranes && p > 0)
      up =
        p < CRANE_DOWN_FROM
          ? frac(0, CRANE_UP, p)
          : 1 - frac(CRANE_DOWN_FROM, CRANE_DOWN_TO, p);
    cranesAt.forEach(([mx, mz], i) => {
      const [cx, cy] = toMap(fr, dims.S / 2, dims.L / 2);
      const toB = Math.atan2(-(-cy - mz), cx - mx);
      setCrane(
        cranes[i],
        up,
        toB + 0.55 * Math.sin(p * (17 + i * 4)),
        14 + 8 * Math.sin(p * (11 + i * 3)),
        Math.min(top + 6, H + 8)
      );
    });

    // trucks roll in one after another, park, and roll out
    for (let i = 0; i < SITES.length; i++) {
      const g = truckRefs.current[i];
      if (!g) continue;
      const a0 = 0.005 + 0.025 * i;
      const a1 = a0 + 0.09;
      const l0 = TRUCKS_OUT + 0.02 * i;
      const l1 = l0 + 0.07;
      const show = c.trucks && p > a0 && p < l1;
      g.visible = show;
      if (!show) continue;
      const o = st.tmp;
      if (p < l0) {
        const u = THREE.MathUtils.smoothstep(p, a0, a1);
        along(paths[i].in, u, o);
        if (u >= 1) o[2] = THREE.MathUtils.degToRad(SITES[i].at[2]);
      } else along(paths[i].out, THREE.MathUtils.smoothstep(p, l0, l1), o);
      g.position.set(o[0], ROAD_Y, -o[1]);
      g.rotation.y = o[2];
    }

    // the calculator pops up out of the yard once the cranes are down
    const ck = pop(CALC, c.calculator && p >= CALC_AT);
    if (calcRef.current) {
      calcRef.current.visible = ck > 0.001;
      calcRef.current.scale.set(1, Math.max(ck, 0.001), 1);
    }

    const pin = pop(PIN, p < 0.02);
    anim.pin = pin;
    anim.top = F > 0 ? top : oldTop * keep;
    if (pinRef.current) {
      pinRef.current.visible = pin > 0.001;
      pinRef.current.scale.setScalar(Math.max(pin, 0.001));
      pinRef.current.position.y = anim.top + 4;
    }
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const target = targetAt(navRef.current, stop, timeline);
    anim.p += THREE.MathUtils.clamp(
      target - anim.p,
      -dt / c.downTime,
      dt / c.buildTime
    );
    st.acc += dt;
    if (st.acc >= (c.steps > 0 ? 1 / c.steps : 0)) {
      build(anim.p, st.acc);
      st.acc = 0;
    }
    for (const d of mixerRefs.current) if (d) d.rotation.x += dt * 2.5;
  }, -1);

  const unit = geo.unit;
  const camAz = THREE.MathUtils.degToRad(look.pamindTurn ?? look.azimuth);
  return (
    <group>
      {/* the plain city buildings, until they come down */}
      <mesh
        ref={oldRef}
        geometry={hero.geometry}
        material={oldMat}
        castShadow
        receiveShadow
      />
      {hero.annexes[0] && (
        <mesh
          ref={annexRef}
          geometry={hero.annexes[0].geometry}
          material={oldMat}
          castShadow
          receiveShadow
        />
      )}
      {pieces && (
        <React.Fragment>
          <mesh
            ref={takenRef}
            geometry={pieces.taken}
            material={oldMat}
            visible={false}
            castShadow
            receiveShadow
          />
          <mesh
            ref={keptRef}
            geometry={pieces.kept}
            material={oldMat}
            visible={false}
            castShadow
            receiveShadow
          />
        </React.Fragment>
      )}

      {/* the P, in its frame (u, up, -v) */}
      <group position={[fr.ox, 0, -fr.oy]} rotation-y={rot}>
        <mesh
          ref={bodyRef}
          geometry={geo.body}
          material={mats.walls}
          visible={false}
          castShadow
          receiveShadow
        />
        <instancedMesh
          key={`w${windows.colors.length}`}
          ref={winRef}
          args={[unit, mats.windows, Math.max(windows.colors.length, 1)]}
          frustumCulled={false}
        />
        {/* on top: a concrete deck while it goes up, then the pink roof inside its ledge */}
        <group ref={capRef} visible={false}>
          <mesh
            geometry={geo.body}
            material={mats.deck}
            scale={[1, 0.3, 1]}
            receiveShadow
          />
          <group ref={roofRef} visible={false}>
            <mesh
              geometry={geo.roof}
              material={mats.roof}
              scale={[1, 0.45, 1]}
              receiveShadow
            />
            <mesh
              geometry={geo.ledge}
              material={mats.ledge}
              scale={[1, c.ledgeHeight, 1]}
              castShadow
              receiveShadow
            />
          </group>
        </group>

        {/* the billboard, flat on the stem's street wall at its front end, facing the street */}
        <group position={[0, sign.y1, -sign.v]}>
          <group ref={signRef} visible={false}>
            <mesh
              geometry={unit}
              material={mats.frame}
              position={[-sign.t * 0.35, -sign.h / 2, 0]}
              scale={[sign.t * 0.7, sign.h + 1.6, sign.w + 1.6]}
              castShadow
            />
            <mesh
              geometry={unit}
              material={mats.panel}
              position={[-sign.t / 2, -sign.h / 2, 0]}
              scale={[sign.t, sign.h, sign.w]}
              castShadow
              receiveShadow
            />
          </group>
          {letters.map((l, i) => (
            <mesh
              key={i}
              ref={m => {
                letterRefs.current[i] = m;
              }}
              geometry={l.geometry}
              material={mats.letters}
              position={[-sign.t, sign.at[i], 0]}
              rotation-y={-Math.PI / 2}
              visible={false}
              castShadow
            />
          ))}
        </group>

        {/* the calculator, turned to face the camera */}
        {c.calculator && (
          <group position={[calc.u, 0, -calc.v]} rotation-y={camAz - rot}>
            <group ref={calcRef} visible={false}>
              <group rotation-x={-0.16}>
                <mesh
                  geometry={unit}
                  position={[0, calc.h / 2, 0]}
                  scale={[calc.w, calc.h, calc.d]}
                  castShadow
                  receiveShadow
                >
                  <meshLambertMaterial color={c.calcBody} flatShading />
                </mesh>
                {/* the screen in its bezel, the savings on it */}
                <mesh
                  geometry={unit}
                  position={[0, calc.h * 0.79, calc.d / 2 + 0.05]}
                  scale={[calc.w * 0.88, calc.h * 0.19, 0.1]}
                >
                  <meshLambertMaterial color="#1C1F24" />
                </mesh>
                <mesh
                  geometry={unit}
                  position={[0, calc.h * 0.79, calc.d / 2 + 0.12]}
                  scale={[calc.w * 0.8, calc.h * 0.14, 0.1]}
                >
                  <meshLambertMaterial
                    color={c.calcScreen}
                    emissive={c.calcScreen}
                    emissiveIntensity={0.25}
                  />
                </mesh>
                <mesh
                  geometry={calcDigits.geometry}
                  position={[calc.w * 0.36, calc.h * 0.79, calc.d / 2 + 0.17]}
                  scale={[
                    (calc.h * 0.09) / calcDigits.h,
                    (calc.h * 0.09) / calcDigits.h,
                    0.25
                  ]}
                >
                  <meshLambertMaterial color="#26312A" />
                </mesh>
                {/* the solar strip */}
                <mesh
                  geometry={unit}
                  position={[calc.w * 0.2, calc.h * 0.935, calc.d / 2 + 0.05]}
                  scale={[calc.w * 0.42, calc.h * 0.04, 0.1]}
                >
                  <meshLambertMaterial color="#3B2F45" />
                </mesh>
                {calc.keys.map((k, i) => (
                  <mesh
                    key={i}
                    geometry={unit}
                    position={[k.x, k.y, calc.d / 2 + 0.35]}
                    scale={[k.w, k.h, 0.7]}
                    castShadow
                  >
                    <meshLambertMaterial
                      color={k.op ? c.calcAccent : c.calcKeys}
                    />
                  </mesh>
                ))}
              </group>
            </group>
          </group>
        )}
      </group>

      {/* construction */}
      <instancedMesh
        key={`s${scaffold.colors.length}`}
        ref={scafRef}
        args={[unit, undefined, Math.max(scaffold.colors.length, 1)]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial />
      </instancedMesh>
      {cranesAt.map(([mx, mz], i) => (
        <Crane
          key={i}
          position={[mx, 0, mz]}
          height={H + 12}
          jib={30}
          color={c.craneColor}
          rig={cranes[i]}
          unitBox={unit}
        />
      ))}
      {SITES.map((s, i) => (
        <Truck
          key={i}
          kind={s.kind}
          color={c.truckColor}
          groupRef={g => {
            truckRefs.current[i] = g;
          }}
          drumRef={g => {
            mixerRefs.current[i] = g;
          }}
        />
      ))}

      {look.pins && (
        <HeroPin
          ref={pinRef}
          color={hero.color}
          position={[hero.center[0], oldTop + 4, hero.center[1]]}
        />
      )}
    </group>
  );
};
