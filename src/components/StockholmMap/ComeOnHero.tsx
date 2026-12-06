import React from "react";
import { glowRef, duskWindows } from "./dusk";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import { CityBuilding, Hero, hash, normalizePolygon } from "./cityGeometry";
import { useBuildingMaterial } from "./buildingMaterial";
import { Look } from "./CameraRig";
import { Nav } from "./nav";
import { motion, useLifeClock } from "./lifeClock";
import { tripNow } from "./flight";
import { FONTS, wordLetters } from "./heroLetters";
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
  inRing,
  offsetRing,
  pathOf,
  scaffoldAround,
  setCrane,
  Truck,
  TruckKind,
  XZ
} from "./construction";
import {
  BALL_POCKET,
  BALL_POCKET_Y,
  BALL_SIZE,
  BALL_TRACK,
  BALL_TRACK_Y,
  RouletteColors,
  rouletteRig,
  RouletteTop
} from "./roulette";
import { DeckColors, DeckRig, deckSpot, RooftopDeck } from "./rooftop";
import { Party, PartyRig, XYZ } from "./party";

/*
 * ComeOn, exaggerated (from Kevin's sketch): one dark grey building in three parts that share
 * walls, windows, roof trim and a green accent line: the tower with COMEON! raised in brand green
 * and a pennant on its roof, a round drum in front of it with a giant roulette wheel on its roof,
 * and the long slab south of it (the annex the data hands over).
 *
 * Arriving plays one construction timelapse: trucks roll in and cranes go up, the old buildings
 * come down floor by floor, then the whole complex rises on one floor clock inside one scaffold,
 * the drum tops out and the second crane lowers the wheel onto it, the tower tops out, the logo
 * pops out letter by letter, the flag goes up, the accent lines light, and the site clears.
 * Leaving, it goes down the slot: the wheel spins up hard, the ball flies out of it, the party pops
 * away and the whole casino drops into the ground in one go, a green ring glowing where the drum
 * went, then the old blocks rise back up (with the slot exit off, or caught half built, it plays
 * the construction backwards). Owns the "ComeOn" Tweak folder.
 */

const BRAND = "#39F56A";

// Choreography along the build progress p (0 the plain city, 1 done).
const CRANE_UP = 0.07;
const DEMO_FROM = 0.03;
const DEMO_TO = 0.11;
const GROW_FROM = 0.12;
const GROW_TO = 0.5;
const BOWL_AFTER = 0.02; // after the drum tops out
const ROTOR_LOWER = 0.08;
const LOGO_FROM = 0.52;
const LOGO_TO = 0.66;
const FLAG_AT = 0.68;
const ACCENT_AT = 0.7;
const DECK_AT = 0.72;
const CROWD_FROM = 0.74;
const CROWD_TO = 0.88;
const PARTY_AT = 0.86;
const SCAFFOLD_DOWN_FROM = 0.78;
const SCAFFOLD_DOWN_TO = 0.92;
const CRANE_DOWN_FROM = 0.86;
const CRANE_DOWN_TO = 0.95;

const SCAFFOLD_OUT = 1.6;
const ROAD_Y = 1.0;
// spring slots
const PIN = 0;
const BOWL = 1;
const TURRET = 2;
const FLAG = 3;
const ACCENT = 4;
const DIAMONDS = 5;
const DECK = 13;
const PARTY = 14;
const LETTERS = 15;

/*
 * The site, in map meters (x east, y north), on Hagastaden's streets and yards: trucks park on
 * the street west of slab 16557, in the yard between that block and the annex, and in the
 * courtyard east of the annex, where the second crane stands. Spots are x, y, heading (° from
 * east), with the way in; trucks leave the way they came, except on the west street, where they
 * go on north and east behind the tower.
 */
const WEST_IN = [
  [-824, 1725],
  [-827, 1733]
];
const WEST_OUT = [
  [-882, 1851],
  [-875, 1857],
  [-863, 1862],
  [-842, 1869],
  [-775, 1880],
  [-761, 1916]
];
const SOUTH_IN = [
  [-834, 1690],
  [-824, 1725],
  [-806, 1733],
  [-796, 1745]
];
const EAST_IN = [
  [-722, 1690],
  [-748, 1745],
  [-755, 1762]
];
const back = (pts: number[][]) => [...pts].reverse();
const SITES: {
  kind: TruckKind;
  at: number[];
  in: number[][];
  out: number[][];
}[] = [
  {
    kind: "mixer",
    at: [-879.5, 1849, 90],
    in: [...WEST_IN, [-877, 1836], [-881, 1843]],
    out: WEST_OUT
  },
  {
    kind: "dump",
    at: [-869.8, 1827.1, 116],
    in: WEST_IN,
    out: [[-877, 1836], [-882, 1845], ...WEST_OUT]
  },
  {
    kind: "flatbed",
    at: [-863.8, 1814.1, 116],
    in: WEST_IN,
    out: [[-877, 1836], [-882, 1845], ...WEST_OUT]
  },
  { kind: "mixer", at: [-808, 1776, 116], in: SOUTH_IN, out: back(SOUTH_IN) },
  { kind: "flatbed", at: [-800, 1760, 116], in: SOUTH_IN, out: back(SOUTH_IN) },
  { kind: "dump", at: [-766, 1792, 116], in: EAST_IN, out: back(EAST_IN) },
  { kind: "mixer", at: [-758, 1776, 116], in: EAST_IN, out: back(EAST_IN) }
];
const CRANE_B: XZ = [-776.5, 1812];

