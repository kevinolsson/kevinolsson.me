import React from "react";
import { duskGlow, duskWindows } from "./dusk";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import {
  addBuilding,
  Builder,
  CityBuilding,
  Hero,
  hash,
  normalizePolygon,
  PARAPET,
  pointInPolygon,
  signedArea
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
  chase,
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
import { motion, useLifeClock } from "./lifeClock";
import { tripNow } from "./flight";
import { DeckColors, DeckRig, DeckSpot, RooftopDeck } from "./rooftop";
import { Party, PartyRig, XYZ } from "./party";

/*
 * Påmind, exaggerated (Kevin's sketch, after the Silicon Valley logo): the block turns into a
 * giant P. It stands on Påmind's long wall along the street, its stem running north from the
 * corner and its bowl reaching east into the block next door (taken in; the rest of that block
 * stays). Clean walls with a grid of tall windows, glass ribbons round the bowl, the counter an
 * open courtyard, a pink roof inside a raised ledge.
 *
 * Arriving plays the construction: trucks and cranes, the old blocks down floor by floor, the P up
 * on one floor clock inside one scaffold, then the pink roof and its ledge pop on and the scaffold
 * comes off. Owns the "Påmind" folder.
 */

// Steps along the build progress p.
const CRANE_UP = 0.05;
const DEMO_FROM = 0.02;
const DEMO_TO = 0.1;
const GROW_FROM = 0.1;
const GROW_TO = 0.55;
const ROOF_AT = 0.57;
const SCAFFOLD_DOWN_FROM = 0.6;
const SCAFFOLD_DOWN_TO = 0.72;
const CRANE_DOWN_FROM = 0.78;
const CRANE_DOWN_TO = 0.86;
const TRUCKS_OUT = 0.8;
const ROAD_Y = 1.0;
// spring slots
const PIN = 0;
const ROOF = 1;
const SLOTS = 8;
// the notification on the street wall: its badge pops on, then it lights up
const BADGE = 2;
const BADGE_AT = 0.76;
const LIGHTS_AT = 0.8;
// the piggy bank in the courtyard: pops in once the building is up
const PIG = 3;
const PIG_AT = 0.8;
// the party on the roof south of the P, and balloons, once it's all done
const PARTY = 4;
const PARTY_AT = 0.84;
const CROWD_FROM = 0.86;
const CROWD_TO = 0.97;
// The helicopter's run, as shares of its own clock (0 away with no pig, 1 gone with the pig down):
// flown in and hovering over the courtyard, the pig down on the lawn, the hook back up, then off.
const HELI_A = 0.32;
const HELI_B = 0.62;
const HELI_C = 0.72;
// a coin every so often (life seconds), each flying this long, a few in the air at once
const COIN_EVERY = 2.4;
const COIN_FLIGHT = 1.4;
const COINS = 3;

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
          value: 18,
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
          value: 12,
          min: 5,
          max: 25,
          step: 0.5,
          label: "bowl stroke (m)"
        },
        roof: { value: "#FD968F", label: "roof" },
        ledge: { value: "#F3EDE3", label: "roof ledge" },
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
        walls: { value: "#F3EDE3", label: "walls" },
        glass: { value: "#7E98A6", label: "windows" },
        lit: { value: "#FFE3A3", label: "lit windows" },
        litShare: {
          value: 0.05,
          min: 0,
          max: 1,
          step: 0.01,
          label: "lit share"
        },
        bay: {
          value: 4,
          min: 2,
          max: 10,
          step: 0.1,
          label: "window bay (m)"
        }
      },
      { collapsed: true }
    ),
    Notification: folder(
      {
        note: { value: true, label: "notification on the wall" },
        noteFloors: {
          value: 4,
          min: 2,
          max: 10,
          step: 1,
          label: "height (floors)"
        },
        noteWidth: {
          value: 34,
          min: 10,
          max: 70,
          step: 1,
          label: "width (m)"
        },
        noteAt: {
          value: 36,
          min: 10,
          max: 70,
          step: 1,
          label: "from the front (m)"
        },
        notePanel: { value: "#F1F1EE", label: "panel" },
        noteFrame: { value: "#C9CCD1", label: "frame" },
        badge: { value: "#FD968F", label: "badge" },
        noteGlow: {
          value: 0.25,
          min: 0,
          max: 1,
          step: 0.05,
          label: "badge glow when lit"
        }
      },
      { collapsed: true }
    ),
    Piggy: folder(
      {
        pig: { value: true, label: "piggy bank in the courtyard" },
        pigSize: {
          value: 11,
          min: 4,
          max: 18,
          step: 0.5,
          label: "length (m)"
        },
        pigColor: { value: "#F7A8B8", label: "pig" },
        heli: { value: true, label: "flown in by helicopter" },
        liftTime: {
          value: 5.5,
          min: 2,
          max: 15,
          step: 0.5,
          label: "helicopter run (s)"
        },
        heliColor: { value: "#F2C230", label: "helicopter" }
      },
      { collapsed: true }
    ),
    Party: folder(
      {
        balloons: { value: true, label: "balloons" },
        party: { value: true, label: "rooftop party (south)" },
        partyPeople: {
          value: 26,
          min: 0,
          max: 60,
          step: 1,
          label: "people"
        },
        deckWood: { value: "#B98A5E", label: "decking" }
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
  litShare: number,
  // a spot on the walls kept clear (local x, y, z)
  skip: (x: number, y: number, z: number) => boolean = () => false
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
          if (skip(x, y, z)) continue;
          const lit = hash(n++, 53) < litShare ? 1 : 0;
          list.add(
            x,
            y,
            z,
            round ? len : (len / cols) * 0.7,
            fh * (round ? 0.64 : 0.62),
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
      // lit windows glow a little at dusk (dusk.ts)
      windows: duskWindows(new THREE.MeshLambertMaterial())
    }),
    []
  );
  React.useEffect(() => {
    mats.walls.color.set(c.walls);
    mats.ledge.color.set(c.ledge);
    mats.roof.color.set(c.roof);
  }, [mats, c.walls, c.ledge, c.roof]);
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
      court: (() => {
        const g = new THREE.ExtrudeGeometry(
          new THREE.Shape(shape.hole.map(([u, v]) => new THREE.Vector2(u, v))),
          { depth: 1, bevelEnabled: false, curveSegments: 1 }
        );
        g.rotateX(-Math.PI / 2);
        return g;
      })(),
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

  /*
   * A giant phone notification set into the stem's street wall (påminna: to remind), a few floors
   * tall: a white rounded card in a slim frame, the pink app icon, two grey lines of text and the
   * pink badge with a 1 at its top-right corner. Windows round it, none behind; it goes up with the
   * floors and glows once the lights come on. In the card's own space x runs along the wall toward
   * the front, y up from its foot, z out of the wall.
   */
  const note = React.useMemo(() => {
    const top = Math.max(2, floors - 2);
    const fl = Math.min(c.noteFloors, top - 1);
    const y0 = (top - fl) * fh + 0.4;
    const h = fl * fh - 0.8;
    const w = Math.min(c.noteWidth, dims.L - 8);
    const v = THREE.MathUtils.clamp(c.noteAt, w / 2 + 3, dims.L - w / 2 - 3);
    const rounded = (ww: number, hh: number, r: number) => {
      const s = new THREE.Shape();
      s.moveTo(-ww / 2 + r, 0);
      s.lineTo(ww / 2 - r, 0);
      s.quadraticCurveTo(ww / 2, 0, ww / 2, r);
      s.lineTo(ww / 2, hh - r);
      s.quadraticCurveTo(ww / 2, hh, ww / 2 - r, hh);
      s.lineTo(-ww / 2 + r, hh);
      s.quadraticCurveTo(-ww / 2, hh, -ww / 2, hh - r);
      s.lineTo(-ww / 2, r);
      s.quadraticCurveTo(-ww / 2, 0, -ww / 2 + r, 0);
      return new THREE.ExtrudeGeometry(s, {
        depth: 1,
        bevelEnabled: false,
        curveSegments: 6
      });
    };
    const one = new THREE.ExtrudeGeometry(FONTS.black.generateShapes("1", 1), {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 4
    });
    one.computeBoundingBox();
    const bb = one.boundingBox!;
    one.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);
    return {
      on: c.note,
      y0,
      h,
      w,
      v,
      card: rounded(w, h, h * 0.22),
      frame: rounded(w + 1.2, h + 1.2, h * 0.22 + 0.6).translate(0, -0.6, 0),
      icon: rounded(h * 0.5, h * 0.5, h * 0.12),
      one,
      oneH: bb.max.y - bb.min.y
    };
  }, [c.note, c.noteFloors, c.noteWidth, c.noteAt, floors, fh, dims]);
  React.useEffect(
    () => () => {
      note.card.dispose();
      note.frame.dispose();
      note.icon.dispose();
      note.one.dispose();
    },
    [note]
  );
  const noteMats = React.useMemo(
    () => ({
      // lit and flat shaded like the buildings, in the city's off-whites and greys
      card: new THREE.MeshLambertMaterial({ flatShading: true }),
      frame: new THREE.MeshLambertMaterial({ flatShading: true }),
      icon: new THREE.MeshLambertMaterial({ flatShading: true }),
      title: new THREE.MeshLambertMaterial({ color: "#A3A8AF" }),
      text: new THREE.MeshLambertMaterial({ color: "#CDD0D4" }),
      badge: new THREE.MeshLambertMaterial({
        flatShading: true,
        emissiveIntensity: 0
      }),
      one: new THREE.MeshLambertMaterial({ color: "#F4F4F2" })
    }),
    []
  );
  React.useEffect(() => {
    noteMats.card.color.set(c.notePanel);
    noteMats.frame.color.set(c.noteFrame);
    noteMats.icon.color.set(c.roof);
    noteMats.badge.color.set(c.badge);
    noteMats.badge.emissive.set(c.badge);
  }, [noteMats, c.notePanel, c.noteFrame, c.roof, c.badge]);
  React.useEffect(
    () => () => Object.values(noteMats).forEach(m => m.dispose()),
    [noteMats]
  );
  // at dusk the notification sign glows gently, like a lit billboard (dusk.ts)
  React.useEffect(() => duskGlow(noteMats.card, "#FFF1DC", 0.32), [noteMats]);
  const noteRef = React.useRef<THREE.Group>(null);

  /*
   * A giant piggy bank in the P's courtyard. The courtyard floor is raised to a sunken garden two
   * floors under the roof, so the pig shows from the camera. Toy style from simple shapes: a round
   * body, four legs, a snout, ears, a curly tail and a coin slot on top; it faces the camera. Now
   * and then a gold coin hops up from the garden and drops into the slot. Pig space: z out of the
   * snout, y up from the garden.
   */
  const pig = React.useMemo(() => {
    const L = c.pigSize;
    const { S, Hb, W, k, L: len } = dims;
    const R = Hb / 2;
    const leg = L * 0.18;
    const rx = L * 0.34;
    const ry = L * 0.34;
    const rz = L * 0.48;
    return {
      on: c.pig,
      L,
      leg,
      rx,
      ry,
      rz,
      top: leg + 2 * ry,
      // the courtyard's middle (the bowl's round end) and its sunken garden
      u: W - R,
      v: len - R,
      floor: Math.max(fh, (floors - 2) * fh),
      reach: Math.min(R - k, W - R - S) - 1
    };
  }, [c.pig, c.pigSize, dims, floors, fh]);
  const pigRef = React.useRef<THREE.Group>(null);

  /*
   * A toy helicopter lifts the pig in: it flies in from off the picture with the pig hanging on a
   * cable under it, swaying, hovers over the courtyard and lowers it onto the lawn, reels its hook
   * up and tilts off out of the picture; only then do the coins start. Leaving, the same run plays
   * backward: it comes back, hooks the pig, lifts it out and flies off with it, quickly on a long
   * hop (done by the end of the camera's glide out), and the P stays up until the pig is off its
   * lawn. Its own clock, no springs. Off in Tweak or with reduced motion, the pig just pops in.
   * Everything here is in the pig's camera-facing space: x to the camera's right, z toward it.
   */
  const heliOn = () => c.heli && pig.on && !motion.reduced;
  const heliPath = React.useMemo(() => {
    const S = pig.L / 11;
    // the hover over the courtyard: clear of the roof, skids and all
    const hoverY = floors * fh - pig.floor + 3 * S + 8;
    const belly = 2.3 * S;
    const cable = 3;
    return {
      S,
      belly,
      cable,
      hoverY,
      // in from the left, high and behind; off to the right, higher and further behind
      start: new THREE.Vector3(-260, hoverY + 90, -140),
      end: new THREE.Vector3(300, hoverY + 160, -200)
    };
  }, [pig, floors, fh]);
  const heliRef = React.useRef<THREE.Group>(null);
  const rotorRef = React.useRef<THREE.Group>(null);
  const tailRotorRef = React.useRef<THREE.Group>(null);
  const cableRef = React.useRef<THREE.Mesh>(null);
  const hookRef = React.useRef<THREE.Mesh>(null);
  const courtRef = React.useRef<THREE.Group>(null);
  const coinRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const clock = useLifeClock();

  /*
   * The party: on the roof of the block just south of the P, at its end against the P's stem, a
   * wood deck with a bar against the P's wall, a DJ at the far end, string lights and a crowd
   * walking out of a lit glass door in the P's wall. The deck stands on a plinth in the P's wall
   * color, high enough to clear that roof's parapet and roof units. Balloon bunches at its corners
   * and on the P's roof corners (away from the courtyard), a few let go to float up. Pink, white
   * and a soft mint.
   */
  const south = React.useMemo(() => {
    const [px, py] = toMap(fr, dims.S / 2, -6);
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const r = b.r[0];
      if (
        !r ||
        Math.abs(r[0] / 10 - px) > 300 ||
        Math.abs(r[1] / 10 - py) > 300
      )
        continue;
      const { outer, holes } = normalizePolygon(b.r);
      if (pointInPolygon(px, py, outer, holes)) return { b, i };
    }
    return null;
  }, [buildings, fr, dims]);
  const deck = React.useMemo(() => {
    if (!south) return null;
    const { b, i } = south;
    const roof = Math.max(b.mh + 0.5, b.h);
    // that roof in the P's frame, and its west and east edges at a given v
    const ring = normalizePolygon(b.r).outer.map(q => toUV(fr, q.x, q.y));
    const spanAt = (v: number): UV => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let k = 0; k < ring.length; k++) {
        const a = ring[k];
        const q = ring[(k + 1) % ring.length];
        if ((a[1] - v) * (q[1] - v) > 0 || a[1] === q[1]) continue;
        const u = a[0] + ((q[0] - a[0]) * (v - a[1])) / (q[1] - a[1]);
        lo = Math.min(lo, u);
        hi = Math.max(hi, u);
      }
      return [lo, hi];
    };
    // flush against the P's wall (v = 0), this far down the block, inside its parapet
    const vN = Math.min(Math.max(...ring.map(q => q[1])), 0) - 0.05;
    const L = Math.min(26, vN - Math.min(...ring.map(q => q[1])) - 3);
    let uL = -Infinity;
    let uR = Infinity;
    for (let v = vN - L; v <= vN - 0.05; v += 1) {
      const [lo, hi] = spanAt(Math.min(v, vN - 0.1));
      uL = Math.max(uL, lo + 1);
      uR = Math.min(uR, hi - 1);
    }
    const W = uR - uL;
    if (!(W >= 8) || L < 10) return null;
    const um = (uL + uR) / 2;
    const vm = vN - L / 2;
    // the city's roof units on that roof (the same picks as roofProps): the plinth covers them
    let raise = PARAPET + 0.3;
    if (b.ri?.length) {
      const { outer } = normalizePolygon(b.ri[0]);
      const area = Math.abs(signedArea(outer));
      if (area >= 120) {
        const xs = outer.map(q => q.x);
        const ys = outer.map(q => q.y);
        const [x0, x1, y0, y1] = [
          Math.min(...xs),
          Math.max(...xs),
          Math.min(...ys),
          Math.max(...ys)
        ];
        const n = Math.min(5, Math.floor(area / 260) + 1);
        let salt = 30;
        for (let k = 0; k < n; k++)
          for (let tries = 0; tries < 8; tries++) {
            const x = x0 + (x1 - x0) * hash(i, salt++);
            const y = y0 + (y1 - y0) * hash(i, salt++);
            if (!pointInPolygon(x, y, outer, [])) continue;
            const sx = 1.6 + hash(i, salt++) * 2.6;
            const sy = 1.2 + hash(i, salt++) * 1.2;
            const sz = 1.4 + hash(i, salt++) * 1.8;
            const [uu, vv] = toUV(fr, x, y);
            const r = Math.hypot(sx, sz) / 2;
            if (Math.abs(uu - um) < W / 2 + r && Math.abs(vv - vm) < L / 2 + r)
              raise = Math.max(raise, sy + 0.3);
            break;
          }
      }
    }
    const [cx, cy] = toMap(fr, um, vm);
    // the door: in the stem's wall, toward the deck's west end (clear of the tree by the bar)
    const doorU = Math.min(uL + 7.5, dims.S - 2.5);
    // local x runs up the block toward the P, so the bar end is against its wall
    const spot: DeckSpot = {
      x: cx,
      z: -cy,
      yaw: Math.atan2(fr.V[1], fr.V[0]),
      length: L,
      width: W
    };
    return {
      spot,
      roof,
      raise,
      y: roof + raise,
      uL,
      uR,
      um,
      vm,
      vN,
      L,
      W,
      doorU,
      // the door in the deck's own frame, for the crowd to walk out of
      door: [-vm, doorU - um] as [number, number]
    };
  }, [south, fr, dims]);
  const deckRig = React.useMemo<DeckRig>(() => ({ k: 0, crowd: 0 }), []);
  const plinthRef = React.useRef<THREE.Group>(null);
  const doorRef = React.useRef<THREE.Group>(null);
  const partyRig = React.useMemo<PartyRig>(() => ({ k: 0 }), []);
  const balloons = React.useMemo(() => {
    const anchors: XYZ[] = [];
    if (deck) {
      const { spot, y } = deck;
      const cs = Math.cos(spot.yaw);
      const sn = Math.sin(spot.yaw);
      for (const [lx, lz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1]
      ]) {
        const x = lx * (spot.length / 2 - 1);
        const z = lz * (spot.width / 2 - 1);
        anchors.push([
          spot.x + x * cs + z * sn,
          y + 1.4,
          spot.z - x * sn + z * cs
        ]);
      }
    }
    // the P's roof: the stem's two corners on the street and the bowl's far end
    const roofY = H + c.ledgeHeight;
    const { S, L, Hb, W } = dims;
    for (const [u, v] of [
      [1.5, 1.5],
      [1.5, L - 1.5],
      [W - 1.5, L - Hb / 2],
      [S - 1.5, 1.5]
    ] as UV[]) {
      const [x, y] = toMap(fr, u, v);
      anchors.push([x, roofY, -y]);
    }
    const [ax, ay] = toMap(fr, dims.W / 2, dims.L / 2);
    return {
      anchors,
      area: { x: ax, z: -ay, r: 40, top: H + 25, bottom: 2 },
      colors: ["#FD968F", "#F4F4F2", "#9ED9C4", "#FD968F", "#F4F4F2"]
    };
  }, [deck, fr, dims, H, c.ledgeHeight]);
  const deckColors = React.useMemo<DeckColors>(
    () => ({
      wood: c.deckWood,
      brand: c.roof,
      planter: "#2C2F34",
      glass: "#BFE3F2",
      bulbs: "#FFE3A3",
      shirts: [
        "#FD968F",
        "#F4F4F2",
        "#2E6FD8",
        "#9ED9C4",
        "#1D3557",
        "#F2C94C",
        "#E76F51"
      ],
      skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
      pants: "#2F3540"
    }),
    [c.deckWood, c.roof]
  );
  const badgeRef = React.useRef<THREE.Group>(null);

  const windows = React.useMemo(
    () =>
      pWindows(
        shape,
        floors,
        fh,
        c.bay,
        c.litShare,
        (x, y, z) =>
          (note.on &&
            Math.abs(x) < 1 &&
            y > note.y0 - 0.6 &&
            y < note.y0 + note.h + 0.6 &&
            Math.abs(-z - note.v) < note.w / 2 + 0.6) ||
          (!!deck &&
            c.party &&
            Math.abs(z) < 1 &&
            Math.abs(x - deck.doorU) < 2.4 &&
            y > deck.roof - 0.5 &&
            y < deck.y + 4.2)
      ),
    [shape, floors, fh, c.bay, c.litShare, note, deck, c.party]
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

  const oldRef = React.useRef<THREE.Mesh>(null);
  const annexRef = React.useRef<THREE.Mesh>(null);
  const takenRef = React.useRef<THREE.Mesh>(null);
  const keptRef = React.useRef<THREE.Mesh>(null);
  const bodyRef = React.useRef<THREE.Mesh>(null);
  const capRef = React.useRef<THREE.Group>(null);
  const roofRef = React.useRef<THREE.Group>(null);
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
    const x = new Float32Array(SLOTS);
    x[PIN] = 1;
    return { p: 0, x, v: new Float32Array(SLOTS), top: oldTop, pin: 1 };
  }, [oldTop]);
  React.useEffect(() => {
    anims.set(hero, anim);
    return () => {
      anims.delete(hero);
    };
  }, [hero, anim]);
  const st = React.useMemo(
    () => ({
      acc: 0,
      tmp: [0, 0, 0],
      // the helicopter's clock (0..1), its own time, its heading, where it was last frame
      lift: 0,
      heliT: 0,
      yaw: Math.PI / 2,
      prev: new THREE.Vector3(),
      h: new THREE.Vector3(),
      hv: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0)
    }),
    []
  );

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

    // the notification goes up with the floors, its badge pops on, then it lights up
    if (noteRef.current) {
      const k = THREE.MathUtils.clamp((top - note.y0) / note.h, 0, 1);
      noteRef.current.visible = k > 0;
      noteRef.current.scale.y = Math.max(k, 0.001);
    }
    const bk = pop(BADGE, note.on && p >= BADGE_AT);
    if (badgeRef.current) {
      badgeRef.current.visible = bk > 0.001;
      badgeRef.current.scale.setScalar(Math.max(bk, 0.001));
    }
    const lights = p >= LIGHTS_AT;
    noteMats.badge.emissiveIntensity = lights ? c.noteGlow : 0;

    // the sunken garden goes up with the floors; the pig pops in once the building is up
    if (courtRef.current) {
      courtRef.current.visible = pig.on && top > 0;
      courtRef.current.scale.y = Math.max(
        Math.min(top, pig.floor) / pig.floor,
        0.001
      );
    }
    // without the helicopter the pig pops in; with it, it's flown in (runHeli, below)
    const gk = pop(PIG, pig.on && p >= PIG_AT);
    if (pigRef.current && !heliOn()) {
      pigRef.current.visible = gk > 0.001;
      pigRef.current.scale.setScalar(Math.max(gk, 0.001));
    }

    // the party: the deck pops on, people come up, balloons go up
    deckRig.k = pop(PARTY, p >= PARTY_AT);
    deckRig.crowd = frac(CROWD_FROM, CROWD_TO, p);
    partyRig.k = deckRig.k;
    if (plinthRef.current) {
      plinthRef.current.visible = deckRig.k > 0.001;
      plinthRef.current.scale.y = Math.max(deckRig.k, 0.001);
    }
    // the door in the P's wall is there once the floors are
    if (doorRef.current && deck)
      doorRef.current.visible = c.party && top >= deck.y + 3.5;

    const pin = pop(PIN, p < 0.02);
    anim.pin = pin;
    anim.top = F > 0 ? top : oldTop * keep;
    if (pinRef.current) {
      pinRef.current.visible = pin > 0.001;
      pinRef.current.scale.setScalar(Math.max(pin, 0.001));
      pinRef.current.position.y = anim.top + 4;
    }
  };

  const runHeli = (dt: number, target: number, p: number) => {
    const g = heliRef.current;
    const pg = pigRef.current;
    const cb = cableRef.current;
    const hk = hookRef.current;
    if (!pg) return;
    if (!heliOn()) {
      st.lift = pig.on && p >= PIG_AT ? 1 : 0;
      if (g) g.visible = false;
      if (cb) cb.visible = false;
      if (hk) hk.visible = false;
      pg.position.set(0, 0, 0);
      pg.rotation.set(0, 0, 0);
      return;
    }
    const leaving = target < p - 1e-4;
    const wanted = p >= PIG_AT && !leaving;
    // leaving on a long hop, it's all over by the end of the camera's glide out
    const nav = navRef.current;
    const trip = tripNow(nav);
    const out =
      trip.long && nav.from === stop
        ? Math.min(c.liftTime * 0.5, Math.max(trip.secs * trip.outK, 0.4))
        : c.liftTime * 0.45;
    const was = st.lift;
    st.lift = THREE.MathUtils.clamp(
      st.lift + (wanted ? dt / c.liftTime : -dt / out),
      0,
      1
    );
    const s = st.lift;
    st.heliT += dt;
    const t = st.heliT;
    const P = heliPath;
    const h = st.h;
    const hv = st.hv.set(0, P.hoverY + Math.sin(t * 2.1) * 0.35, 0);
    // where the pig hangs, and whether the cable carries it, reels its hook up or is gone
    let carried = false;
    let reel = -1;
    if (s < HELI_A) {
      const k = 1 - Math.pow(1 - s / HELI_A, 3);
      h.lerpVectors(P.start, hv, k);
      carried = true;
    } else if (s < HELI_B) {
      h.copy(hv);
      carried = true;
    } else if (s < HELI_C) {
      h.copy(hv);
      reel = THREE.MathUtils.smoothstep(s, HELI_B, HELI_C);
    } else {
      const k = (s - HELI_C) / (1 - HELI_C);
      h.lerpVectors(hv, P.end, k * k * k);
    }
    if (was === 0 || was === 1) st.prev.copy(h);

    // the pig: on its lawn, or hanging under the helicopter, swaying, lowered into the garden
    pg.visible = s > 0;
    pg.scale.setScalar(1);
    if (carried) {
      const hang = h.y - P.belly - P.cable - pig.top;
      const down = THREE.MathUtils.smoothstep(s, HELI_A, HELI_B);
      const sw =
        1.4 * (1 - THREE.MathUtils.smoothstep(s, HELI_A * 0.6, HELI_B));
      const sx = sw * Math.sin(t * 2.4);
      const sz = sw * 0.6 * Math.sin(t * 1.9 + 1);
      pg.position.set(
        h.x * (1 - down) + sx,
        THREE.MathUtils.lerp(hang, 0, down),
        h.z * (1 - down) + sz
      );
      pg.rotation.set(sz * 0.05, 0, -sx * 0.05);
    } else {
      pg.position.set(0, 0, 0);
      pg.rotation.set(0, 0, 0);
    }

    // the helicopter: nose along where it's going, dipped when it's fast, banked into turns
    if (g) {
      g.visible = s > 0 && s < 1;
      const vx = (h.x - st.prev.x) / Math.max(dt, 1e-3);
      const vz = (h.z - st.prev.z) / Math.max(dt, 1e-3);
      const speed = Math.hypot(vx, vz);
      let turn = 0;
      if (speed > 3) {
        const want = Math.atan2(vx, vz);
        const d = Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw));
        turn = d * (1 - Math.exp(-dt * 6));
        st.yaw += turn;
      }
      g.position.copy(h);
      g.rotation.set(
        Math.min(speed / 60, 1) * 0.35,
        st.yaw,
        THREE.MathUtils.clamp(-turn * 8, -0.4, 0.4),
        "YXZ"
      );
      if (rotorRef.current) rotorRef.current.rotation.y += dt * 40;
      if (tailRotorRef.current) tailRotorRef.current.rotation.x += dt * 55;
    }
    st.prev.copy(h);

    // the cable from its belly to the hook: on the pig's back, or reeling up
    const a = st.a.set(h.x, h.y - P.belly, h.z);
    const b = st.b;
    let showCable = false;
    if (carried) {
      b.set(pg.position.x, pg.position.y + pig.top, pg.position.z);
      showCable = true;
    } else if (reel >= 0) {
      b.set(0, THREE.MathUtils.lerp(pig.top, a.y, reel), 0);
      showCable = reel < 0.98;
    }
    if (cb && hk) {
      const len = a.distanceTo(b);
      cb.visible = showCable && len > 0.2;
      hk.visible = cb.visible;
      if (cb.visible) {
        cb.position.addVectors(a, b).multiplyScalar(0.5);
        cb.quaternion.setFromUnitVectors(
          st.up,
          b.clone().sub(a).normalize().negate()
        );
        cb.scale.set(0.14, len, 0.14);
        hk.position.copy(b);
      }
    }
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const target = targetAt(navRef.current, stop, timeline);
    anim.p = chase(
      anim.p,
      target,
      dt,
      c.buildTime,
      c.downTime,
      navRef.current,
      stop
    );
    st.acc += dt;
    if (st.acc >= (c.steps > 0 ? 1 / c.steps : 0)) {
      // while the pig is still on its lawn, the P stays up until the helicopter has lifted it
      build(
        heliOn() && st.lift >= HELI_B ? Math.max(anim.p, PIG_AT) : anim.p,
        st.acc
      );
      st.acc = 0;
    }
    for (const d of mixerRefs.current) if (d) d.rotation.x += dt * 2.5;
    runHeli(dt, target, anim.p);
    // coins hop from the garden into the slot, on the life clock
    if (clock.tick) {
      // the coins start once the pig has landed
      const flying = anim.p > 0.9 && (!heliOn() || st.lift >= HELI_B);
      coinRefs.current.forEach((m, i) => {
        if (!m) return;
        const t =
          (clock.time + (i * COIN_EVERY) / COINS) % (COIN_EVERY * COINS);
        const f = t / COIN_FLIGHT;
        m.visible = flying && f < 1;
        if (!m.visible) return;
        // from a spot on the garden in front of the pig, up and over into the slot
        const side = i % 2 ? 1 : -1;
        const x0 = side * pig.L * 0.45;
        const z0 = pig.rz + pig.L * 0.35;
        const yTop = pig.top + pig.L * 0.55;
        m.position.set(
          x0 * (1 - f),
          f < 0.7
            ? THREE.MathUtils.lerp(
                0.4,
                yTop,
                Math.sin((f / 0.7) * (Math.PI / 2))
              )
            : THREE.MathUtils.lerp(yTop, pig.top - 0.4, (f - 0.7) / 0.3),
          z0 * (1 - f) - pig.rz * 0.05 * f
        );
        m.rotation.y = f * Math.PI * 4;
      });
    }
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

        {/* the sunken garden in the courtyard, and the piggy bank on it */}
        {pig.on && (
          <group>
            <group ref={courtRef} visible={false}>
              <mesh
                geometry={geo.court}
                material={mats.walls}
                scale={[1, pig.floor - 0.3, 1]}
              />
              <mesh
                geometry={geo.court}
                position-y={pig.floor - 0.3}
                scale={[1, 0.3, 1]}
                receiveShadow
              >
                <meshLambertMaterial color="#7CC44A" />
              </mesh>
            </group>
            <group
              position={[pig.u, pig.floor, -pig.v]}
              rotation-y={camAz - rot}
            >
              <group ref={pigRef} visible={false}>
                {/* the body, round and pink */}
                <mesh
                  position={[0, pig.leg + pig.ry, 0]}
                  scale={[pig.rx, pig.ry, pig.rz]}
                  castShadow
                  receiveShadow
                >
                  <sphereGeometry args={[1, 14, 10]} />
                  <meshLambertMaterial color={c.pigColor} flatShading />
                </mesh>
                {/* four legs */}
                {[
                  [-1, -1],
                  [1, -1],
                  [-1, 1],
                  [1, 1]
                ].map(([sx, sz]) => (
                  <mesh
                    key={`${sx}${sz}`}
                    position={[
                      sx * pig.rx * 0.55,
                      (pig.leg + pig.ry * 0.5) / 2,
                      sz * pig.rz * 0.55
                    ]}
                    castShadow
                  >
                    <cylinderGeometry
                      args={[
                        pig.L * 0.075,
                        pig.L * 0.085,
                        pig.leg + pig.ry * 0.5,
                        8
                      ]}
                    />
                    <meshLambertMaterial color={c.pigColor} flatShading />
                  </mesh>
                ))}
                {/* the snout with its nostrils */}
                <group position={[0, pig.leg + pig.ry * 0.95, pig.rz * 0.97]}>
                  <mesh rotation-x={Math.PI / 2} castShadow>
                    <cylinderGeometry
                      args={[pig.L * 0.13, pig.L * 0.14, pig.L * 0.12, 16]}
                    />
                    <meshLambertMaterial color="#F28FA4" flatShading />
                  </mesh>
                  {[-1, 1].map(sx => (
                    <mesh
                      key={sx}
                      position={[sx * pig.L * 0.045, 0, pig.L * 0.061]}
                      rotation-x={Math.PI / 2}
                    >
                      <cylinderGeometry
                        args={[pig.L * 0.025, pig.L * 0.025, 0.1, 8]}
                      />
                      <meshLambertMaterial color="#B5566B" />
                    </mesh>
                  ))}
                </group>
                {/* eyes */}
                {[-1, 1].map(sx => (
                  <mesh
                    key={sx}
                    position={[
                      sx * pig.rx * 0.42,
                      pig.leg + pig.ry * 1.42,
                      pig.rz * 0.74
                    ]}
                  >
                    <sphereGeometry args={[pig.L * 0.035, 8, 6]} />
                    <meshLambertMaterial color="#2A2326" />
                  </mesh>
                ))}
                {/* ears */}
                {[-1, 1].map(sx => (
                  <mesh
                    key={sx}
                    position={[
                      sx * pig.rx * 0.55,
                      pig.leg + pig.ry * 1.85,
                      pig.rz * 0.45
                    ]}
                    rotation={[0.5, 0, sx * -0.35]}
                    castShadow
                  >
                    <coneGeometry args={[pig.L * 0.09, pig.L * 0.16, 4]} />
                    <meshLambertMaterial color="#F28FA4" flatShading />
                  </mesh>
                ))}
                {/* the curly tail */}
                <mesh
                  position={[0, pig.leg + pig.ry * 1.2, -pig.rz - pig.L * 0.03]}
                  rotation-y={Math.PI / 2}
                >
                  <torusGeometry
                    args={[pig.L * 0.055, pig.L * 0.018, 6, 16, Math.PI * 1.7]}
                  />
                  <meshLambertMaterial color="#F28FA4" />
                </mesh>
                {/* the coin slot on top */}
                <mesh
                  position={[0, pig.top - 0.02, -pig.rz * 0.05]}
                  scale={[pig.L * 0.05, 0.2, pig.L * 0.24]}
                  geometry={geo.unit}
                >
                  <meshLambertMaterial color="#5E2A38" />
                </mesh>
              </group>
              {/* gold coins hopping in */}
              {Array.from({ length: COINS }, (_, i) => (
                <mesh
                  key={i}
                  ref={m => {
                    coinRefs.current[i] = m;
                  }}
                  rotation-z={Math.PI / 2}
                  visible={false}
                  castShadow
                >
                  <cylinderGeometry
                    args={[pig.L * 0.075, pig.L * 0.075, pig.L * 0.025, 16]}
                  />
                  <meshLambertMaterial
                    color="#F2C230"
                    emissive="#F2C230"
                    emissiveIntensity={0.15}
                  />
                </mesh>
              ))}
              {/* the helicopter that flies the pig in and out, its cable and hook */}
              <group ref={heliRef} visible={false}>
                <group scale={heliPath.S}>
                  {/* the body, round, and the cockpit's dark glass up front */}
                  <mesh scale={[2.4, 2.3, 4.2]} castShadow>
                    <sphereGeometry args={[1, 20, 14]} />
                    <meshLambertMaterial color={c.heliColor} flatShading />
                  </mesh>
                  <mesh position={[0, 0.55, 2.1]} scale={[1.85, 1.45, 2.2]}>
                    <sphereGeometry args={[1, 16, 12]} />
                    <meshLambertMaterial color="#2C4A6E" flatShading />
                  </mesh>
                  {/* the tail boom, a white fin and the tail rotor */}
                  <mesh
                    position={[0, 0.7, -6.2]}
                    scale={[0.7, 0.7, 6]}
                    geometry={unit}
                    castShadow
                  >
                    <meshLambertMaterial color={c.heliColor} />
                  </mesh>
                  <mesh
                    position={[0, 1.9, -9]}
                    scale={[0.2, 2.6, 1.6]}
                    geometry={unit}
                  >
                    <meshLambertMaterial color="#FFFFFF" />
                  </mesh>
                  <group ref={tailRotorRef} position={[0.35, 1.9, -9]}>
                    <mesh scale={[0.1, 2.6, 0.3]} geometry={unit}>
                      <meshLambertMaterial color="#3A3D42" />
                    </mesh>
                    <mesh scale={[0.1, 0.3, 2.6]} geometry={unit}>
                      <meshLambertMaterial color="#3A3D42" />
                    </mesh>
                  </group>
                  {/* skids on struts */}
                  {[-1, 1].map(sd => (
                    <group key={sd}>
                      <mesh
                        position={[sd * 1.9, -3, 0.2]}
                        scale={[0.25, 0.25, 7]}
                        geometry={unit}
                      >
                        <meshLambertMaterial color="#4A4D52" />
                      </mesh>
                      {[1.8, -1.4].map(z => (
                        <mesh
                          key={z}
                          position={[sd * 1.65, -2.4, z]}
                          rotation-z={sd * 0.35}
                          scale={[0.2, 1.4, 0.2]}
                          geometry={unit}
                        >
                          <meshLambertMaterial color="#4A4D52" />
                        </mesh>
                      ))}
                    </group>
                  ))}
                  {/* the mast and the main rotor, spinning fast over a soft blur disc */}
                  <mesh position={[0, 2.55, 0]}>
                    <cylinderGeometry args={[0.3, 0.3, 1, 8]} />
                    <meshLambertMaterial color="#4A4D52" />
                  </mesh>
                  <group ref={rotorRef} position={[0, 3.1, 0]}>
                    <mesh scale={[15, 0.12, 0.7]} geometry={unit}>
                      <meshLambertMaterial color="#2F3237" />
                    </mesh>
                    <mesh scale={[0.7, 0.12, 15]} geometry={unit}>
                      <meshLambertMaterial color="#2F3237" />
                    </mesh>
                    <mesh position-y={-0.05}>
                      <cylinderGeometry args={[7.5, 7.5, 0.04, 40]} />
                      <meshBasicMaterial
                        color="#FFFFFF"
                        transparent
                        opacity={0.18}
                        depthWrite={false}
                      />
                    </mesh>
                  </group>
                </group>
              </group>
              <mesh ref={cableRef} geometry={unit} visible={false}>
                <meshLambertMaterial color="#2F3237" />
              </mesh>
              <mesh ref={hookRef} geometry={unit} scale={0.7} visible={false}>
                <meshLambertMaterial color="#F2C230" />
              </mesh>
            </group>
          </group>
        )}

        {/* the party's plinth against the P, a railing where it looks over the yard, the door */}
        {c.party && deck && (
          <group>
            <group ref={plinthRef} position-y={deck.roof} visible={false}>
              <mesh
                geometry={unit}
                material={mats.walls}
                position={[deck.um, deck.raise / 2, -deck.vm]}
                scale={[deck.W, deck.raise, deck.L]}
                castShadow
                receiveShadow
              />
              {deck.uR > dims.S + 1 && (
                <group
                  position={[
                    (dims.S + deck.uR) / 2,
                    deck.raise + 0.25,
                    -deck.vN - 0.1
                  ]}
                >
                  <mesh position={[0, 0.8, 0]}>
                    <boxGeometry args={[deck.uR - dims.S, 1.1, 0.08]} />
                    <meshLambertMaterial
                      color="#BFE3F2"
                      transparent
                      opacity={0.55}
                    />
                  </mesh>
                  <mesh position={[0, 1.38, 0]}>
                    <boxGeometry args={[deck.uR - dims.S, 0.08, 0.14]} />
                    <meshLambertMaterial color="#2C2F34" />
                  </mesh>
                </group>
              )}
            </group>
            <group
              ref={doorRef}
              position={[deck.doorU, deck.y + 0.25, 0]}
              visible={false}
            >
              <mesh
                geometry={unit}
                position={[0, 1.7, 0.15]}
                scale={[2.8, 3.4, 0.3]}
              >
                <meshLambertMaterial color="#8E949B" flatShading />
              </mesh>
              <mesh
                geometry={unit}
                position={[0, 1.55, 0.32]}
                scale={[2.2, 3.0, 0.06]}
              >
                <meshLambertMaterial
                  color="#FFF4D6"
                  emissive="#FFE7A8"
                  emissiveIntensity={0.35}
                />
              </mesh>
            </group>
          </group>
        )}

        {/* the notification, set into the stem's street wall */}
        {note.on && (
          <group position={[0, note.y0, -note.v]} rotation-y={-Math.PI / 2}>
            <group ref={noteRef} visible={false}>
              <mesh
                geometry={note.frame}
                material={noteMats.frame}
                scale={[1, 1, 0.9]}
                castShadow
              />
              <mesh
                geometry={note.card}
                material={noteMats.card}
                scale={[1, 1, 1.1]}
                receiveShadow
              />
              {/* the app icon, the title and a line of text */}
              <mesh
                geometry={note.icon}
                material={noteMats.icon}
                position={[-note.w / 2 + note.h * 0.45, note.h * 0.25, 1.05]}
                scale={[1, 1, 0.3]}
              />
              <mesh
                geometry={geo.unit}
                material={noteMats.title}
                position={[
                  -note.w / 2 + note.h * 0.9 + (note.w - note.h * 1.4) * 0.3,
                  note.h * 0.62,
                  1.15
                ]}
                scale={[(note.w - note.h * 1.4) * 0.6, note.h * 0.13, 0.2]}
              />
              <mesh
                geometry={geo.unit}
                material={noteMats.text}
                position={[
                  -note.w / 2 + note.h * 0.9 + (note.w - note.h * 1.4) * 0.42,
                  note.h * 0.36,
                  1.15
                ]}
                scale={[(note.w - note.h * 1.4) * 0.84, note.h * 0.11, 0.2]}
              />
            </group>
            {/* the badge with its 1, on the card's top-right corner */}
            <group
              ref={badgeRef}
              position={[
                note.w / 2 - note.h * 0.06,
                note.h - note.h * 0.06,
                1.3
              ]}
              visible={false}
            >
              <mesh
                rotation-x={Math.PI / 2}
                material={noteMats.badge}
                castShadow
              >
                <cylinderGeometry
                  args={[note.h * 0.2, note.h * 0.2, 0.8, 32]}
                />
              </mesh>
              <mesh
                geometry={note.one}
                material={noteMats.one}
                position={[0, 0, 0.4]}
                scale={[
                  (note.h * 0.22) / note.oneH,
                  (note.h * 0.22) / note.oneH,
                  0.25
                ]}
              />
            </group>
          </group>
        )}
      </group>

      {/* the rooftop party south of the P, and balloons */}
      {c.party && deck && (
        <RooftopDeck
          spot={deck.spot}
          y={deck.y}
          colors={deckColors}
          people={c.partyPeople}
          bpm={118}
          rig={deckRig}
          door={deck.door}
        />
      )}
      {c.balloons && (
        <Party
          anchors={
            c.party ? balloons.anchors : balloons.anchors.slice(deck ? 4 : 0)
          }
          release={balloons.anchors}
          area={balloons.area}
          colors={balloons.colors}
          confetti={false}
          floaters={8}
          rig={partyRig}
        />
      )}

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