const useComeOnControls = () =>
  useControls("ComeOn", {
    Building: folder(
      {
        height: { value: 50, min: 20, max: 100, step: 1, label: "tower (m)" },
        floor: { value: 4.2, min: 3, max: 8, step: 0.1, label: "floor (m)" },
        bay: {
          value: 4.4,
          min: 2,
          max: 10,
          step: 0.1,
          label: "window bay (m)"
        },
        body: { value: "#33363B", label: "walls" },
        trim: { value: "#4A4E55", label: "roof edge" },
        accent: { value: BRAND, label: "accent line" },
        accentGlow: {
          value: 0.35,
          min: 0,
          max: 1,
          step: 0.01,
          label: "accent glow"
        },
        glass: { value: "#8FA9BA", label: "windows" },
        lit: { value: "#FFE3A3", label: "lit windows" },
        litShare: {
          value: 0.18,
          min: 0,
          max: 1,
          step: 0.01,
          label: "lit share"
        }
      },
      { collapsed: true }
    ),
    Logo: folder(
      {
        text: "COMEON!",
        logoColor: { value: BRAND, label: "color" },
        logoWidth: {
          value: 34,
          min: 8,
          max: 60,
          step: 0.5,
          label: "width (m)"
        },
        logoDepth: {
          value: 1.4,
          min: 0.2,
          max: 5,
          step: 0.1,
          label: "raised (m)"
        },
        logoGlow: { value: 0.35, min: 0, max: 1, step: 0.01, label: "glow" },
        logoSlant: {
          value: 6,
          min: -10,
          max: 30,
          step: 0.5,
          label: "extra slant (°)"
        },
        logoTilt: {
          value: 3,
          min: -15,
          max: 15,
          step: 0.5,
          label: "tilt (°)"
        },
        logoTop: {
          value: 3.5,
          min: 0,
          max: 30,
          step: 0.5,
          label: "below roof (m)"
        },
        spacing: {
          value: -0.02,
          min: -0.2,
          max: 0.3,
          step: 0.01,
          label: "letter spacing"
        }
      },
      { collapsed: true }
    ),
    Roulette: folder(
      {
        wheel: { value: true, label: "giant roulette" },
        radius: { value: 30, min: 8, max: 70, step: 0.5, label: "radius (m)" },
        drum: {
          value: 25,
          min: 4,
          max: 70,
          step: 0.5,
          label: "drum height (m)"
        },
        gap: {
          value: 0,
          min: -30,
          max: 80,
          step: 0.5,
          label: "out from tower (m)"
        },
        shift: {
          value: 3,
          min: -80,
          max: 80,
          step: 0.5,
          label: "along tower (m)"
        },
        bowl: { value: "#26292E", label: "bowl" },
        track: { value: "#5E636B", label: "ball track" },
        rim: { value: BRAND, label: "neon" },
        rimGlow: { value: 0.5, min: 0, max: 1, step: 0.01, label: "neon glow" },
        pocketA: { value: BRAND, label: "pockets" },
        pocketB: { value: "#16181B", label: "pockets 2" },
        zero: { value: "#FFFFFF", label: "zero" },
        cone: { value: "#3B3F46", label: "cone" },
        chrome: { value: "#DADDE1", label: "chrome" },
        rpm: { value: 2.5, min: 0, max: 30, step: 0.5, label: "spin (rpm)" },
        ball: true,
        slot: { value: true, label: "goes down the slot when leaving" },
        slotTime: {
          value: 1.6,
          min: 0.5,
          max: 5,
          step: 0.1,
          label: "slot exit (s)"
        }
      },
      { collapsed: true }
    ),
    Rooftop: folder(
      {
        deck: { value: true, label: "rooftop party" },
        wood: { value: "#B98A5E", label: "deck" },
        people: { value: 64, min: 0, max: 200, step: 1, label: "people" },
        bpm: { value: 124, min: 40, max: 200, step: 1, label: "beat (bpm)" },
        bulbs: { value: "#FFE3A3", label: "string lights" },
        balloons: true,
        confetti: false
      },
      { collapsed: true }
    ),
    Flag: folder(
      {
        flag: true,
        flagColor: { value: BRAND, label: "color" },
        pole: { value: 11, min: 2, max: 30, step: 0.5, label: "pole (m)" },
        flagSize: { value: 6, min: 1, max: 20, step: 0.5, label: "flag (m)" }
      },
      { collapsed: true }
    ),
    Construction: folder(
      {
        buildTime: {
          value: 3,
          min: 0.5,
          max: 15,
          step: 0.1,
          label: "build (s)"
        },
        downTime: {
          value: 1.5,
          min: 0.3,
          max: 15,
          step: 0.1,
          label: "take down (s)"
        },
        steps: {
          value: 10,
          min: 0,
          max: 30,
          step: 1,
          label: "steps per second (0 smooth)"
        },
        bounce: { value: 0.6, min: 0, max: 1, step: 0.05, label: "pop bounce" },
        popSpeed: {
          value: 2.5,
          min: 0.5,
          max: 8,
          step: 0.1,
          label: "pop speed (Hz)"
        },
        scaffold: true,
        steel: { value: "#C9CED3", label: "scaffold" },
        boards: { value: "#D99A4E", label: "boards" },
        cranes: true,
        craneColor: { value: "#F2B705", label: "cranes" },
        trucks: true,
        truckColor: { value: "#F2B705", label: "trucks" }
      },
      { collapsed: true }
    )
  });
type ComeOnConfig = ReturnType<typeof useComeOnControls>;

// The tower's own frame: centered on the footprint, local x along its long side, local z out of
// the long side that faces the camera.
interface Frame {
  cx: number;
  cz: number;
  rot: number;
  L: number;
  D: number;
}
const frameOf = (b: CityBuilding, azimuth: number): Frame => {
  const { outer } = normalizePolygon(b.r);
  let a = 0;
  let longest = 0;
  for (let i = 0; i < outer.length; i++) {
    const p = outer[i];
    const q = outer[(i + 1) % outer.length];
    const len = p.distanceTo(q);
    if (len > longest) {
      longest = len;
      a = Math.atan2(q.y - p.y, q.x - p.x);
    }
  }
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const p of outer) {
    const u = p.x * ux + p.y * uy;
    const v = -p.x * uy + p.y * ux;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  // rotation.y = rot turns local x to map (cos rot, sin rot), local z to scene (sin rot, cos rot)
  let rot = a;
  if (Math.cos(rot - azimuth) < 0) rot += Math.PI;
  return {
    cx: um * ux - vm * uy,
    cz: -(um * uy + vm * ux),
    rot,
    L: u1 - u0,
    D: v1 - v0
  };
};
const toWorld = (f: Frame, lx: number, lz: number): XZ => [
  f.cx + lx * Math.cos(f.rot) + lz * Math.sin(f.rot),
  f.cz - lx * Math.sin(f.rot) + lz * Math.cos(f.rot)
];

// The complex: the tower (in its frame), the drum and the annexes (scene meters).
interface Complex {
  f: Frame;
  towerRing: XZ[];
  drum: { x: number; z: number; R: number; facets: number };
  wings: { ring: XZ[]; floors: number }[];
  // is this spot (a window, say) inside another part below its roof?
  inside: (x: number, z: number, y: number, except: number) => boolean;
}
const TOWER = 0;
const DRUM = 1;
const WING = 2;

/*
 * Every window of the complex, floor by floor across all parts (so one floor clock shows them),
 * leaving the logo's band on the tower's front and any spot inside another part clear.
 * Color 0 glass, 1 lit.
 */
const complexWindows = (
  cx: Complex,
  towerFloors: number,
  drumFloors: number,
  fh: number,
  bay: number,
  litShare: number,
  logo: { x0: number; x1: number; y0: number; y1: number }
) => {
  const list = new InstanceList();
  const { f, drum } = cx;
  const most = Math.max(
    towerFloors,
    drumFloors,
    ...cx.wings.map(w => w.floors)
  );
  let n = 0;
  const add = (
    x: number,
    y: number,
    z: number,
    w: number,
    yaw: number,
    part: number
  ) => {
    if (cx.inside(x, z, y, part)) return;
    const lit = hash(n++, 91) < litShare ? 1 : 0;
    list.add(x, y, z, w, fh * 0.55, 0.4, lit, yaw);
  };
  const faces = [
    { len: f.L, out: f.D / 2, side: false, sign: 1 },
    { len: f.L, out: f.D / 2, side: false, sign: -1 },
    { len: f.D, out: f.L / 2, side: true, sign: 1 },
    { len: f.D, out: f.L / 2, side: true, sign: -1 }
  ];
  const wingRings = cx.wings.map(w => offsetRing(w.ring, 0.05));
  for (let k = 0; k < most; k++) {
    const y = (k + 0.55) * fh;
    if (k < towerFloors)
      faces.forEach((face, fi) => {
        const cols = Math.max(1, Math.round(face.len / bay));
        const step = face.len / cols;
        for (let j = 0; j < cols; j++) {
          const t = -face.len / 2 + (j + 0.5) * step;
          if (
            fi === 0 &&
            t > logo.x0 &&
            t < logo.x1 &&
            y > logo.y0 &&
            y < logo.y1
          )
            continue;
          const d = face.sign * (face.out + 0.05);
          const [x, z] = face.side ? toWorld(f, d, t) : toWorld(f, t, d);
          add(
            x,
            y,
            z,
            step * 0.62,
            f.rot + (face.side ? Math.PI / 2 : 0),
            TOWER
          );
        }
      });
    if (k < drumFloors) {
      const m = drum.facets;
      const r = drum.R * Math.cos(Math.PI / m) + 0.05;
      const w = 2 * drum.R * Math.sin(Math.PI / m) * 0.62;
      for (let j = 0; j < m; j++) {
        const t = ((j + 0.5) / m) * Math.PI * 2;
        add(drum.x + Math.sin(t) * r, y, drum.z + Math.cos(t) * r, w, t, DRUM);
      }
    }
    cx.wings.forEach((wing, wi) => {
      if (k >= wing.floors) return;
      const ring = wingRings[wi];
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i];
        const [bx, bz] = ring[(i + 1) % ring.length];
        const len = Math.hypot(bx - ax, bz - az);
        const cols = Math.max(1, Math.round(len / bay));
        const yaw = Math.atan2(-(bz - az), bx - ax);
        for (let j = 0; j < cols; j++) {
          const u = (j + 0.5) / cols;
          add(
            ax + (bx - ax) * u,
            y,
            az + (bz - az) * u,
            (len / cols) * 0.62,
            yaw,
            WING
          );
        }
      }
    });
    list.level();
  }
  return list.done();
};

// A footprint ring (scene meters) stood up as a prism of height 1 on y = 0.
const prismOf = (ring: XZ[]) => {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
};

// A pennant along +x from the pole, waving: a strip of quads narrowing to the tip.
const FLAG_SEGMENTS = 8;
const pennant = () => {
  const g = new THREE.BufferGeometry();
  const n = FLAG_SEGMENTS;
  g.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3)
  );
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  g.setIndex(idx);
  return g;
};
const wave = (g: THREE.BufferGeometry, len: number, h: number, t: number) => {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const n = FLAG_SEGMENTS;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = u * len;
    const half = (h / 2) * (1 - u * 0.92);
    const z = Math.sin(t * 5 - i * 0.9) * 0.45 * u * (len / 6);
    p.setXYZ(i * 2, x, half, z);
    p.setXYZ(i * 2 + 1, x, -half, z);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
};

const smooth = (a: number, b: number, x: number) =>
  THREE.MathUtils.smoothstep(x, a, b);
const frac = (a: number, b: number, x: number) =>
  THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);

export const ComeOnHero = ({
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
  // the city's buildings, for the annexes
  buildings: CityBuilding[];
  palette: string[];
  look: Look;
  timeline: TimelineConfig;
  navRef: React.RefObject<Nav>;
}) => {
  const c: ComeOnConfig = useComeOnControls();
  const annexes = React.useMemo(
    () => hero.annexes.map(a => buildings[a.building]),
    [hero, buildings]
  );
  const clock = useLifeClock();
  // the plain city buildings, shown until they come down
  const oldMat = useBuildingMaterial(palette, windowLook(look), hero.color);
  React.useEffect(() => {
    oldMat.userData.uniforms.uUseOverride.value = 0;
  }, [oldMat]);
  // one look for every part of the complex
  const mats = React.useMemo(
    () => ({
      body: new THREE.MeshLambertMaterial({ flatShading: true }),
      trim: new THREE.MeshLambertMaterial({ flatShading: true }),
      accent: new THREE.MeshLambertMaterial({ flatShading: true }),
      // lit windows glow a little at dusk (dusk.ts)
      windows: duskWindows(new THREE.MeshLambertMaterial())
    }),
    []
  );
  React.useEffect(() => {
    mats.body.color.set(c.body);
    mats.trim.color.set(c.trim);
    mats.accent.color.set(c.accent);
    mats.accent.emissive.set(c.accent);
    mats.accent.emissiveIntensity = c.accentGlow;
  }, [mats, c.body, c.trim, c.accent, c.accentGlow]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  const az = THREE.MathUtils.degToRad(look.azimuth);
  const f = React.useMemo(() => frameOf(building, az), [building, az]);
  const fh = c.floor;
  const R = c.radius;
  const wheelOn = c.wheel;
  const towerFloors = Math.max(2, Math.round(c.height / fh));
  const drumFloors = wheelOn ? Math.max(1, Math.round(c.drum / fh)) : 0;
  const H = towerFloors * fh;
  const drumTop = drumFloors * fh;
  const oldTop = Math.max(building.h, ...annexes.map(a => a.h), 3);

  const cx = React.useMemo<Complex>(() => {
    const [dx, dz] = toWorld(f, c.shift, f.D / 2 + c.gap + R);
    const towerRing: XZ[] = [
      [-f.L / 2, -f.D / 2],
      [f.L / 2, -f.D / 2],
      [f.L / 2, f.D / 2],
      [-f.L / 2, f.D / 2]
    ].map(([x, z]) => toWorld(f, x, z));
    const wings = annexes.map(b => ({
      ring: normalizePolygon(b.r).outer.map(p => [p.x, -p.y] as XZ),
      floors: Math.max(1, Math.round(b.h / fh))
    }));
    const drum = {
      x: dx,
      z: dz,
      R,
      facets: Math.max(16, Math.round((2 * Math.PI * R) / c.bay))
    };
    const inside = (x: number, z: number, y: number, except: number) => {
      const ex = x - f.cx;
      const ez = z - f.cz;
      const lx = ex * Math.cos(f.rot) - ez * Math.sin(f.rot);
      const lz = ex * Math.sin(f.rot) + ez * Math.cos(f.rot);
      if (
        except !== TOWER &&
        y < H &&
        Math.abs(lx) < f.L / 2 + 0.3 &&
        Math.abs(lz) < f.D / 2 + 0.3
      )
        return true;
      if (
        wheelOn &&
        except !== DRUM &&
        y < drumTop &&
        Math.hypot(x - dx, z - dz) < R + 0.3
      )
        return true;
      return (
        except !== WING &&
        wings.some(w => y < w.floors * fh && inRing(x, z, w.ring))
      );
    };
    return { f, towerRing, drum, wings, inside };
  }, [f, c.shift, c.gap, R, annexes, fh, c.bay, wheelOn, H, drumTop]);

  // logo: letters, size and where it sits on the tower's front
  const logo = React.useMemo(
    () =>
      wordLetters(
        FONTS.italic,
        c.text,
        THREE.MathUtils.degToRad(c.logoSlant),
        THREE.MathUtils.degToRad(c.logoTilt),
        c.spacing
      ),
    [c.text, c.logoSlant, c.logoTilt, c.spacing]
  );
  React.useEffect(
    () => () => logo.letters.forEach(l => l.geometry.dispose()),
    [logo]
  );
  const logoScale =
    Math.min(c.logoWidth, f.L * 0.94) / Math.max(logo.width, 1e-3);
  const logoH = logo.height * logoScale;
  const logoY = H - c.logoTop - logoH / 2;
  const logoRect = React.useMemo(
    () => ({
      x0: -(logo.width * logoScale) / 2 - 1,
      x1: (logo.width * logoScale) / 2 + 1,
      y0: logoY - logoH / 2 - 0.6,
      // the sign sits on clean wall up to the roof; windows only under it
      y1: H + 1
    }),
    [logo.width, logoScale, logoY, logoH, H]
  );

  const windows = React.useMemo(
    () =>
      complexWindows(
        cx,
        towerFloors,
        drumFloors,
        fh,
        c.bay,
        c.litShare,
        logoRect
      ),
    [cx, towerFloors, drumFloors, fh, c.bay, c.litShare, logoRect]
  );
  const lift = fh / 2;
  const scaffold = React.useMemo(
    () =>
      scaffoldAround(
        [
          { ring: cx.towerRing, top: H },
          ...(wheelOn
            ? [
                {
                  ring: Array.from({ length: cx.drum.facets }, (_, j) => {
                    const t = (j / cx.drum.facets) * Math.PI * 2;
                    return [
                      cx.drum.x + Math.sin(t) * R,
                      cx.drum.z + Math.cos(t) * R
                    ] as XZ;
                  }),
                  top: drumTop
                }
              ]
            : []),
          ...cx.wings.map(w => ({ ring: w.ring, top: w.floors * fh }))
        ],
        lift,
        SCAFFOLD_OUT
      ),
    [cx, H, drumTop, R, fh, lift, wheelOn]
  );

  // the rooftop party on the annex, on its longest stretch clear of the drum
  const deck = React.useMemo(() => {
    const wing = cx.wings[0];
    if (!wing) return null;
    const spot = deckSpot(
      wing.ring,
      wheelOn ? { x: cx.drum.x, z: cx.drum.z, r: R } : null
    );
    return spot && { spot, y: wing.floors * fh + 0.8 };
  }, [cx, wheelOn, R, fh]);
  const deckRig = React.useMemo<DeckRig>(() => ({ k: 0, crowd: 0 }), []);

  // balloons tied at the deck's corners, a few let go from there; confetti (off by default)
  // over the whole complex
  const partyRig = React.useMemo<PartyRig>(() => ({ k: 0 }), []);
  const party = React.useMemo(() => {
    const anchors: XYZ[] = [];
    const release: XYZ[] = [];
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
        const p: XYZ = [
          spot.x + x * cs + z * sn,
          y + 1.4,
          spot.z - x * sn + z * cs
        ];
        anchors.push(p);
        release.push(p);
      }
    }
    return {
      anchors,
      release,
      area: {
        x: cx.drum.x,
        z: cx.drum.z,
        r: R + 18,
        top: H + 25,
        bottom: 2
      },
      colors: [BRAND, "#FFFFFF", "#16181B", "#F2C94C", BRAND, "#FFFFFF"]
    };
  }, [cx, R, deck, H]);
  const deckColors = React.useMemo<DeckColors>(
    () => ({
      wood: c.wood,
      brand: BRAND,
      planter: "#2C2F34",
      glass: "#BFE3F2",
      bulbs: c.bulbs,
      shirts: [
        "#E8412F",
        "#F9C623",
        "#2E6FD8",
        "#FFFFFF",
        "#E85A9B",
        "#1FB5A8",
        BRAND,
        "#16181B"
      ],
      skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
      pants: "#3A4150"
    }),
    [c.wood, c.bulbs]
  );

  const geo = React.useMemo(() => {
    const drumBody = new THREE.CylinderGeometry(1, 1, 1, cx.drum.facets)
      .translate(0, 0.5, 0)
      .toNonIndexed();
    drumBody.computeVertexNormals();
    const drumBand = new THREE.CylinderGeometry(
      1.004,
      1.004,
      1,
      cx.drum.facets,
      1,
      true
    );
    const wings = cx.wings.map(w => ({
      body: prismOf(w.ring),
      cap: prismOf(offsetRing(w.ring, 0.3)),
      band: prismOf(offsetRing(w.ring, 0.08))
    }));
    return { drumBody, drumBand, wings };
  }, [cx]);
  React.useEffect(
    () => () => {
      geo.drumBody.dispose();
      geo.drumBand.dispose();
      geo.wings.forEach(w => Object.values(w).forEach(g => g.dispose()));
    },
    [geo]
  );
  const flagGeo = React.useMemo(() => pennant(), []);
  React.useEffect(() => () => flagGeo.dispose(), [flagGeo]);
  const unitBox = React.useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  React.useEffect(() => () => unitBox.dispose(), [unitBox]);

  const rouletteColors = React.useMemo<RouletteColors>(
    () => ({
      bowl: c.bowl,
      track: c.track,
      rim: c.rim,
      pocketA: c.pocketA,
      pocketB: c.pocketB,
      zero: c.zero,
      cone: c.cone,
      chrome: c.chrome,
      name: c.text
    }),
    [
      c.bowl,
      c.track,
      c.rim,
      c.pocketA,
      c.pocketB,
      c.zero,
      c.cone,
      c.chrome,
      c.text
    ]
  );

  const paths = React.useMemo(
    () =>
      SITES.map(s => ({
        in: pathOf([...s.in, [s.at[0], s.at[1]]]),
        out: pathOf([[s.at[0], s.at[1]], ...s.out])
      })),
    []
  );

  // cranes: A behind the tower's west end, B in the courtyard east of the annex (it lowers the wheel)
  const craneA = React.useMemo(() => craneRig(), []);
  const craneB = React.useMemo(() => craneRig(), []);
  const craneAAt = toWorld(f, -f.L / 2 + 8, -f.D / 2 - 4);
  const craneBAt: XZ = [CRANE_B[0], -CRANE_B[1]];
  const craneBReach = Math.hypot(
    cx.drum.x - craneBAt[0],
    cx.drum.z - craneBAt[1]
  );
  const wheel = React.useMemo(() => rouletteRig(), []);

  const oldRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const towerRef = React.useRef<THREE.Group>(null);
  const bodyRef = React.useRef<THREE.Mesh>(null);
  const capRef = React.useRef<THREE.Mesh>(null);
  const towerBandRef = React.useRef<THREE.Mesh>(null);
  const drumRef = React.useRef<THREE.Group>(null);
  const drumBodyRef = React.useRef<THREE.Mesh>(null);
  const drumBandRef = React.useRef<THREE.Mesh>(null);
  const wingRefs = React.useRef<(THREE.Group | null)[]>([]);
  const winRef = React.useRef<THREE.InstancedMesh>(null);
  const scafRef = React.useRef<THREE.InstancedMesh>(null);
  const flagRef = React.useRef<THREE.Group>(null);
  const letterRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const pinRef = React.useRef<THREE.Group>(null);
  const ringRef = React.useRef<THREE.Mesh>(null);
  const ringMat = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: BRAND,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false
      }),
    []
  );
  React.useEffect(() => () => ringMat.dispose(), [ringMat]);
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
        new THREE.Color(c.steel),
        new THREE.Color(c.boards)
      ]),
    [scaffold, c.steel, c.boards]
  );

  const anim = React.useMemo<HeroAnim>(() => {
    const x = new Float32Array(LETTERS + 40);
    x[PIN] = 1;
    return {
      p: 0,
      x,
      v: new Float32Array(LETTERS + 40),
      top: oldTop,
      pin: 1
    };
  }, [oldTop]);
  React.useEffect(() => {
    anims.set(hero, anim);
    return () => {
      anims.delete(hero);
    };
  }, [hero, anim]);

  // construction moves in steps (a timelapse); the wheel, ball and flag live on the life clock
  const st = React.useMemo(
    () => ({
      acc: 0,
      life: 0,
      lifeAcc: 0,
      spin: 0,
      ball: 0,
      ballOn: false,
      tmp: [0, 0, 0],
      // the slot exit: its clock (0..1) and length, whether it's on, whether the casino is gone
      exit: 0,
      exitTime: 1,
      exiting: false,
      gone: false,
      // the ball, once it flies out of the wheel: where it is and how fast (wheel space)
      ballFly: false,
      bp: new THREE.Vector3(),
      bv: new THREE.Vector3()
    }),
    []
  );

  const build = (p: number, dt: number) => {
    const x = anim.x;
    const v = anim.v;
    const w = Math.PI * 2 * c.popSpeed;
    const zeta = 1 - c.bounce * 0.8;
    const pop = (slot: number, on: boolean) => {
      spring(x, v, slot, on ? 1 : 0, dt, w, zeta);
      return Math.max(x[slot], 0);
    };
    const shown = (o: THREE.Object3D | null, k: number) => {
      if (!o) return;
      o.visible = k > 0.001;
      o.scale.setScalar(Math.max(k, 0.001));
    };

    // the old buildings come down floor by floor
    const oldFloors = Math.max(1, Math.round(oldTop / fh));
    const demo = frac(DEMO_FROM, DEMO_TO, p);
    const keep = demo >= 1 ? 0 : 1 - Math.floor(demo * oldFloors) / oldFloors;
    for (const m of oldRefs.current) {
      if (!m) continue;
      m.visible = keep > 0;
      m.scale.y = Math.max(keep, 0.001);
    }

    // one floor clock for the whole complex
    const F =
      p < GROW_FROM
        ? 0
        : Math.min(
            towerFloors,
            Math.ceil(frac(GROW_FROM, GROW_TO, p) * towerFloors)
          );
    const towerTop = F * fh;
    const drumNow = Math.min(F, drumFloors) * fh;
    if (towerRef.current) towerRef.current.visible = F > 0;
    if (bodyRef.current) {
      bodyRef.current.scale.set(f.L, Math.max(towerTop, 0.001), f.D);
      bodyRef.current.position.y = towerTop / 2;
    }
    if (capRef.current) capRef.current.position.y = towerTop + 0.4;
    if (drumRef.current) drumRef.current.visible = drumNow > 0;
    if (drumBodyRef.current)
      drumBodyRef.current.scale.set(R, Math.max(drumNow, 0.001), R);
    cx.wings.forEach((wing, i) => {
      const g = wingRefs.current[i];
      if (!g) return;
      const top = Math.min(F, wing.floors) * fh;
      g.visible = top > 0;
      const [body, cap] = g.children;
      body.scale.y = Math.max(top, 0.001);
      cap.position.y = top;
    });
    if (winRef.current)
      winRef.current.count = windows.cum[Math.min(F, windows.cum.length - 1)];

    // one scaffold, a lift over the floors, off again top-down
    let levels = 0;
    if (c.scaffold && p >= GROW_FROM) {
      if (p < SCAFFOLD_DOWN_FROM) levels = Math.ceil((towerTop + 1) / lift) + 1;
      else
        levels = Math.ceil(
          (1 - frac(SCAFFOLD_DOWN_FROM, SCAFFOLD_DOWN_TO, p)) * scaffold.levels
        );
    }
    levels = Math.min(levels, scaffold.levels);
    if (scafRef.current) scafRef.current.count = scaffold.cum[levels];

    // the drum tops out, its rim pops on, crane B lowers the rotor, then the turret, the
    // diamonds, the ball
    const drumDone =
      GROW_FROM + ((GROW_TO - GROW_FROM) * drumFloors) / towerFloors;
    const bowlAt = drumDone + BOWL_AFTER;
    const rotorFrom = bowlAt + 0.01;
    const rotorTo = rotorFrom + ROTOR_LOWER;
    shown(wheel.bowl, pop(BOWL, wheelOn && p >= bowlAt));
    const lowered = smooth(rotorFrom, rotorTo, p);
    const rotorY = (1 - lowered) * 0.7 * R;
    if (wheel.rotor) {
      wheel.rotor.visible = wheelOn && p >= rotorFrom;
      wheel.rotor.position.y = rotorY;
    }
    shown(wheel.turret, pop(TURRET, wheelOn && p >= rotorTo));
    for (let i = 0; i < 8; i++) {
      const k = pop(DIAMONDS + i, wheelOn && p >= rotorTo + 0.005 * i);
      const d = wheel.diamonds[i];
      if (!d) continue;
      d.visible = k > 0.001;
      d.scale.y = 0.014 * R * Math.max(k, 0.001);
    }
    st.ballOn = wheelOn && c.ball && p >= rotorTo + 0.05;
    if (wheel.ball && !st.ballOn) wheel.ball.visible = false;

    // cranes: masts first, swinging over the floors, B over the drum to lower the rotor, down last
    let up = 0;
    if (c.cranes && p > 0) {
      if (p < CRANE_DOWN_FROM) up = frac(0, CRANE_UP, p);
      else up = 1 - frac(CRANE_DOWN_FROM, CRANE_DOWN_TO, p);
    }
    const [ax, az] = craneAAt;
    const toTower = Math.atan2(-(f.cz - az), f.cx - ax);
    setCrane(
      craneA,
      up,
      toTower + 0.5 * Math.sin(p * 23),
      14 + 8 * Math.sin(p * 13),
      Math.min(towerTop + 6, craneA.height - 3)
    );
    const [bx, bz] = craneBAt;
    const toDrum = Math.atan2(-(cx.drum.z - bz), cx.drum.x - bx);
    const lowering = p >= rotorFrom - 0.04 && p <= rotorTo;
    setCrane(
      craneB,
      up,
      lowering ? toDrum : toDrum + 0.45 * Math.sin(p * 19),
      lowering ? craneBReach : craneBReach * (0.6 + 0.25 * Math.sin(p * 11)),
      lowering && p >= rotorFrom
        ? Math.min(drumTop + rotorY + 0.18 * R, craneB.height - 2)
        : Math.min(drumNow + 6, craneB.height - 3)
    );

    // trucks roll in one after another, park, and roll out at the end
    for (let i = 0; i < SITES.length; i++) {
      const g = truckRefs.current[i];
      if (!g) continue;
      const a0 = 0.008 + 0.028 * i;
      const a1 = a0 + 0.1;
      const l0 = 0.8 + 0.022 * i;
      const l1 = l0 + 0.08;
      const show = c.trucks && p > a0 && p < l1;
      g.visible = show;
      if (!show) continue;
      const o = st.tmp;
      if (p < l0) {
        const u = smooth(a0, a1, p);
        along(paths[i].in, u, o);
        if (u >= 1) o[2] = THREE.MathUtils.degToRad(SITES[i].at[2]);
      } else along(paths[i].out, smooth(l0, l1, p), o);
      g.position.set(o[0], ROAD_Y, -o[1]);
      g.rotation.y = o[2];
    }

    // the logo pops out letter by letter, the flag goes up, the accent lines light, the pin drops
    const n = logo.letters.length;
    for (let i = 0; i < n; i++) {
      const at = LOGO_FROM + ((LOGO_TO - LOGO_FROM) * i) / Math.max(n - 1, 1);
      const k = pop(LETTERS + i, p >= at);
      const m = letterRefs.current[i];
      if (!m) continue;
      m.visible = k > 0.001;
      m.scale.set(
        logoScale * k,
        logoScale * k,
        c.logoDepth * Math.max(k, 0.001)
      );
    }
    const flagK = pop(FLAG, c.flag && p >= FLAG_AT);
    shown(flagRef.current, flagK);
    if (flagRef.current) flagRef.current.position.y = towerTop;
    const accentK = pop(ACCENT, p >= ACCENT_AT);
    const bands = [
      towerBandRef.current,
      drumBandRef.current,
      ...wingRefs.current.map(g => g?.children[2] ?? null)
    ];
    for (const b of bands) {
      if (!b) continue;
      b.visible = accentK > 0.001;
      b.scale.y = 0.45 * Math.max(accentK, 0.001);
    }
    deckRig.k = pop(DECK, c.deck && p >= DECK_AT);
    partyRig.k = pop(PARTY, p >= PARTY_AT);
    deckRig.crowd = frac(CROWD_FROM, CROWD_TO, p);
    const pin = pop(PIN, p < LOGO_FROM);
    anim.pin = pin;
    anim.top = F > 0 ? towerTop : oldTop * keep;
    shown(pinRef.current, pin);
    if (pinRef.current) pinRef.current.position.y = anim.top + 4;
  };

  // the wheel turns, the ball runs its laps and drops into a pocket, the flag waves
  const live = (dt: number) => {
    st.life += dt;
    const omega = (c.rpm * Math.PI * 2) / 60;
    if (!st.exiting) st.spin += omega * dt;
    if (wheel.rotor) wheel.rotor.rotation.y = st.spin;
    const ball = wheel.ball;
    if (ball && st.ballOn && !st.ballFly) {
      // one game every 12 s: laps against the wheel, spirals in, rides in a pocket
      const PERIOD = 12;
      const ph = (st.life % PERIOD) / PERIOD;
      let wb: number;
      let r: number;
      let y: number;
      if (ph < 0.55) {
        wb = -(1.6 - 1.1 * (ph / 0.55));
        r = BALL_TRACK;
        y = BALL_TRACK_Y;
      } else if (ph < 0.68) {
        const u = (ph - 0.55) / 0.13;
        wb = -0.5 + (omega + 0.5) * u;
        r = BALL_TRACK + (BALL_POCKET - BALL_TRACK) * u;
        y = BALL_TRACK_Y + (BALL_POCKET_Y - BALL_TRACK_Y) * u;
      } else {
        wb = omega;
        r = BALL_POCKET;
        y = BALL_POCKET_Y;
      }
      st.ball += wb * dt;
      ball.visible = true;
      ball.position.set(
        Math.cos(st.ball) * r * R,
        (y + BALL_SIZE) * R,
        -Math.sin(st.ball) * r * R
      );
    }
    if (flagRef.current?.visible)
      wave(flagGeo, c.flagSize, c.flagSize * 0.6, st.life);
    for (const d of mixerRefs.current) if (d) d.rotation.x += dt * 2.5;
  };

  /*
   * Going down the slot, every frame on its own clock (st.exit, 0..1): the wheel spins up hard,
   * the ball flies out in an arc, the deck and the party pop away, then the whole complex (tower,
   * drum, wings, all their windows) drops into the ground, faster and faster, a green ring glowing
   * round the drum's foot, and the old blocks rise back up as it goes.
   */
  const sinkables = () => [
    towerRef.current,
    drumRef.current,
    winRef.current,
    ...wingRefs.current
  ];
  const endExit = (gone: boolean) => {
    st.exiting = false;
    st.gone = gone;
    st.ballFly = false;
    for (const o of sinkables()) if (o) o.position.y = 0;
    if (wheel.ball) wheel.ball.scale.setScalar(1);
    if (ringRef.current) ringRef.current.visible = false;
    if (gone) {
      // nothing left to pop back out: the springs start from nothing next time
      anim.x.fill(0);
      anim.v.fill(0);
      st.acc = 1e3;
    }
  };
  const slotExit = (dt: number) => {
    st.exit = Math.min(1, st.exit + dt / st.exitTime);
    const e = st.exit;
    // the wheel spins up hard
    const base = (c.rpm * Math.PI * 2) / 60;
    st.spin += THREE.MathUtils.lerp(base, 16, smooth(0, 0.45, e)) * dt;
    if (wheel.rotor) wheel.rotor.rotation.y = st.spin;
    // the whole complex drops into the ground, faster and faster
    const k = THREE.MathUtils.clamp((e - 0.22) / 0.78, 0, 1);
    const depth = (H + c.pole + 6) * k * k;
    for (const o of sinkables()) if (o) o.position.y = -depth;
    // the ball flies out of the wheel in an arc, held to its course as the drum drops
    const ball = wheel.ball;
    if (ball && st.ballOn) {
      if (!st.ballFly && e >= 0.1) {
        st.ballFly = true;
        st.bp.copy(ball.position);
        const r = Math.hypot(st.bp.x, st.bp.z) || 1;
        st.bv.set((st.bp.x / r) * 0.9 * R, 1.4 * R, (st.bp.z / r) * 0.9 * R);
      }
      if (st.ballFly) {
        st.bv.y -= 2.2 * R * dt;
        st.bp.addScaledVector(st.bv, dt);
        ball.visible = true;
        ball.position.set(st.bp.x, st.bp.y + depth, st.bp.z);
        ball.scale.setScalar(3.5);
      }
    }
    // the party pops away first
    const party = Math.max(0, 1 - e / 0.12);
    deckRig.k = Math.min(deckRig.k, party);
    partyRig.k = Math.min(partyRig.k, party);
    // a green ring glows round the drum's foot while it goes
    const ring = ringRef.current;
    if (ring) {
      ring.visible = e > 0.2 && e < 1;
      ring.scale.setScalar(1 + 0.08 * Math.sin(e * 40));
      ringMat.opacity =
        0.9 * Math.min(1, (e - 0.2) / 0.1) * (1 - smooth(0.85, 1, e));
    }
    // the old blocks rise back up as the casino goes
    const back = smooth(0.78, 1, e);
    for (const m of oldRefs.current) {
      if (!m) continue;
      m.visible = back > 0;
      m.scale.y = Math.max(back, 0.001);
    }
    if (e >= 1) endExit(true);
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
    const leaving = target < anim.p - 1e-4;
    if (
      !st.exiting &&
      !st.gone &&
      leaving &&
      anim.p >= 0.9 &&
      c.slot &&
      wheelOn &&
      !motion.reduced
    ) {
      // on a long hop it's down by the end of the camera's glide out
      const nav = navRef.current;
      const trip = tripNow(nav);
      st.exitTime =
        trip.long && nav.from === stop
          ? Math.min(c.slotTime, Math.max(trip.secs * trip.outK, 0.5))
          : c.slotTime;
      st.exiting = true;
      st.exit = 0;
      st.ballFly = false;
    }
    // coming back while it's going down or gone: back to the construction, from where it is
    if ((st.exiting || st.gone) && target > anim.p + 1e-4) endExit(false);
    st.acc += dt;
    if (st.acc >= (c.steps > 0 ? 1 / c.steps : 0)) {
      // while it goes down the slot the complex stays whole; once gone, only the old blocks
      build(st.exiting ? 1 : st.gone ? 0 : anim.p, st.acc);
      st.acc = 0;
    }
    if (st.exiting) slotExit(dt);
    st.lifeAcc += motion.reduced ? 0 : dt;
    if (clock.tick) {
      live(st.lifeAcc);
      st.lifeAcc = 0;
    }
  }, -1);

  const flagX = f.L / 2 - 2.5;
  const flagZ = -f.D / 2 + 2.5;
  return (
    <group>
      {/* the plain city buildings, until they come down */}
      {[hero.geometry, ...hero.annexes.map(a => a.geometry)].map((g, i) => (
        <mesh
          key={i}
          ref={m => {
            oldRefs.current[i] = m;
          }}
          geometry={g}
          material={oldMat}
          castShadow
          receiveShadow
        />
      ))}

      {/* the tower, in its own frame */}
      <group position={[f.cx, 0, f.cz]} rotation-y={f.rot}>
        <group ref={towerRef} visible={false}>
          <mesh
            ref={bodyRef}
            geometry={unitBox}
            material={mats.body}
            castShadow
            receiveShadow
          />
          <mesh
            ref={capRef}
            geometry={unitBox}
            material={mats.trim}
            scale={[f.L + 0.6, 0.8, f.D + 0.6]}
            castShadow
          />
          <mesh
            ref={towerBandRef}
            geometry={unitBox}
            material={mats.accent}
            position={[0, H - 1, 0]}
            scale={[f.L + 0.14, 0.45, f.D + 0.14]}
            visible={false}
          />
          {logo.letters.map((l, i) => (
            <mesh
              key={`${c.text}${i}`}
              ref={m => {
                letterRefs.current[i] = m;
              }}
              geometry={l.geometry}
              position={[l.x * logoScale, logoY + l.y * logoScale, f.D / 2]}
              visible={false}
              castShadow
            >
              <meshLambertMaterial
                ref={glowRef(c.logoColor, 1)}
                color={c.logoColor}
                emissive={c.logoColor}
                emissiveIntensity={c.logoGlow}
              />
            </mesh>
          ))}
          <group ref={flagRef} position={[flagX, H, flagZ]} visible={false}>
            <mesh position={[0, c.pole / 2, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.22, c.pole, 8]} />
              <meshLambertMaterial color="#D8DBDE" />
            </mesh>
            <mesh
              geometry={flagGeo}
              position={[0.2, c.pole - c.flagSize * 0.32, 0]}
              castShadow
            >
              <meshLambertMaterial
                color={c.flagColor}
                emissive={c.flagColor}
                emissiveIntensity={0.2}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>
        {look.pins && (
          <HeroPin
            ref={pinRef}
            color={hero.color}
            position={[0, oldTop + 4, 0]}
          />
        )}
      </group>

      {/* the drum with the roulette on its roof */}
      {wheelOn && (
        <group
          ref={drumRef}
          position={[cx.drum.x, 0, cx.drum.z]}
          visible={false}
        >
          <mesh
            ref={drumBodyRef}
            geometry={geo.drumBody}
            material={mats.body}
            castShadow
            receiveShadow
          />
          <mesh
            ref={drumBandRef}
            geometry={geo.drumBand}
            material={mats.accent}
            position={[0, drumTop - 1, 0]}
            scale={[R, 0.45, R]}
            visible={false}
          />
          <group position={[0, drumTop, 0]}>
            <RouletteTop
              R={R}
              colors={rouletteColors}
              glow={c.rimGlow}
              rig={wheel}
              unitBox={unitBox}
            />
          </group>
        </group>
      )}

      {/* the slot exit's green ring round the drum's foot */}
      {wheelOn && (
        <mesh
          ref={ringRef}
          position={[cx.drum.x, 0.5, cx.drum.z]}
          rotation-x={Math.PI / 2}
          material={ringMat}
          visible={false}
        >
          <torusGeometry args={[R + 1.2, 1.2, 8, 64]} />
        </mesh>
      )}

      {/* the annexes */}
      {cx.wings.map((wing, i) => (
        <group
          key={i}
          ref={g => {
            wingRefs.current[i] = g;
          }}
          visible={false}
        >
          <mesh
            geometry={geo.wings[i].body}
            material={mats.body}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={geo.wings[i].cap}
            material={mats.trim}
            scale={[1, 0.8, 1]}
            castShadow
          />
          <mesh
            geometry={geo.wings[i].band}
            material={mats.accent}
            position={[0, wing.floors * fh - 1, 0]}
            scale={[1, 0.45, 1]}
            visible={false}
          />
        </group>
      ))}

      {deck && (
        <RooftopDeck
          spot={deck.spot}
          y={deck.y}
          colors={deckColors}
          people={c.people}
          bpm={c.bpm}
          rig={deckRig}
        />
      )}

      {(c.balloons || c.confetti) && (
        <Party
          anchors={c.balloons ? party.anchors : []}
          release={c.balloons ? party.release : []}
          area={party.area}
          colors={party.colors}
          confetti={c.confetti}
          floaters={12}
          rig={partyRig}
        />
      )}

      {/* every window of the complex, and the one scaffold round it */}
      <instancedMesh
        key={`w${windows.colors.length}`}
        ref={winRef}
        args={[unitBox, mats.windows, Math.max(windows.colors.length, 1)]}
        frustumCulled={false}
      />
      <instancedMesh
        key={`s${scaffold.colors.length}`}
        ref={scafRef}
        args={[unitBox, undefined, Math.max(scaffold.colors.length, 1)]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial />
      </instancedMesh>

      <Crane
        position={[craneAAt[0], 0, craneAAt[1]]}
        height={H + 10}
        jib={30}
        color={c.craneColor}
        rig={craneA}
        unitBox={unitBox}
      />
      <Crane
        position={[craneBAt[0], 0, craneBAt[1]]}
        height={drumTop + 0.7 * R + 8}
        jib={Math.ceil(craneBReach + 6)}
        color={c.craneColor}
        rig={craneB}
        unitBox={unitBox}
      />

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
    </group>
  );
};
