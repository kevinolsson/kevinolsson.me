import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import logoSvg from "./assets/ubiquiti-logomark.svg?raw";
import wordSvg from "./assets/ubiquiti-wordmark.svg?raw";
import uSvg from "./assets/ubiquiti-u.svg?raw";
import { CityBuilding, Hero, hash, normalizePolygon } from "./cityGeometry";
import { useBuildingMaterial } from "./buildingMaterial";
import { Look } from "./CameraRig";
import { Nav } from "./nav";
import { motion, useLifeClock } from "./lifeClock";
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
  pathOf,
  ringArea,
  scaffoldAround,
  setCrane,
  Truck,
  TruckKind,
  XZ
} from "./construction";
import { svgLetters } from "./heroLetters";
import { tripNow } from "./flight";
import { Crowd, CrowdRig, Person } from "./people";

/*
 * Ubiquiti, exaggerated: the Epicenter block 30% taller and white, the whole building one giant
 * UniFi Toolless Mini Rack. Light aluminium all round: slim posts at the corners, a rim round the
 * roof (the top tray) with two big carry handles standing on it, three bars along each side, posts
 * at the back corners and a caster under each corner. The south side is the rack's open front, out
 * to the corners and up to the rim, full of sleek metal UniFi gear, top to bottom: the gateway with
 * a wide screen and graph, a patch panel over a switch three times (a short blue cable from every
 * keystone down into the port under it, the switches' ports lit in Etherlighting colors), the NAS
 * with its drive bays, the UPS and the power strip, each with its LCM (a blue screen with the U)
 * at the left. Blue cables run down the right side, coils hang there, and two technicians patch
 * from a window cleaner's gondola hung off the rim.
 * On the roof, the back half is a wood deck with a round pavilion at its left (a glass drum under a
 * giant UniFi access point turned dome up, its light ring and a small grey U), loungers, sofa
 * corners and people; the front half is a giant LCM lying on the roof, a silver bezel round a blue
 * screen with the U and UBIQUITI raised on it, glowing once the lights come on.
 *
 * Arriving plays the construction: trucks and cranes, the old block down floor by floor, the
 * building and the frames up on one floor clock inside one scaffold, the pavilion on the roof, the
 * gear sliding into the rack from the front, cables growing in, lights on (the Etherlighting sweeps
 * across), the scaffold off, the roof screen in and its letters popping up, then the deck and people
 * walking out. Owns the "Ubiquiti" folder.
 */

const UI_BLUE = "#006FFF";

// Steps along the build progress p.
const CRANE_UP = 0.05;
const DEMO_FROM = 0.02;
const DEMO_TO = 0.1;
const GROW_FROM = 0.1;
const GROW_TO = 0.42;
const DRUM_FROM = 0.42;
const DRUM_TO = 0.5;
const DOME_AT = 0.51;
const GEAR_STEP = 0.026; // a unit slides in this long, once the frame has grown past it
const CABLES_FROM = 0.6;
const CABLES_TO = 0.7;
const LIGHTS_AT = 0.7;
const SCAFFOLD_DOWN_FROM = 0.64;
const SCAFFOLD_DOWN_TO = 0.76;
const LOGO_FROM = 0.7;
const LOGO_TO = 0.8;
const PANEL_AT = 0.68;
const DECK_AT = 0.78;
const FURNITURE_AT = 0.81;
const CROWD_FROM = 0.84;
const CROWD_TO = 0.96;
const CRANE_DOWN_FROM = 0.78;
const CRANE_DOWN_TO = 0.86;
const TRUCKS_OUT = 0.8;
const ROAD_Y = 1.0;
// spring slots
const PIN = 0;
const DECK = 2;
const FURNITURE = 3;
const PANEL = 4;
const LOGO = 5;
// the toolless frame: the rim round the roof, the carry handles on it
const RIM_H = 1;
const RIM_W = 0.8;
const HANDLE_W = 22;
const HANDLE_H = 3.6;

/*
 * The site, in map meters (x east, y north): trucks park on the street along the front, on the
 * street up the east side and on the one up the west side; cranes stand behind the block and on
 * the east street. Spots are x, y, heading (° from east), with the way in; they leave the way
 * they came.
 */
const SOUTH_IN = [
  [300, 68],
  [346, 90]
];
const EAST_IN = [
  [452, 21],
  [445, 115]
];
const WEST_IN = [
  [357, 21],
  [346, 90],
  [341, 121]
];
const back = (pts: number[][]) => [...pts].reverse();
const SITES: { kind: TruckKind; at: number[]; in: number[][] }[] = [
  { kind: "mixer", at: [364, 94.4, 14], in: SOUTH_IN },
  { kind: "flatbed", at: [380, 98.3, 14], in: SOUTH_IN },
  { kind: "dump", at: [444, 132, 95], in: EAST_IN },
  { kind: "mixer", at: [442.4, 152, 95], in: EAST_IN },
  { kind: "flatbed", at: [337.4, 139, 101], in: WEST_IN }
];
const CRANES: XZ[] = [
  [385, 194],
  [448, 172]
];

const MARK = svgLetters(logoSvg);
const WORD = svgLetters(wordSvg);
// the U from the Ubiquiti logo (the one beside the wordmark), not the small one on the gear
const BIG_U = svgLetters(uSvg);

/*
 * The rack's gear, top to bottom, as shares of the rack's height: the gateway (2U), then a patch
 * panel over a switch, three times (the cables drop straight from one into the other), the NAS
 * (2U), the UPS (2U) and the power strip. The best looking gear is on top, where it shows. Each unit's front is laid out here: the LCM (a blue screen with the U) at
 * its left, then ports, drive bays or vents.
 */
type UnitKind = "patch" | "switch" | "gateway" | "nas" | "ups" | "pdu";
const STACK: [UnitKind, number][] = [
  ["gateway", 0.12],
  ["patch", 0.08],
  ["switch", 0.08],
  ["patch", 0.08],
  ["switch", 0.08],
  ["patch", 0.08],
  ["switch", 0.08],
  ["nas", 0.14],
  ["ups", 0.11],
  ["pdu", 0.05]
];
const COLS = 32; // ports in a switch row, in groups of eight (one light color each)
const GROUP = 8;
const OFF = "#2A2D31"; // a light that's off

// a box: center x, y, z, then size x, y, z
type Box = [number, number, number, number, number, number];
// a light: kind 0 an Etherlighting port, 1 status, 2 drive bay, 3 battery, 4 outlet;
// vlan picks its color, col orders the sweep when they come on
interface Glow {
  kind: number;
  vlan: number;
  col: number;
}
interface RackUnit {
  kind: UnitKind;
  y0: number;
  h: number;
  dark: Box[];
  plates: Box[];
  screens: Box[];
  // a U on a screen: x, y, size
  marks: [number, number, number][];
  glowBoxes: Box[];
  glows: Glow[];
  // the gateway screen's traffic graph, each bar at full height
  bars: { x: number; y: number; w: number; h: number }[];
}

const rackLayout = (
  Wi: number,
  rail: number,
  yB: number,
  yT: number,
  zf: number
) => {
  const hIn = yT - yB;
  const used = STACK.reduce((sum, [, k]) => sum + k, 0);
  const gap = (hIn * (1 - used)) / (STACK.length + 1);
  const x0 = -Wi / 2;
  const x1 = Wi / 2;
  const lcmOf = (h: number) => Math.min(h * 0.7, 3.4);
  // the port columns, shared by the switches and the patch panels over them
  const swH = hIn * (STACK.find(([k]) => k === "switch")?.[1] ?? 0.1);
  const pa = x0 + 1.2 + lcmOf(swH) + 1.8;
  const pb = x1 - 8.5;
  const g = 1.4;
  const pitch = (pb - pa - g * (COLS / GROUP - 1)) / COLS;
  const colX = (i: number) =>
    pa + pitch * (i + 0.5) + g * Math.floor(i / GROUP);
  const units: RackUnit[] = [];
  let y = yT - gap;
  let switches = 0;
  for (const [kind, share] of STACK) {
    const h = hIn * share;
    y -= h;
    const y0 = y;
    y -= gap;
    const u: RackUnit = {
      kind,
      y0,
      h,
      dark: [],
      plates: [],
      screens: [],
      marks: [],
      glowBoxes: [],
      glows: [],
      bars: []
    };
    const ym = y0 + h / 2;
    const zd = zf + 0.06; // details on the front
    const glow = (b: Box, k: number, vlan = 0, col = 0) => {
      u.glowBoxes.push(b);
      u.glows.push({ kind: k, vlan, col });
    };
    // the ears over the rails, two screws in each
    for (const sd of [-1, 1]) {
      const ex = sd * (Wi / 2 + rail / 2);
      u.plates.push([ex, ym, zf + 0.1, rail + 0.1, h * 0.94, 0.2]);
      for (const k of [0.22, 0.78])
        u.dark.push([ex, y0 + h * k, zf + 0.23, 0.42, 0.42, 0.06]);
    }
    // the LCM at the left: a square blue screen with the U; returns its right edge
    const lcm = () => {
      const sz = lcmOf(h);
      u.screens.push([x0 + 1.2 + sz / 2, ym, zf + 0.08, sz, sz, 0.16]);
      u.marks.push([x0 + 1.2 + sz / 2, ym, sz * 0.58]);
      return x0 + 1.2 + sz;
    };
    if (kind === "patch") {
      for (let i = 0; i < COLS; i++)
        u.dark.push([colX(i), ym, zd, pitch * 0.74, h * 0.42, 0.12]);
    } else if (kind === "switch") {
      lcm();
      const ph = h * 0.3;
      const pw = pitch * 0.8;
      [0.69, 0.31].forEach((r, row) => {
        for (let i = 0; i < COLS; i++) {
          const vlan = (Math.floor(i / GROUP) + switches * 2) % 4;
          glow([colX(i), y0 + h * r, zd, pw, ph, 0.1], 0, vlan, i + row * 3);
          // the jacks show in the bottom row; the top row's are plugged
          if (row === 1)
            u.dark.push([
              colX(i),
              y0 + h * r - ph * 0.1,
              zd + 0.06,
              pw * 0.55,
              ph * 0.5,
              0.06
            ]);
        }
      });
      // four SFP+ cages, two by two, a light by each
      for (let k = 0; k < 4; k++) {
        const sx = x1 - 6.6 + (k % 2) * 2.4;
        const sy = y0 + h * (k < 2 ? 0.69 : 0.31);
        u.dark.push([sx, sy, zd, 2, ph * 0.8, 0.1]);
        glow([sx + 1.25, sy + ph * 0.25, zd, 0.3, 0.3, 0.08], 1, 0, k);
      }
      switches++;
    } else if (kind === "gateway") {
      // a wide screen: the U and a traffic graph
      const sz = lcmOf(h);
      const sw = sz * 3.2;
      u.screens.push([x0 + 1.2 + sw / 2, ym, zf + 0.08, sw, sz, 0.16]);
      u.marks.push([x0 + 1.2 + sz / 2, ym, sz * 0.5]);
      const bw = (sw - sz - 0.6) / 12;
      for (let k = 0; k < 12; k++)
        u.bars.push({
          x: x0 + 1.2 + sz + 0.3 + bw * (k + 0.5),
          y: ym - sz * 0.36,
          w: bw * 0.6,
          h: sz * 0.7
        });
      // a drive bay, vents, two rows of ports with their lights, two SFP+
      const xd = x0 + 1.2 + sw + 6;
      const ph = Math.min(h * 0.24, 1.1);
      u.plates.push([xd, ym, zd, 8, h * 0.6, 0.12]);
      u.dark.push([xd, ym - h * 0.12, zd + 0.07, 6, 0.3, 0.06]);
      for (let k = 0; k < 16; k++)
        u.dark.push([xd + 6 + k * 1.1, ym, zd, 0.36, h * 0.55, 0.06]);
      [0.66, 0.3].forEach(r => {
        for (let k = 0; k < 8; k++) {
          const px = x1 - 21 + k * 1.55;
          const py = y0 + h * r;
          u.dark.push([px, py, zd, 1.15, ph, 0.1]);
          glow([px + 0.45, py + ph / 2 + 0.25, zd, 0.3, 0.22, 0.08], 1, 0, k);
        }
      });
      for (let k = 0; k < 2; k++)
        u.dark.push([x1 - 6 + k * 2.4, ym, zd, 2, ph, 0.1]);
    } else if (kind === "nas" || kind === "ups") {
      const xa = lcm() + 2;
      const xb = x1 - 5;
      if (kind === "nas") {
        // seven drive bays, a light on each
        const bw = (xb - xa) / 7 - 0.6;
        for (let k = 0; k < 7; k++) {
          const bx = xa + ((xb - xa) / 7) * (k + 0.5);
          u.plates.push([bx, ym, zd, bw, h * 0.8, 0.14]);
          u.dark.push([bx, ym - h * 0.28, zd + 0.09, bw * 0.7, 0.4, 0.06]);
          glow(
            [bx + bw * 0.36, ym + h * 0.32, zd + 0.09, 0.4, 0.4, 0.06],
            2,
            0,
            k
          );
        }
      } else {
        // a vent grille, the battery lights beside it
        for (let k = 0; k < 5; k++)
          u.dark.push([
            (xa + xb) / 2,
            y0 + h * (0.24 + 0.13 * k),
            zd,
            xb - xa,
            0.34,
            0.06
          ]);
        for (let k = 0; k < 5; k++)
          glow(
            [xa - 1, y0 + h * (0.24 + 0.13 * k), zd, 0.45, 0.45, 0.06],
            3,
            0,
            k
          );
      }
      for (let k = 0; k < 3; k++)
        u.dark.push([x1 - 3.6 + k * 1.1, ym, zd, 0.36, h * 0.6, 0.06]);
    } else {
      // the power strip: outlets, a light over each
      const xa = lcm() + 2;
      const n = 16;
      const ow = (x1 - 3 - xa) / n;
      for (let k = 0; k < n; k++) {
        const ox = xa + ow * (k + 0.5);
        u.dark.push([ox, ym - h * 0.08, zd, ow * 0.6, h * 0.5, 0.1]);
        glow([ox, ym + h * 0.3, zd, 0.35, 0.22, 0.06], 4, 0, k);
      }
    }
    units.push(u);
  }
  return { units, colX, pitch };
};

// Static boxes as one instanced mesh; `tint` colors them all (lights get recolored from outside).
const Boxes = ({
  boxes,
  geometry,
  material,
  tint,
  onMesh
}: {
  boxes: Box[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  tint?: string;
  onMesh?: (m: THREE.InstancedMesh | null) => void;
}) => {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const col = new THREE.Color(tint ?? "#FFFFFF");
    boxes.forEach(([x, y, z, w, h, d], i) => {
      o.position.set(x, y, z);
      o.scale.set(w, h, d);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (tint) m.setColorAt(i, col);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [boxes, tint]);
  if (!boxes.length) return null;
  return (
    <instancedMesh
      key={boxes.length}
      ref={m => {
        ref.current = m;
        onMesh?.(m);
      }}
      args={[geometry, material, boxes.length]}
      frustumCulled={false}
    />
  );
};

const useUbiquitiControls = () =>
  useControls("Ubiquiti", {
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
        height: { value: 41, min: 20, max: 100, step: 1, label: "height (m)" },
        bay: {
          value: 4.2,
          min: 2,
          max: 10,
          step: 0.1,
          label: "window bay (m)"
        },
        walls: { value: "#F1F1EE", label: "walls" },
        trim: { value: "#C9CCD1", label: "roof edge" },
        glass: { value: "#9DB4C4", label: "windows" },
        lit: { value: "#FFE3A3", label: "lit windows" },
        litShare: {
          value: 0.15,
          min: 0,
          max: 1,
          step: 0.01,
          label: "lit share"
        }
      },
      { collapsed: true }
    ),
    "Roof screen": folder(
      {
        panel: { value: true, label: "screen on the roof" },
        panelColor: { value: "#1F6BFF", label: "screen" },
        bezel: { value: "#D7DBE0", label: "bezel" },
        bezelWidth: {
          value: 1.8,
          min: 0.4,
          max: 6,
          step: 0.1,
          label: "bezel (m)"
        },
        glow: { value: 0.35, min: 0, max: 1, step: 0.01, label: "glow" },
        textColor: { value: "#FFFFFF", label: "letters" },
        wordSize: {
          value: 9,
          min: 2,
          max: 20,
          step: 0.1,
          label: "wordmark height (m)"
        },
        showU: { value: true, label: "the U beside it" }
      },
      { collapsed: true }
    ),
    Rack: folder(
      {
        rackDepth: {
          value: 5,
          min: 2,
          max: 20,
          step: 0.5,
          label: "depth (m)"
        },
        sideWall: {
          value: 0,
          min: 0,
          max: 10,
          step: 0.5,
          label: "walls either side (m)"
        },
        frame: { value: "#D9DDE2", label: "frame (aluminium)" },
        steel: { value: "#B4BAC1", label: "back panel" },
        gear: { value: "#BEC4CB", label: "gear (metal)" },
        screen: { value: "#1F6BFF", label: "LCM screens" },
        cable: { value: "#2E6BFF", label: "cables" },
        ether1: { value: "#FF4FD8", label: "Etherlighting 1" },
        ether2: { value: "#33E1FF", label: "Etherlighting 2" },
        ether3: { value: "#FFC24A", label: "Etherlighting 3" },
        ether4: { value: "#9B7BFF", label: "Etherlighting 4" },
        handles: { value: true, label: "carry handles" },
        casters: { value: true, label: "casters" },
        techs: { value: true, label: "technicians" }
      },
      { collapsed: true }
    ),
    Pavilion: folder(
      {
        pavilion: { value: true, label: "access point pavilion" },
        apRadius: {
          value: 17,
          min: 6,
          max: 40,
          step: 0.5,
          label: "radius (m)"
        },
        drumFloors: {
          value: 2,
          min: 1,
          max: 6,
          step: 1,
          label: "floors under it"
        },
        apColor: { value: "#F7F7F5", label: "dome" },
        ring: { value: "#3B8BFF", label: "light ring" },
        drumColor: { value: "#9CC7E6", label: "glass" },
        mark: { value: "#BFC2C6", label: "U" },
        markSize: {
          value: 0.16,
          min: 0.1,
          max: 1,
          step: 0.01,
          label: "U size (of the dome)"
        },
        saucer: { value: true, label: "flies off like a saucer" },
        saucerTime: {
          value: 1,
          min: 0.4,
          max: 4,
          step: 0.05,
          label: "saucer take-off (s)"
        },
        wobble: {
          value: 0.14,
          min: 0,
          max: 0.5,
          step: 0.01,
          label: "saucer wobble"
        }
      },
      { collapsed: true }
    ),
    Deck: folder(
      {
        deck: { value: true, label: "roof deck" },
        deckWood: { value: "#B98A5E", label: "decking" },
        people: { value: 30, min: 0, max: 80, step: 1 }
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
type UbiquitiConfig = ReturnType<typeof useUbiquitiControls>;

type UV = [number, number];

// Keep the part of a polygon where f(p) >= 0 (f linear): Sutherland-Hodgman against one line.
const clip = (poly: UV[], f: (p: UV) => number): UV[] => {
  const out: UV[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
};

// A convex polygon pulled in by d from each of its edges.
const insetPoly = (poly: UV[], d: number) => {
  const sign = Math.sign(ringArea(poly as XZ[])) || 1;
  let out = poly;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nu = (-sign * (b[1] - a[1])) / len;
    const nv = (sign * (b[0] - a[0])) / len;
    out = clip(out, q => (q[0] - a[0]) * nu + (q[1] - a[1]) * nv - d);
  }
  return out;
};

// A beam: center, size, turned about y.
interface Beam {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
}

/*
 * The plan, in a frame turned like the front (the longest wall facing the camera): u along it to
 * the right, v out of it toward the camera. The rack fills the front, a few meters deep, between
 * thin walls at either end; the rest of the footprint is building: the two end walls and behind.
 */
interface Plan {
  ox: number;
  oz: number;
  yaw: number;
  // the rack's recess (frame coordinates)
  uS: number;
  uR: number;
  vB: number;
  vF: number;
  // the front wall's ends along u
  fu0: number;
  fu1: number;
  // the footprint, in the frame
  uv: UV[];
  parts: XZ[][];
}
const planOf = (
  b: CityBuilding,
  az: number,
  rackD: number,
  sideWall: number
): Plan => {
  const ring = normalizePolygon(b.r).outer.map(p => [p.x, -p.y] as XZ);
  const sign = Math.sign(ringArea(ring)) || 1;
  const cam: XZ = [Math.sin(az), Math.cos(az)];
  let yaw = az;
  let best = 0;
  let front: [XZ, XZ] = [ring[0], ring[1]];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 1) continue;
    const n: XZ = [(sign * (c[1] - a[1])) / len, (-sign * (c[0] - a[0])) / len];
    if (n[0] * cam[0] + n[1] * cam[1] < 0.3 || len <= best) continue;
    best = len;
    yaw = Math.atan2(n[0], n[1]);
    front = [a, c];
  }
  const ox = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const oz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const toUV = ([x, z]: XZ): UV => {
    const dx = x - ox;
    const dz = z - oz;
    return [dx * cs - dz * sn, dx * sn + dz * cs];
  };
  const toXZ = ([u, v]: UV): XZ => [ox + u * cs + v * sn, oz - u * sn + v * cs];
  const uv = ring.map(toUV);
  const vF = Math.max(...front.map(p => toUV(p)[1]));
  const fu = front.map(p => toUV(p)[0]);
  const fu0 = Math.min(...fu);
  const fu1 = Math.max(...fu);
  const v0 = Math.min(...uv.map(p => p[1]));
  const vB = vF - Math.min(rackD, vF - v0 - 4);
  // the footprint's right (side 1) or left (side -1) edge at a given v
  const edgeAt = (v: number, side: number) => {
    let m = -Infinity;
    for (let i = 0; i < uv.length; i++) {
      const a = uv[i];
      const c = uv[(i + 1) % uv.length];
      if ((a[1] - v) * (c[1] - v) > 0 || a[1] === c[1]) continue;
      const t = (v - a[1]) / (c[1] - a[1]);
      m = Math.max(m, side * (a[0] + (c[0] - a[0]) * t));
    }
    return side * m;
  };
  let uR = Infinity;
  let uS = -Infinity;
  for (let v = vB; v <= vF - 0.01; v += 1) {
    uR = Math.min(uR, edgeAt(v, 1));
    uS = Math.max(uS, edgeAt(v, -1));
  }
  uR = Math.min(uR, edgeAt(vF - 0.01, 1)) - sideWall;
  uS = Math.max(uS, edgeAt(vF - 0.01, -1)) + sideWall;
  const parts = [
    clip(uv, p => uS - p[0]),
    clip(uv, p => p[0] - uR),
    clip(
      clip(
        clip(uv, p => p[0] - uS),
        p => uR - p[0]
      ),
      p => vB - p[1]
    )
  ]
    .filter(p => p.length >= 3 && Math.abs(ringArea(p as XZ[])) > 4)
    .map(p => p.map(toXZ));
  return { ox, oz, yaw, uS, uR, vB, vF, fu0, fu1, uv, parts };
};
const placeUV = (pl: Plan, u: number, v: number): XZ => [
  pl.ox + u * Math.cos(pl.yaw) + v * Math.sin(pl.yaw),
  pl.oz - u * Math.sin(pl.yaw) + v * Math.cos(pl.yaw)
];

// Windows on every wall of the building parts, floor by floor (one floor clock shows them),
// leaving out the front (the rack) and the walls inside the rack's recess.
// Color 0 glass, 1 lit.
const buildingWindows = (
  pl: Plan,
  floors: number,
  fh: number,
  bay: number,
  litShare: number
) => {
  const parts = pl.parts;
  const list = new InstanceList();
  const cs = Math.cos(pl.yaw);
  const sn = Math.sin(pl.yaw);
  const toUV = (x: number, z: number): UV => {
    const dx = x - pl.ox;
    const dz = z - pl.oz;
    return [dx * cs - dz * sn, dx * sn + dz * cs];
  };
  let n = 0;
  for (let k = 0; k < floors; k++) {
    const y = (k + 0.55) * fh;
    parts.forEach((ring, pi) => {
      const sign = Math.sign(ringArea(ring)) || 1;
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i];
        const [bx, bz] = ring[(i + 1) % ring.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 2) continue;
        const nx = (sign * (bz - az)) / len;
        const nz = (-sign * (bx - ax)) / len;
        if (nx * sn + nz * cs > 0.9) continue;
        const cols = Math.max(1, Math.round(len / bay));
        const yaw = Math.atan2(-(bz - az), bx - ax);
        for (let j = 0; j < cols; j++) {
          const t = (j + 0.5) / cols;
          const x = ax + (bx - ax) * t + nx * 0.05;
          const z = az + (bz - az) * t + nz * 0.05;
          const [u, v] = toUV(x, z);
          // inside the recess
          if (
            u > pl.uS - 0.3 &&
            u < pl.uR + 0.3 &&
            v > pl.vB - 0.3 &&
            v < pl.vF + 0.3
          )
            continue;
          // against another part
          if (
            parts.some(
              (r, oi) => oi !== pi && inRing(x + nx * 0.4, z + nz * 0.4, r)
            )
          )
            continue;
          const lit = hash(n++, 71) < litShare ? 1 : 0;
          list.add(x, y, z, (len / cols) * 0.62, fh * 0.55, 0.4, lit, yaw);
        }
      }
    });
    list.level();
  }
  return list.done();
};

// A footprint ring stood up as a prism of height 1 on y = 0.
const prismOf = (ring: XZ[]) => {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
};

// A cable as a tube along a smooth curve; it grows from its first point by draw range.
const cable = (pts: number[][], radius: number, segments = 40, sides = 6) => {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  return new THREE.TubeGeometry(curve, segments, radius, sides, false);
};

const frac = (a: number, b: number, x: number) =>
  THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);

export const UbiquitiHero = ({
  hero,
  stop,
  building,
  palette,
  look,
  timeline,
  navRef
}: {
  hero: Hero;
  stop: number;
  building: CityBuilding;
  palette: string[];
  look: Look;
  timeline: TimelineConfig;
  navRef: React.RefObject<Nav>;
}) => {
  const c: UbiquitiConfig = useUbiquitiControls();
  const clock = useLifeClock();
  const oldMat = useBuildingMaterial(palette, windowLook(look), hero.color);
  React.useEffect(() => {
    oldMat.userData.uniforms.uUseOverride.value = 0;
  }, [oldMat]);
  const mats = React.useMemo(
    () => ({
      walls: new THREE.MeshLambertMaterial({ flatShading: true }),
      trim: new THREE.MeshLambertMaterial({ flatShading: true }),
      steel: new THREE.MeshLambertMaterial({ flatShading: true }),
      gear: new THREE.MeshLambertMaterial({ flatShading: true }),
      plate: new THREE.MeshLambertMaterial({ color: "#E4E7EA" }),
      dark: new THREE.MeshLambertMaterial({ color: "#25272B" }),
      unit: new THREE.MeshLambertMaterial({ color: "#26282C" }),
      hole: new THREE.MeshLambertMaterial({ color: "#5A5F66" }),
      vent: new THREE.MeshLambertMaterial({ color: "#868D95" }),
      frame: new THREE.MeshLambertMaterial({ flatShading: true }),
      tire: new THREE.MeshLambertMaterial({ color: "#2B2E33" }),
      panel: new THREE.MeshLambertMaterial({ emissiveIntensity: 0 }),
      bezel: new THREE.MeshLambertMaterial({ flatShading: true }),
      panelText: new THREE.MeshLambertMaterial({ emissiveIntensity: 0 }),
      silver: new THREE.MeshLambertMaterial({ color: "#C9CDD2" }),
      white: new THREE.MeshLambertMaterial({ color: "#F4F4F2" }),
      wood: new THREE.MeshLambertMaterial({ color: "#B98A5E" }),
      rope: new THREE.MeshLambertMaterial({ color: "#3A3D42" }),
      gondola: new THREE.MeshLambertMaterial({ flatShading: true }),
      windows: new THREE.MeshLambertMaterial(),
      screen: new THREE.MeshLambertMaterial({ emissiveIntensity: 0 }),
      mark: new THREE.MeshLambertMaterial({
        color: "#FFFFFF",
        emissive: "#FFFFFF",
        emissiveIntensity: 0
      }),
      cable: new THREE.MeshLambertMaterial(),
      glow: new THREE.MeshBasicMaterial({ toneMapped: false }),
      bars: new THREE.MeshBasicMaterial({
        color: "#D6E6FF",
        toneMapped: false
      }),
      ring: new THREE.MeshLambertMaterial({ emissiveIntensity: 0 })
    }),
    []
  );
  React.useEffect(() => {
    mats.walls.color.set(c.walls);
    mats.trim.color.set(c.trim);
    mats.steel.color.set(c.steel);
    mats.gear.color.set(c.gear);
    mats.screen.emissive.set(c.screen);
    mats.cable.color.set(c.cable);
    mats.gondola.color.set(c.craneColor);
    mats.ring.color.set(c.ring);
    mats.ring.emissive.set(c.ring);
    mats.frame.color.set(c.frame);
    mats.panel.color.set(c.panelColor);
    mats.panel.emissive.set(c.panelColor);
    mats.bezel.color.set(c.bezel);
    mats.panelText.color.set(c.textColor);
    mats.panelText.emissive.set(c.textColor);
  }, [
    c.frame,
    c.panelColor,
    c.bezel,
    c.textColor,
    mats,
    c.walls,
    c.trim,
    c.steel,
    c.gear,
    c.screen,
    c.cable,
    c.craneColor,
    c.ring
  ]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );
  const vlan = React.useMemo(
    () => [c.ether1, c.ether2, c.ether3, c.ether4].map(x => new THREE.Color(x)),
    [c.ether1, c.ether2, c.ether3, c.ether4]
  );

  // seen from its own turn
  const az = THREE.MathUtils.degToRad(look.ubiquitiTurn ?? look.azimuth);
  const fh = look.floorHeight;
  const floors = Math.max(3, Math.round(c.height / fh));
  const H = floors * fh;
  const drumH = c.drumFloors * fh;
  const roofY = H + 0.6; // on top of the roof slab
  const oldTop = Math.max(building.h, 3);

  const pl = React.useMemo(
    () => planOf(building, az, c.rackDepth, c.sideWall),
    [building, az, c.rackDepth, c.sideWall]
  );
  const Wr = pl.uR - pl.uS;
  const Dr = pl.vF - pl.vB;
  const [rx, rz] = placeUV(pl, (pl.uS + pl.uR) / 2, (pl.vB + pl.vF) / 2);
  const nicheRing = React.useMemo(
    () =>
      (
        [
          [pl.uS, pl.vB],
          [pl.uR, pl.vB],
          [pl.uR, pl.vF],
          [pl.uS, pl.vF]
        ] as UV[]
      ).map(([u, v]) => placeUV(pl, u, v)),
    [pl]
  );
  const toUV = React.useCallback(
    (x: number, z: number): UV => {
      const dx = x - pl.ox;
      const dz = z - pl.oz;
      return [
        dx * Math.cos(pl.yaw) - dz * Math.sin(pl.yaw),
        dx * Math.sin(pl.yaw) + dz * Math.cos(pl.yaw)
      ];
    },
    [pl]
  );

  // the roof in the plan frame, 1.5 m in from its edges: its back half is the deck, its front half
  // the screen
  const roof = React.useMemo(() => insetPoly(pl.uv, 1.5), [pl]);
  const vMid = React.useMemo(() => {
    const vs = pl.uv.map(q => q[1]);
    return (Math.min(...vs) + Math.max(...vs)) / 2;
  }, [pl]);

  // the pavilion: at the left of the deck, as big as fits there
  const ap = React.useMemo(() => {
    const us = roof.map(q => q[0]);
    const vs = roof.map(q => q[1]);
    const u0 = Math.min(...us);
    const u1 = Math.max(...us);
    const v0 = Math.min(...vs);
    const vc = (v0 + vMid) / 2;
    const edgeDist = (u: number, v: number) => {
      let d = Infinity;
      for (let i = 0; i < roof.length; i++) {
        const a = roof[i];
        const b = roof[(i + 1) % roof.length];
        const du = b[0] - a[0];
        const dv = b[1] - a[1];
        const t = THREE.MathUtils.clamp(
          ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv || 1),
          0,
          1
        );
        d = Math.min(d, Math.hypot(a[0] + du * t - u, a[1] + dv * t - v));
      }
      return d;
    };
    for (let R = c.apRadius; R > 4; R -= 0.5) {
      let best: UV | null = null;
      for (let u = u0; u <= u1; u += 0.5)
        for (let v = v0; v <= vMid - R - 1; v += 0.5) {
          if (!inRing(u, v, roof as XZ[]) || edgeDist(u, v) < R + 1.5) continue;
          // the leftmost spot, then the one in the middle of the deck's depth
          if (
            !best ||
            u < best[0] - 0.01 ||
            (u < best[0] + 0.01 && Math.abs(v - vc) < Math.abs(best[1] - vc))
          )
            best = [u, v];
        }
      if (best) {
        const [x, z] = placeUV(pl, best[0], best[1]);
        return { x, z, R };
      }
    }
    return null;
  }, [pl, roof, vMid, c.apRadius]);
  const drumR = ap ? ap.R * 0.82 : 0;

  const windows = React.useMemo(
    () => buildingWindows(pl, floors, fh, c.bay, c.litShare),
    [pl, floors, fh, c.bay, c.litShare]
  );
  const lift = fh / 2;
  const scaffold = React.useMemo(
    () =>
      scaffoldAround(
        [
          ...pl.parts.map(ring => ({ ring, top: H })),
          { ring: nicheRing, top: H, base: 0, bare: true },
          ...(ap && c.pavilion
            ? [
                {
                  ring: Array.from({ length: 28 }, (_, j) => {
                    const t = (j / 28) * Math.PI * 2;
                    return [
                      ap.x + Math.sin(t) * drumR,
                      ap.z + Math.cos(t) * drumR
                    ] as XZ;
                  }),
                  top: H + drumH,
                  base: H
                }
              ]
            : [])
        ],
        lift,
        1.6,
        3,
        4
      ),
    [pl, nicheRing, H, lift, ap, c.pavilion, drumR, drumH]
  );

  // ---- the deck over the back half of the roof, round the pavilion; in the building's frame around
  // the pavilion's center
  const deck = React.useMemo(() => {
    if (!ap || !c.deck) return null;
    const [au, av] = toUV(ap.x, ap.z);
    const poly = clip(roof, q => vMid - q[1]).map(([u, v]): UV => [
      u - au,
      v - av
    ]);
    if (poly.length < 3) return null;
    const us = poly.map(q => q[0]);
    const vs = poly.map(q => q[1]);
    const u0 = Math.min(...us);
    const u1 = Math.max(...us);
    const v0 = Math.min(...vs);
    const v1 = Math.max(...vs);
    const inside = (u: number, v: number, m: number) =>
      [
        [u - m, v - m],
        [u + m, v - m],
        [u + m, v + m],
        [u - m, v + m]
      ].every(([x, y]) => inRing(x, y, poly as XZ[]));
    const clearOfDrum = (u: number, v: number, m: number) =>
      Math.hypot(u, v) > drumR + m;
    // a row of loungers along the front, sofa corners, planters, people in pairs
    const loungers: UV[] = [];
    for (let u = u0 + 3; u <= u1 - 3; u += 3.2) {
      const v = v1 - 3;
      if (inside(u, v, 1.6) && clearOfDrum(u, v, 2.5)) loungers.push([u, v]);
    }
    const corners: UV[] = (
      [
        [u1 - 5, v0 + 6],
        [(u0 + u1) / 2 + 8, v0 + 6],
        [u1 - 5, (v0 + v1) / 2]
      ] as UV[]
    ).filter(([u, v]) => inside(u, v, 3) && clearOfDrum(u, v, 4));
    const planters: UV[] = (
      [
        [u0 + 1.4, v0 + 1.4],
        [u1 - 1.4, v0 + 1.4],
        [u0 + 1.4, v1 - 1.4],
        [u1 - 1.4, v1 - 1.4]
      ] as UV[]
    ).filter(([u, v]) => inside(u, v, 0.9));
    const pairs: UV[] = [];
    for (let k = 0; k < 10; k++) {
      let best: UV | null = null;
      let bestD = 4.5;
      for (let u = u0 + 2; u <= u1 - 2; u += 1.5)
        for (let v = v0 + 2; v <= v1 - 2; v += 1.5) {
          if (!inside(u, v, 1) || !clearOfDrum(u, v, 2)) continue;
          let d = Infinity;
          for (const q of [...loungers, ...corners, ...pairs])
            d = Math.min(d, Math.hypot(q[0] - u, q[1] - v));
          if (d > bestD) {
            bestD = d;
            best = [u, v];
          }
        }
      if (!best) break;
      pairs.push(best);
    }
    const [dx, dz] = placeUV(pl, au, av);
    return { poly, x: dx, z: dz, loungers, corners, planters, pairs };
  }, [ap, c.deck, toUV, roof, vMid, pl, drumR]);

  // ---- the front half of the roof: a giant LCM lying there, a silver bezel round a blue screen
  // with the U and the wordmark raised on it (in the plan frame)
  const panel = React.useMemo(() => {
    const outer = clip(roof, q => q[1] - vMid - 0.6);
    if (outer.length < 3) return null;
    const screen = insetPoly(outer, c.bezelWidth);
    if (screen.length < 3) return null;
    const vs = screen.map(q => q[1]);
    const cv = (Math.min(...vs) + Math.max(...vs)) / 2;
    const deep = Math.max(...vs) - Math.min(...vs);
    // the screen's width along its middle
    const row = clip(
      clip(screen, q => q[1] - cv + 0.01),
      q => cv + 0.01 - q[1]
    ).map(q => q[0]);
    const across = Math.max(...row) - Math.min(...row);
    const cu = (Math.max(...row) + Math.min(...row)) / 2;
    const UK = 1.5; // the U, this much taller than the letters
    const uW = c.showU ? UK * BIG_U.width + 0.55 : 0;
    const h = Math.min(
      c.wordSize,
      (across - 8) / (WORD.width + uW),
      (deep - 4) / (c.showU ? UK : 1)
    );
    const left = cu - ((WORD.width + uW) * h) / 2;
    const pieces = [
      ...(c.showU
        ? BIG_U.letters.map(l => ({
            l,
            x: left + (UK * BIG_U.width * h) / 2 + l.x * UK * h,
            y: l.y * UK * h,
            k: UK * h
          }))
        : []),
      ...WORD.letters.map(l => ({
        l,
        x: left + uW * h + (WORD.width * h) / 2 + l.x * h,
        y: l.y * h,
        k: h
      }))
    ];
    return { outer, screen, cv, pieces };
  }, [roof, vMid, c.bezelWidth, c.wordSize, c.showU]);

  // ---- the toolless frame round the building: the rim round the roof, three bars along each side,
  // posts at the back corners, a caster under each corner, the carry handles front and back
  const shell = React.useMemo(() => {
    const ring = normalizePolygon(building.r).outer.map(q => [q.x, -q.y] as XZ);
    const sign = Math.sign(ringArea(ring)) || 1;
    const fx = Math.sin(pl.yaw);
    const fz = Math.cos(pl.yaw);
    const rim: Beam[] = [];
    const bars: Beam[] = [];
    let back = null as {
      x: number;
      z: number;
      yaw: number;
      len: number;
    } | null;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az0] = ring[i];
      const [bx, bz] = ring[(i + 1) % ring.length];
      const len = Math.hypot(bx - ax, bz - az0);
      if (len < 1) continue;
      const nx = (sign * (bz - az0)) / len;
      const nz = (-sign * (bx - ax)) / len;
      const yaw = Math.atan2(-(bz - az0), bx - ax);
      const mx = (ax + bx) / 2;
      const mz = (az0 + bz) / 2;
      rim.push({
        x: mx - (nx * RIM_W) / 2,
        y: roofY + RIM_H / 2,
        z: mz - (nz * RIM_W) / 2,
        w: len + RIM_W,
        h: RIM_H,
        d: RIM_W,
        yaw
      });
      const facing = nx * fx + nz * fz;
      if (Math.abs(facing) < 0.75)
        for (const k of [0.25, 0.5, 0.75])
          bars.push({
            x: mx + nx * 0.8,
            y: H * k,
            z: mz + nz * 0.8,
            w: len + 1.6,
            h: 1.3,
            d: 1.3,
            yaw
          });
      if (facing < -0.9 && (!back || len > back.len))
        back = {
          x: mx - (nx * RIM_W) / 2,
          z: mz - (nz * RIM_W) / 2,
          yaw,
          len
        };
    }
    // the corners: the front's two ends, and furthest back on the left and on the right
    const uv = ring.map(([x, z]) => toUV(x, z));
    const pick = (score: (q: UV) => number) =>
      ring[uv.reduce((bi, q, i) => (score(q) > score(uv[bi]) ? i : bi), 0)];
    const out = (q: XZ, d: number): XZ => {
      const dx = q[0] - pl.ox;
      const dz = q[1] - pl.oz;
      const l = Math.hypot(dx, dz) || 1;
      return [q[0] + (dx / l) * d, q[1] + (dz / l) * d];
    };
    const backs = [pick(q => -q[0] - q[1]), pick(q => q[0] - q[1])];
    const corners = [
      placeUV(pl, pl.uS, pl.vF),
      placeUV(pl, pl.uR, pl.vF),
      ...backs
    ];
    const casters = corners.map(q => {
      const [x, z] = out(q, 1.2);
      return [x, z, Math.atan2(x - pl.ox, z - pl.oz)] as [
        number,
        number,
        number
      ];
    });
    const [hx, hz] = placeUV(pl, (pl.uS + pl.uR) / 2, pl.vF - RIM_W / 2);
    const handles = [{ x: hx, z: hz, yaw: pl.yaw }, ...(back ? [back] : [])];
    return {
      rim,
      bars,
      posts: backs.map(q => out(q, 0.3)),
      casters,
      handles
    };
  }, [building, pl, toUV, roofY, H]);

  const geo = React.useMemo(() => {
    const prismUV = (poly: UV[], h: number) => {
      const shape = new THREE.Shape(
        poly.map(([u, v]) => new THREE.Vector2(u, -v))
      );
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: h,
        bevelEnabled: false
      });
      g.rotateX(-Math.PI / 2);
      return g;
    };
    return {
      parts: pl.parts.map(r => prismOf(r)),
      unit: new THREE.BoxGeometry(1, 1, 1),
      // the access point, dome up: a flat saucer of radius 1 standing on y = 0
      dome: new THREE.LatheGeometry(
        [
          [0, 0],
          [0.9, 0],
          [1, 0.04],
          [1, 0.07],
          [0.85, 0.15],
          [0.55, 0.21],
          [0.25, 0.235],
          [0, 0.24]
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        64
      ),
      deck: deck ? prismUV(deck.poly, 0.35) : null,
      bezel: panel ? prismUV(panel.outer, 0.5) : null,
      screen: panel ? prismUV(panel.screen, 0.62) : null
    };
  }, [pl, deck, panel]);
  React.useEffect(
    () => () => {
      geo.parts.forEach(g => g.dispose());
      geo.unit.dispose();
      geo.dome.dispose();
      geo.deck?.dispose();
      geo.bezel?.dispose();
      geo.screen?.dispose();
    },
    [geo]
  );

  // ---- the rack, rack-local: x across, z out of the front, y up from the ground
  const P = 1.8; // the posts at the corners
  const rail = 1.2;
  const zFront = Dr / 2;
  const Wi = Wr - 2 * P - 2 * rail; // the gear, between the rails
  const zf = zFront - 1; // the gear's fronts
  const Dd = Dr - 1.6;
  const zc = zf - Dd / 2;
  const yB = 1.4; // on the plinth
  const yT = H - 1.8; // under the top bar
  const rack = React.useMemo(
    () => rackLayout(Wi, rail, yB, yT, zf),
    [Wi, yT, zf]
  );

  /*
   * The cables, all blue: from every keystone straight down into the switch port under it (one
   * loop shape for all of them), and a few down the right side from the switches' SFP+ to the
   * gateway and the NAS, with coils hanging there.
   */
  const cables = React.useMemo(() => {
    const of = (k: UnitKind) => rack.units.filter(u => u.kind === k);
    const patches = of("patch");
    const switches = of("switch");
    const [pA] = patches;
    const [sA, sB, sC] = switches;
    const [gw] = of("gateway");
    const [nas] = of("nas");
    // a top-row port's middle: the plug sits in it with its light all round
    const top = (u: RackUnit) => u.y0 + u.h * 0.69;
    const drop = pA.y0 + pA.h / 2 - top(sA);
    // out of the keystone's boot straight, a soft sag, straight into the port's boot
    const loop = cable(
      [
        [0, drop, 0.8],
        [0, drop, 1.25],
        [0, drop - 0.4, 1.7],
        [0, drop * 0.5, 1.9],
        [0, 0.4, 1.7],
        [0, 0, 1.25],
        [0, 0, 0.8]
      ],
      0.24,
      64,
      10
    );
    const loops: [number, number][] = [];
    const plugs: Box[] = [];
    for (let i = 0; i < COLS; i++)
      for (const [pp, ss] of patches
        .map((pp2, k) => [pp2, switches[k]] as [RackUnit, RackUnit])
        .filter(([, ss2]) => ss2)) {
        const x = rack.colX(i);
        loops.push([x, top(ss)]);
        // slim boots, a touch thicker than the cable
        plugs.push([x, pp.y0 + pp.h / 2, zf + 0.46, 0.62, 0.62, 0.8]);
        plugs.push([x, top(ss), zf + 0.46, 0.62, 0.62, 0.8]);
      }
    const x1 = Wi / 2;
    const sfp = (u: RackUnit, row: number) => u.y0 + u.h * (row ? 0.31 : 0.69);
    const gwY = gw.y0 + gw.h / 2;
    const side = [
      // switch A's SFP+ up to the gateway
      [
        [x1 - 4.2, sfp(sA, 0), zf + 0.3],
        [x1 - 3.4, sfp(sA, 0) + 0.6, zf + 1.5],
        [x1 - 1.2, (sfp(sA, 0) + gwY) / 2, zf + 2],
        [x1 - 2.6, gwY - 0.6, zf + 1.5],
        [x1 - 3.6, gwY, zf + 0.3]
      ],
      // switch B's too, up the right edge
      [
        [x1 - 4.2, sfp(sB, 0), zf + 0.3],
        [x1 - 3, sfp(sB, 0) + 0.6, zf + 1.6],
        [x1 - 0.8, (sfp(sB, 0) + gwY) / 2, zf + 2.6],
        [x1 - 4.6, gwY - 1, zf + 1.8],
        [x1 - 6, gwY, zf + 0.3]
      ],
      // switch A to switch B
      [
        [x1 - 6.6, sfp(sA, 1), zf + 0.3],
        [x1 - 7.6, sfp(sA, 1) - 0.8, zf + 1.5],
        [x1 - 7.8, sfp(sB, 0) + 0.8, zf + 1.5],
        [x1 - 6.6, sfp(sB, 0), zf + 0.3]
      ],
      // switch B to switch C
      ...(sC
        ? [
            [
              [x1 - 6.6, sfp(sB, 1), zf + 0.3],
              [x1 - 7.6, sfp(sB, 1) - 0.8, zf + 1.5],
              [x1 - 7.8, sfp(sC, 0) + 0.8, zf + 1.5],
              [x1 - 6.6, sfp(sC, 0), zf + 0.3]
            ]
          ]
        : []),
      // the gateway all the way down to the NAS
      [
        [x1 - 9.05, gwY - gw.h * 0.08, zf + 0.3],
        [x1 - 9.4, gwY - 1.4, zf + 1.6],
        [x1 - 1.6, (gwY + nas.y0 + nas.h / 2) / 2, zf + 2.8],
        [x1 - 2.8, nas.y0 + nas.h / 2 + 1.2, zf + 1.8],
        [x1 - 3.6, nas.y0 + nas.h / 2, zf + 0.3]
      ]
    ].map(pts => cable(pts, 0.3));
    const coil: [number, number, number] = [
      x1 - 2,
      nas.y0 + nas.h * 0.78,
      zf + 1.1
    ];
    return { loop, loops, plugs, side, coil };
  }, [rack, Wi, zf]);
  React.useEffect(
    () => () => {
      cables.loop.dispose();
      cables.side.forEach(g => g.dispose());
    },
    [cables]
  );
  const loopRef = React.useRef<THREE.InstancedMesh>(null);
  const plugRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const l = loopRef.current;
    if (l) {
      cables.loops.forEach(([x, y], i) => {
        o.position.set(x, y, zf);
        // each sags a little to one side, so they don't look stamped
        o.rotation.set(0, (hash(i, 23) - 0.5) * 0.24, 0);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        l.setMatrixAt(i, o.matrix);
      });
      l.instanceMatrix.needsUpdate = true;
    }
    const m = plugRef.current;
    if (m) {
      o.rotation.set(0, 0, 0);
      cables.plugs.forEach(([x, y, z, w, h, d], i) => {
        o.position.set(x, y, z);
        o.scale.set(w, h, d);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  }, [cables, zf]);
  const barsRef = React.useRef<THREE.InstancedMesh>(null);
  const glowRefs = React.useRef<(THREE.InstancedMesh | null)[]>([]);
  // rail holes, two columns of them
  const holes = React.useMemo(() => {
    const out: [number, number][] = [];
    for (const sd of [-1, 1])
      for (let y = yB + 0.5; y < yT; y += 0.85)
        out.push([sd * (Wr / 2 - P - rail / 2), y]);
    return out;
  }, [Wr, yT]);
  const holeRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = holeRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    holes.forEach(([x, y], i) => {
      o.position.set(x, y, zf + 0.02);
      o.scale.set(0.5, 0.5, 0.1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [holes, zf]);

  // the back panel: light aluminium with a grid of vent holes, bottom row first (they show as
  // the frame grows), so the empty rack looks like an empty toolless rack
  const vents = React.useMemo(() => {
    const out: [number, number][] = [];
    for (let y = yB + 1; y < H - 2.2; y += 1.3)
      for (
        let x = -Wr / 2 + P + rail + 0.8;
        x < Wr / 2 - P - rail - 0.6;
        x += 1.3
      )
        out.push([x, y]);
    return out;
  }, [Wr, H]);
  const ventRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = ventRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    vents.forEach(([x, y], i) => {
      o.position.set(x, y, -Dr / 2 + 0.42);
      o.scale.set(0.5, 0.5, 0.06);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [vents, Dr]);
  // when each unit slides in: as soon as the floor clock has built the frame past its top
  const unitAt = React.useMemo(
    () =>
      rack.units.map(u => {
        const need = Math.ceil((u.y0 + u.h) / fh - 1e-6);
        return GROW_FROM + ((GROW_TO - GROW_FROM) * (need - 1 + 0.05)) / floors;
      }),
    [rack, fh, floors]
  );

  // the window cleaners' gondolas, hung off the rim: one high on the left in front of the upper
  // patch panel (lower down, the building in front hides it)...
  // and a second, lower on the right in front of the second switch, clear of the side cables
  const gz = zFront + 2;
  // the davits stand on the rim, the ropes hang from their arms
  const davitZ = zFront - RIM_W / 2 - gz;
  const gondolas = React.useMemo(() => {
    const patches = rack.units.filter(u => u.kind === "patch");
    const switches = rack.units.filter(u => u.kind === "switch");
    const crew = (a: number, b: number): Person[] => [
      {
        x: -1.6,
        z: -0.3,
        yaw: Math.PI / 2,
        pose: "stand",
        phase: a,
        arms: true
      },
      { x: 1.7, z: -0.3, yaw: Math.PI / 2, pose: "stand", phase: b, arms: true }
    ];
    return [
      {
        x: -Wi * 0.3,
        y: (patches[0]?.y0 ?? yB) + 0.2,
        people: crew(0, 1.3),
        shirts: ["#F2C230", UI_BLUE],
        skins: ["#EDC3A0", "#C98E64"]
      },
      {
        x: Wi / 2 - 15,
        y: (switches[1]?.y0 ?? yB) + 0.2,
        people: crew(0.7, 2.1),
        shirts: ["#E76F51", "#2A9D8F"],
        skins: ["#8D5A3B", "#F3D2B5"]
      }
    ];
  }, [rack, Wi]);

  const winRef = React.useRef<THREE.InstancedMesh>(null);
  const scafRef = React.useRef<THREE.InstancedMesh>(null);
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

  React.useEffect(
    () => () =>
      [...MARK.letters, ...WORD.letters, ...BIG_U.letters].forEach(l =>
        l.geometry.dispose()
      ),
    []
  );
  const markScale = ap
    ? (ap.R * c.markSize) / Math.max(MARK.width, MARK.height, 1)
    : 1;

  // ---- people: on the deck (out of the drum's doors), and the two in the rack
  const doorAngles = [-0.4, 0.4];
  const deckPeople = React.useMemo(() => {
    const out: Person[] = [];
    if (!deck || !ap) return out;
    const yaw = pl.yaw;
    const [du, dv] = toUV(deck.x, deck.z);
    const at = (u: number, v: number): XZ => placeUV(pl, du + u, dv + v);
    const doors = doorAngles.map(
      a => [Math.sin(a) * (drumR + 1.2), Math.cos(a) * (drumR + 1.2)] as UV
    );
    let k = 0;
    const add = (u: number, v: number, face: number, pose: Person["pose"]) => {
      const [x, z] = at(u, v);
      const d = doors.reduce((a, b) =>
        Math.hypot(b[0] - u, b[1] - v) < Math.hypot(a[0] - u, a[1] - v) ? b : a
      );
      out.push({
        x,
        z,
        yaw: face + yaw,
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2),
        from: at(d[0], d[1])
      });
    };
    // facing toward the camera is local -pi/2 (their +x along v)
    const out_ = -Math.PI / 2;
    deck.loungers.forEach(([u, v], i) => {
      if (i % 3 !== 2) add(u, v - 0.4, out_, "sit");
    });
    deck.corners.forEach(([u, v]) => {
      add(u - 1.6, v, 0, "sit");
      add(u, v - 1.6, out_ + Math.PI, "sit");
      add(u + 1.4, v + 1.2, Math.PI, "stand");
    });
    deck.pairs.forEach(([u, v], i) => {
      add(u - 0.5, v, 0, "stand");
      add(u + 0.5, v, Math.PI, "stand");
      if (i % 3 === 0) add(u, v + 0.7, out_ + Math.PI, "stand");
    });
    return out.slice(0, c.people);
  }, [deck, ap, pl, toUV, drumR, c.people]);
  const crowdRig = React.useMemo<CrowdRig>(() => ({ shown: 0 }), []);
  const techRig = React.useMemo<CrowdRig>(() => ({ shown: 0 }), []);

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
  const partsRef = React.useRef<THREE.Group>(null);
  const panelRef = React.useRef<THREE.Group>(null);
  const rimRef = React.useRef<THREE.Group>(null);
  const postsRef = React.useRef<THREE.Group>(null);
  const sideRef = React.useRef<THREE.Group>(null);
  const castersRef = React.useRef<THREE.Group>(null);
  const bandCapRef = React.useRef<THREE.Mesh>(null);
  const frameRef = React.useRef<THREE.Group>(null);
  const topBarRef = React.useRef<THREE.Group>(null);
  const unitRefs = React.useRef<(THREE.Group | null)[]>([]);
  const cableRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const coilRef = React.useRef<THREE.Group>(null);
  const gondolaRefs = React.useRef<(THREE.Group | null)[]>([]);
  const drumRef = React.useRef<THREE.Group>(null);
  const domeRef = React.useRef<THREE.Group>(null);
  const beamRef = React.useRef<THREE.Mesh>(null);
  const beamMat = React.useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#E8F7FF",
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        side: THREE.DoubleSide
      }),
    []
  );
  React.useEffect(() => () => beamMat.dispose(), [beamMat]);
  const beamGeo = React.useMemo(
    () => new THREE.ConeGeometry(1, 1, 32, 1, true).translate(0, -0.5, 0),
    []
  );
  React.useEffect(() => () => beamGeo.dispose(), [beamGeo]);
  const deckRef = React.useRef<THREE.Group>(null);
  const furnRef = React.useRef<THREE.Group>(null);
  const pieceRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const pinRef = React.useRef<THREE.Group>(null);
  const truckRefs = React.useRef<(THREE.Group | null)[]>([]);
  const mixerRefs = React.useRef<(THREE.Group | null)[]>([]);

  const anim = React.useMemo<HeroAnim>(() => {
    const x = new Float32Array(LOGO + 64);
    x[PIN] = 1;
    return { p: 0, x, v: new Float32Array(LOGO + 64), top: oldTop, pin: 1 };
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
      lifeAcc: 0,
      life: 0,
      lights: false,
      onAt: 0,
      // the access point: 1 sitting on its drum, 0 gone (flown off); its own clock for the wobble
      saucer: 0,
      sauT: 0,
      tmp: [0, 0, 0],
      col: new THREE.Color(),
      o: new THREE.Object3D()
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

    // the old block comes down floor by floor
    const oldFloors = Math.max(1, Math.round(oldTop / fh));
    const demo = frac(DEMO_FROM, DEMO_TO, p);
    const keep = demo >= 1 ? 0 : 1 - Math.floor(demo * oldFloors) / oldFloors;
    if (oldRef.current) {
      oldRef.current.visible = keep > 0;
      oldRef.current.scale.y = Math.max(keep, 0.001);
    }

    // one floor clock: the building and the frames
    const F =
      p < GROW_FROM ? 0 : Math.ceil(frac(GROW_FROM, GROW_TO, p) * floors);
    const top = F * fh;
    if (partsRef.current) {
      partsRef.current.visible = F > 0;
      partsRef.current.children.forEach(g => {
        const [body, cap] = (g as THREE.Group).children;
        body.scale.y = Math.max(top, 0.001);
        cap.position.y = top;
      });
    }
    if (winRef.current) winRef.current.count = windows.cum[Math.min(F, floors)];
    // the rack's frame and the toolless frame round the building come up with it
    if (frameRef.current) {
      frameRef.current.visible = F > 0;
      frameRef.current.scale.y = Math.max(top / H, 0.001);
    }
    if (postsRef.current) {
      postsRef.current.visible = F > 0;
      postsRef.current.scale.y = Math.max(top / H, 0.001);
    }
    sideRef.current?.children.forEach((m, i) => {
      m.visible = top >= (shell.bars[i]?.y ?? 0) + 0.5;
    });
    if (castersRef.current) castersRef.current.visible = F > 0;
    const topped = F >= floors;
    if (topBarRef.current) topBarRef.current.visible = topped;
    if (rimRef.current) rimRef.current.visible = topped;
    // the roof slab carries on over the rack, so the roof stays one piece
    if (bandCapRef.current) bandCapRef.current.visible = topped;

    // one scaffold round the building and the pavilion; the rack's front stays clear
    const drumOn =
      ap && c.pavilion
        ? Math.min(
            c.drumFloors,
            Math.ceil(frac(DRUM_FROM, DRUM_TO, p) * c.drumFloors)
          )
        : 0;
    let levels = 0;
    if (c.scaffold && p >= GROW_FROM) {
      if (p < SCAFFOLD_DOWN_FROM)
        levels = Math.ceil((top + drumOn * fh + 1) / lift) + 1;
      else
        levels = Math.ceil(
          (1 - frac(SCAFFOLD_DOWN_FROM, SCAFFOLD_DOWN_TO, p)) * scaffold.levels
        );
    }
    levels = Math.min(levels, scaffold.levels);
    if (scafRef.current) scafRef.current.count = scaffold.cum[levels];

    // the back panel's vents show as the frame grows past them
    if (ventRef.current) {
      const n = vents.findIndex(q => q[1] > top);
      ventRef.current.count = n < 0 ? vents.length : n;
    }
    // each unit slides in from the front once the frame is past it, so the bottom fills first
    unitRefs.current.forEach((g, i) => {
      if (!g) return;
      const t0 = unitAt[i] ?? GROW_TO;
      const s = THREE.MathUtils.smoothstep(p, t0, t0 + GEAR_STEP);
      g.visible = p > t0;
      g.position.z = (1 - s) * (Dr + 14);
    });
    // the patch cables go in left to right, then the side cables grow, then the coils hang up
    const grow = frac(CABLES_FROM, CABLES_TO, p);
    const nLoops = Math.floor(Math.min(grow * 1.4, 1) * cables.loops.length);
    if (loopRef.current) loopRef.current.count = nLoops;
    if (plugRef.current) plugRef.current.count = nLoops * 2;
    cableRefs.current.forEach((m, i) => {
      if (!m) return;
      const g = m.geometry as THREE.BufferGeometry;
      const total = g.index ? g.index.count : 0;
      const k = THREE.MathUtils.clamp(grow * 2 - 0.6 - i * 0.12, 0, 1);
      m.visible = k > 0;
      g.setDrawRange(0, Math.floor((total * k) / 6) * 6);
    });
    const coil = frac(0.75, 1, grow);
    if (coilRef.current) {
      coilRef.current.visible = coil > 0;
      coilRef.current.scale.setScalar(Math.max(coil, 0.001));
    }
    // lights on: the screens, the Etherlighting sweeping across, the access point's ring
    const on = p >= LIGHTS_AT;
    if (on !== st.lights) {
      st.lights = on;
      st.onAt = st.life;
    }
    mats.screen.color.set(on ? c.screen : "#1C2333");
    mats.screen.emissiveIntensity = on ? 0.55 : 0;
    mats.mark.emissiveIntensity = on ? 0.5 : 0;
    mats.panel.emissiveIntensity = on ? c.glow : 0;
    mats.panelText.emissiveIntensity = on ? 0.45 : 0;
    // the gondola comes down once the scaffold is off
    const crew = p >= SCAFFOLD_DOWN_TO;
    gondolaRefs.current.forEach(g => {
      if (g) g.visible = crew;
    });
    techRig.shown = crew ? 1 : 0;

    // the pavilion's drum, then the access point drops on
    if (drumRef.current) {
      drumRef.current.visible = drumOn > 0;
      drumRef.current.scale.y = Math.max(drumOn / c.drumFloors, 0.001);
    }

    // cranes up first, swinging over the floors, down at the end
    let up = 0;
    if (c.cranes && p > 0)
      up =
        p < CRANE_DOWN_FROM
          ? frac(0, CRANE_UP, p)
          : 1 - frac(CRANE_DOWN_FROM, CRANE_DOWN_TO, p);
    CRANES.forEach(([mx, my], i) => {
      const toB = Math.atan2(-(pl.oz + my), pl.ox - mx);
      setCrane(
        cranes[i],
        up,
        toB + 0.55 * Math.sin(p * (17 + i * 4)),
        16 + 8 * Math.sin(p * (11 + i * 3)),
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

    // the roof screen drops in, then the U and the letters pop up on it one by one
    const pk = pop(PANEL, !!panel && c.panel && p >= PANEL_AT);
    if (panelRef.current) {
      panelRef.current.visible = pk > 0.001;
      panelRef.current.scale.set(1, Math.max(pk, 0.001), 1);
    }
    const pieces = panel ? panel.pieces : [];
    for (let i = 0; i < pieces.length; i++) {
      const at =
        LOGO_FROM +
        ((LOGO_TO - LOGO_FROM) * i) / Math.max(pieces.length - 1, 1);
      const k = pop(LOGO + i, c.panel && p >= at);
      const m = pieceRefs.current[i];
      if (!m) continue;
      const s = pieces[i].k;
      m.visible = k > 0.001;
      m.scale.set(s * k, s * k, 0.35 * Math.max(k, 0.001));
    }

    // the deck, its furniture, then people out of the drum's doors
    const deckK = pop(DECK, !!deck && p >= DECK_AT);
    if (deckRef.current) {
      deckRef.current.visible = deckK > 0.001;
      deckRef.current.scale.set(1, Math.max(deckK, 0.001), 1);
    }
    const furnK = pop(FURNITURE, !!deck && p >= FURNITURE_AT);
    if (furnRef.current) {
      furnRef.current.visible = furnK > 0.001;
      furnRef.current.scale.set(1, Math.max(furnK, 0.001), 1);
    }
    crowdRig.shown = frac(CROWD_FROM, CROWD_TO, p);

    const pin = pop(PIN, p < 0.02);
    anim.pin = pin;
    anim.top = F > 0 ? top : oldTop * keep;
    if (pinRef.current) {
      pinRef.current.visible = pin > 0.001;
      pinRef.current.scale.setScalar(Math.max(pin, 0.001));
      pinRef.current.position.y = anim.top + 4;
    }
  };

  // the Etherlighting sweeps on and flickers with traffic, the lights blink, the graph bounces
  const live = (dt: number) => {
    st.life += dt;
    const tick = Math.floor(st.life * 6);
    const sweep = motion.reduced ? Infinity : (st.life - st.onAt) * 26;
    const col = st.col;
    rack.units.forEach((u, ui) => {
      const m = glowRefs.current[ui];
      if (!m) return;
      u.glows.forEach((g, i) => {
        const n = ui * 97 + i;
        if (!st.lights) col.set(OFF);
        else if (g.kind === 0) {
          if (g.col > sweep) col.set(OFF);
          else {
            col.copy(vlan[g.vlan]);
            if (hash(n * 7 + tick, 13) > 0.9) col.multiplyScalar(0.35);
          }
        } else if (g.kind === 1)
          col.set(hash(n * 7 + tick, 17) > 0.3 ? "#53E36B" : "#1F3A26");
        else if (g.kind === 2)
          col.set(hash(n * 5 + tick, 19) > 0.15 ? "#7FC4FF" : "#203248");
        else if (g.kind === 3) col.set(g.col < 4 ? "#53E36B" : "#2A3A2E");
        else col.set("#F4F8FF");
        m.setColorAt(i, col);
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    });
    const b = barsRef.current;
    const gw = rack.units.find(u => u.kind === "gateway");
    if (b && gw) {
      const o = st.o;
      gw.bars.forEach((bar, i) => {
        const k = st.lights
          ? 0.2 + 0.8 * Math.abs(Math.sin(st.life * (1.7 + i * 0.41) + i * 1.3))
          : 0.04;
        o.position.set(bar.x, bar.y + (bar.h * k) / 2, zf + 0.2);
        o.scale.set(bar.w, bar.h * k, 0.06);
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
      });
      b.instanceMatrix.needsUpdate = true;
    }
    for (const d of mixerRefs.current) if (d) d.rotation.x += dt * 2.5;
  };

  /*
   * The access point, every frame on its own clock: coming down, it takes off like a flying saucer
   * as soon as the camera starts to leave (so it reads even on a long hop): it lifts off its drum
   * wobbling, hovers with a beam of light down and its ring cycling colors, then tilts and zooms
   * off up and away, out of the picture. Building up, it lands the same way, in reverse. With the
   * saucer off, it just sits on the drum once that is up.
   */
  const flight = React.useMemo(() => {
    // up and away from the camera and to its right: diagonally up and out of the picture
    const away: XZ = [-Math.sin(az), -Math.cos(az)];
    const right: XZ = [Math.cos(az), -Math.sin(az)];
    const hx = away[0] * 0.55 + right[0] * 0.85;
    const hz = away[1] * 0.55 + right[1] * 0.85;
    const l = Math.hypot(hx, hz) || 1;
    return { x: hx / l, z: hz / l };
  }, [az]);
  const saucer = (dt: number, target: number, p: number) => {
    const g = domeRef.current;
    if (!g || !ap) return;
    st.sauT += dt;
    const leaving = target < p - 1e-4;
    const wanted = c.pavilion && p >= DOME_AT && !(c.saucer && leaving);
    if (!c.saucer || motion.reduced) st.saucer = wanted ? 1 : 0;
    else {
      // on a long hop the building has to be down soon after the camera leaves: so is the saucer
      const trip = tripNow(navRef.current);
      const off =
        trip.long && navRef.current.from === stop
          ? Math.min(c.saucerTime, Math.max(trip.secs * trip.outK, 0.35))
          : c.saucerTime;
      const time = wanted ? Math.max(c.saucerTime, 0.1) * 1.4 : off;
      st.saucer = THREE.MathUtils.clamp(
        st.saucer + (wanted ? dt : -dt) / time,
        0,
        1
      );
    }
    // u: 0 sitting, 0..0.25 lifting off, ..0.5 hovering, ..1 flying off
    const u = 1 - st.saucer;
    const R = ap.R;
    const lift = 4 + R * 0.12;
    let x = 0;
    let y = roofY + drumH;
    let zz = 0;
    let shake = 0;
    let lean = 0;
    if (u > 0 && u < 0.25) {
      const k = THREE.MathUtils.smoothstep(u, 0, 0.25);
      y += lift * k;
      shake = k;
    } else if (u >= 0.25 && u < 0.5) {
      y += lift + Math.sin(st.sauT * 7) * 0.5;
      shake = 1;
    } else if (u >= 0.5) {
      const k = (u - 0.5) / 0.5;
      const e = k * k * k;
      y += lift + e * 260;
      x = flight.x * e * 380;
      zz = flight.z * e * 380;
      lean = Math.min(k * 3, 1) * 0.45;
      shake = 1 - k * 0.6;
    }
    g.visible = st.saucer > 0.001;
    g.position.set(x, y, zz);
    const w = c.wobble * shake;
    g.rotation.set(
      w * Math.sin(st.sauT * 9.3) + lean * flight.z,
      shake > 0 ? st.sauT * 1.6 * shake : 0,
      w * Math.sin(st.sauT * 7.1 + 1.2) - lean * flight.x
    );
    // the ring: steady blue sitting, cycling colors and flashing in flight
    if (u > 0 && c.saucer) {
      mats.ring.emissive.setHSL((st.sauT * 1.5) % 1, 1, 0.55);
      mats.ring.color.copy(mats.ring.emissive);
      mats.ring.emissiveIntensity = Math.sin(st.sauT * 22) > 0 ? 1.6 : 0.9;
    } else {
      mats.ring.color.set(c.ring);
      mats.ring.emissive.set(c.ring);
      mats.ring.emissiveIntensity = st.lights ? 0.9 : 0;
    }
    // the beam down while it hovers
    const b = beamRef.current;
    if (b) {
      const on = c.saucer && u > 0.15 && u < 0.55;
      b.visible = on;
      if (on) {
        const h = y - roofY;
        b.scale.set(R * 0.5, h, R * 0.5);
        beamMat.opacity = 0.38 + 0.14 * Math.sin(st.sauT * 31);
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
      build(anim.p, st.acc);
      st.acc = 0;
    }
    saucer(dt, target, anim.p);
    st.lifeAcc += motion.reduced ? 0 : dt;
    if (clock.tick) {
      live(st.lifeAcc);
      st.lifeAcc = 0;
    }
  }, -1);

  const unit = geo.unit;
  const box = (
    key: string | number,
    pos: [number, number, number],
    size: [number, number, number],
    mat: THREE.Material,
    shadow = true
  ) => (
    <mesh
      key={key}
      position={pos}
      scale={size}
      geometry={unit}
      material={mat}
      castShadow={shadow}
      receiveShadow={shadow}
    />
  );

  return (
    <group>
      <mesh
        ref={oldRef}
        geometry={hero.geometry}
        material={oldMat}
        castShadow
        receiveShadow
      />

      {/* the building: left of the niche, a wall right of it, and behind it */}
      <group ref={partsRef} visible={false}>
        {geo.parts.map((g, i) => (
          <group key={i}>
            <mesh geometry={g} material={mats.walls} castShadow receiveShadow />
            <mesh geometry={g} material={mats.trim} scale={[1, 0.6, 1]} />
          </group>
        ))}
      </group>
      <instancedMesh
        key={`w${windows.colors.length}`}
        ref={winRef}
        args={[unit, mats.windows, Math.max(windows.colors.length, 1)]}
        frustumCulled={false}
      />

      {/* the rack's open front: the frame, the gear, the cables, the gondola */}
      <group position={[rx, 0, rz]} rotation-y={pl.yaw}>
        <mesh
          ref={bandCapRef}
          geometry={unit}
          material={mats.trim}
          position={[0, H + 0.3, 0]}
          scale={[Wr + 0.4, 0.6, Dr + 0.4]}
          visible={false}
          receiveShadow
        />
        {/* the frame's top front bar, under the rim */}
        <group ref={topBarRef} visible={false}>
          {box("bar", [0, H - 0.9, zFront - 0.6], [Wr, 1.8, 2], mats.frame)}
        </group>
        {/* the frame: slim posts at the corners, rails with small holes, the base, the back panel */}
        <group ref={frameRef} visible={false}>
          {[-1, 1].map(sd =>
            box(
              `post${sd}`,
              [sd * (Wr / 2 - P / 2), H / 2, zFront - 0.6],
              [P, H, 2],
              mats.frame
            )
          )}
          {[-1, 1].map(sd =>
            box(
              `rail${sd}`,
              [sd * (Wr / 2 - P - rail / 2), H / 2, zf - 0.3],
              [rail, H, 0.6],
              mats.frame
            )
          )}
          {box("plinth", [0, yB / 2, zFront - 0.6], [Wr, yB, 2], mats.frame)}
          {box(
            "back",
            [0, H / 2, -Dr / 2 + 0.2],
            [Wr, H, 0.4],
            mats.steel,
            false
          )}
          <instancedMesh
            key={`h${holes.length}`}
            ref={holeRef}
            args={[unit, mats.hole, Math.max(holes.length, 1)]}
            frustumCulled={false}
          />
        </group>

        <instancedMesh
          key={`v${vents.length}`}
          ref={ventRef}
          args={[unit, mats.vent, Math.max(vents.length, 1)]}
          frustumCulled={false}
        />

        {/* the gear, top to bottom: patch panel, switch, patch panel, switch, gateway, NAS, UPS, power strip */}
        {rack.units.map((u, i) => (
          <group
            key={i}
            ref={g => {
              unitRefs.current[i] = g;
            }}
            visible={false}
          >
            {box(`body${i}`, [0, u.y0 + u.h / 2, zc], [Wi, u.h, Dd], mats.gear)}
            <Boxes boxes={u.plates} geometry={unit} material={mats.plate} />
            <Boxes boxes={u.dark} geometry={unit} material={mats.dark} />
            <Boxes boxes={u.screens} geometry={unit} material={mats.screen} />
            <Boxes
              boxes={u.glowBoxes}
              geometry={unit}
              material={mats.glow}
              tint={OFF}
              onMesh={m => {
                glowRefs.current[i] = m;
              }}
            />
            {u.marks.map(([x, y, sz], k) => {
              const sc = sz / Math.max(MARK.width, MARK.height, 1e-6);
              return (
                <group key={k} position={[x, y, zf + 0.16]}>
                  {MARK.letters.map((l, j) => (
                    <mesh
                      key={j}
                      geometry={l.geometry}
                      material={mats.mark}
                      position={[l.x * sc, l.y * sc, 0]}
                      scale={[sc, sc, 0.08]}
                    />
                  ))}
                </group>
              );
            })}
            {u.bars.length > 0 && (
              <instancedMesh
                ref={barsRef}
                args={[unit, mats.bars, u.bars.length]}
                frustumCulled={false}
              />
            )}
          </group>
        ))}

        {/* the cables, all blue */}
        <instancedMesh
          key={`l${cables.loops.length}`}
          ref={loopRef}
          args={[cables.loop, mats.cable, cables.loops.length]}
          castShadow
          frustumCulled={false}
        />
        <instancedMesh
          key={`p${cables.plugs.length}`}
          ref={plugRef}
          args={[unit, mats.cable, cables.plugs.length]}
          frustumCulled={false}
        />
        {cables.side.map((g, i) => (
          <mesh
            key={i}
            ref={m => {
              cableRefs.current[i] = m;
            }}
            geometry={g}
            material={mats.cable}
            visible={false}
            castShadow
          />
        ))}
        <group ref={coilRef} position={cables.coil} visible={false}>
          {[0, 1, 2].map(k => (
            <mesh
              key={k}
              position={[k * 0.28, -k * 0.22, k * 0.16]}
              rotation={[0.15, 0.3 + k * 0.12, 0.1]}
              material={mats.cable}
              castShadow
            >
              <torusGeometry args={[1.6, 0.26, 6, 28]} />
            </mesh>
          ))}
        </group>

        {/* the window cleaners' gondolas off the rim, two technicians on each patching */}
        {c.techs &&
          gondolas.map((g, gi) => {
            const ropeTop = roofY + RIM_H + 2 - g.y;
            return (
              <group
                key={gi}
                ref={el => {
                  gondolaRefs.current[gi] = el;
                }}
                position={[g.x, g.y, gz]}
                visible={false}
              >
                {box("floor", [0, 0.15, 0], [7, 0.3, 1.8], mats.gondola)}
                {box("front", [0, 0.75, 0.85], [7, 0.9, 0.1], mats.gondola)}
                {[-1, 1].map(sd =>
                  box(
                    `side${sd}`,
                    [sd * 3.45, 0.75, 0],
                    [0.1, 0.9, 1.8],
                    mats.gondola
                  )
                )}
                {box("rail", [0, 1.25, -0.85], [7, 0.12, 0.12], mats.silver)}
                {[-1, 1].map(sd => (
                  <group key={sd} position-x={sd * 3.1}>
                    {box(
                      "rope",
                      [0, (ropeTop + 0.3) / 2, 0],
                      [0.08, ropeTop - 0.3, 0.08],
                      mats.rope,
                      false
                    )}
                    {box(
                      "davit",
                      [0, ropeTop - 1, davitZ],
                      [0.35, 2, 0.35],
                      mats.frame
                    )}
                    {box(
                      "arm",
                      [0, ropeTop, davitZ / 2],
                      [0.3, 0.3, -davitZ + 0.2],
                      mats.frame
                    )}
                  </group>
                ))}
                <Crowd
                  people={g.people}
                  colors={{
                    shirts: g.shirts,
                    skins: g.skins,
                    pants: "#2F3540"
                  }}
                  bpm={90}
                  rig={techRig}
                  y={0.3}
                />
              </group>
            );
          })}
      </group>

      {/* the toolless frame round the building: posts at the back corners, bars along the sides,
          the rim round the roof with the two carry handles, a caster under each corner */}
      <group ref={postsRef} visible={false}>
        {shell.posts.map(([x, z], i) =>
          box(`bp${i}`, [x, H / 2, z], [P, H, P], mats.frame)
        )}
      </group>
      <group ref={sideRef}>
        {shell.bars.map((b, i) => (
          <mesh
            key={i}
            position={[b.x, b.y, b.z]}
            rotation-y={b.yaw}
            scale={[b.w, b.h, b.d]}
            geometry={unit}
            material={mats.frame}
            visible={false}
            castShadow
          />
        ))}
      </group>
      <group ref={rimRef} visible={false}>
        {shell.rim.map((b, i) => (
          <mesh
            key={i}
            position={[b.x, b.y, b.z]}
            rotation-y={b.yaw}
            scale={[b.w, b.h, b.d]}
            geometry={unit}
            material={mats.frame}
            castShadow
            receiveShadow
          />
        ))}
        {c.handles &&
          shell.handles.map((hd, i) => (
            <group
              key={i}
              position={[hd.x, roofY + RIM_H, hd.z]}
              rotation-y={hd.yaw}
            >
              {[-1, 1].map(sd =>
                box(
                  `hu${sd}`,
                  [(sd * HANDLE_W) / 2, HANDLE_H / 2, 0],
                  [0.8, HANDLE_H, 0.8],
                  mats.frame
                )
              )}
              {box(
                "grip",
                [0, HANDLE_H, 0],
                [HANDLE_W + 0.8, 0.9, 0.9],
                mats.frame
              )}
            </group>
          ))}
      </group>
      {c.casters && (
        <group ref={castersRef} visible={false}>
          {shell.casters.map(([x, z, yaw], i) => (
            <group key={i} position={[x, 0, z]} rotation-y={yaw}>
              <mesh
                position={[0, 2, 0]}
                rotation-z={Math.PI / 2}
                material={mats.tire}
                castShadow
              >
                <cylinderGeometry args={[2, 2, 1.2, 20]} />
              </mesh>
              <mesh
                position={[0, 2, 0]}
                rotation-z={Math.PI / 2}
                material={mats.silver}
              >
                <cylinderGeometry args={[0.8, 0.8, 1.35, 12]} />
              </mesh>
              {[-1, 1].map(sd =>
                box(
                  `fork${sd}`,
                  [sd * 0.85, 3.1, 0],
                  [0.3, 2.6, 1.4],
                  mats.frame
                )
              )}
              {box("plate", [0, 4.6, 0], [3, 0.5, 3], mats.frame)}
            </group>
          ))}
        </group>
      )}

      {/* the front half of the roof: a giant LCM, the bezel round the blue screen, the U and the
          wordmark raised on it */}
      {panel && c.panel && (
        <group position={[pl.ox, roofY, pl.oz]} rotation-y={pl.yaw}>
          <group ref={panelRef} visible={false}>
            {geo.bezel && (
              <mesh
                geometry={geo.bezel}
                material={mats.bezel}
                castShadow
                receiveShadow
              />
            )}
            {geo.screen && (
              <mesh geometry={geo.screen} material={mats.panel} receiveShadow />
            )}
          </group>
          <group position={[0, 0.62, panel.cv]} rotation-x={-Math.PI / 2}>
            {panel.pieces.map((q, i) => (
              <mesh
                key={i}
                ref={m => {
                  pieceRefs.current[i] = m;
                }}
                geometry={q.l.geometry}
                material={mats.panelText}
                position={[q.x, q.y, 0]}
                visible={false}
                castShadow
              />
            ))}
          </group>
        </group>
      )}

      {/* the round pavilion on the roof: a drum under the access point */}
      {ap && c.pavilion && (
        <group position={[ap.x, 0, ap.z]}>
          <group ref={drumRef} position={[0, roofY, 0]} visible={false}>
            <mesh position={[0, drumH / 2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[drumR, drumR, drumH, 48]} />
              <meshLambertMaterial color={c.drumColor} />
            </mesh>
            {/* glass walls: white posts all round, a white band at the top */}
            {Array.from({ length: 28 }, (_, j) => {
              const t = (j / 28) * Math.PI * 2;
              return box(
                `post${j}`,
                [
                  Math.sin(t) * (drumR + 0.08),
                  drumH / 2,
                  Math.cos(t) * (drumR + 0.08)
                ],
                [0.32, drumH, 0.32],
                mats.white,
                false
              );
            })}
            <mesh position={[0, drumH - 0.35, 0]}>
              <cylinderGeometry
                args={[drumR + 0.15, drumR + 0.15, 0.7, 48, 1, true]}
              />
              <meshLambertMaterial color="#F4F4F2" side={THREE.DoubleSide} />
            </mesh>
            {/* doors toward the camera */}
            {doorAngles.map(a => (
              <group key={a} rotation-y={a + pl.yaw}>
                <mesh position={[0, 1.6, drumR + 0.05]}>
                  <boxGeometry args={[3, 3.2, 0.12]} />
                  <meshLambertMaterial
                    color="#FFF4D6"
                    emissive="#FFE7A8"
                    emissiveIntensity={0.35}
                  />
                </mesh>
              </group>
            ))}
          </group>
          <group ref={domeRef} position={[0, roofY + drumH, 0]} visible={false}>
            {/* the beam it shines down while it hovers */}
            <mesh
              ref={beamRef}
              geometry={beamGeo}
              material={beamMat}
              visible={false}
            />
            <mesh
              geometry={geo.dome}
              scale={[ap.R, ap.R, ap.R]}
              castShadow
              receiveShadow
            >
              <meshLambertMaterial color={c.apColor} />
            </mesh>
            <mesh
              position={[0, 0.226 * ap.R, 0]}
              rotation-x={Math.PI / 2}
              material={mats.ring}
            >
              <torusGeometry args={[0.39 * ap.R, 0.02 * ap.R, 8, 96]} />
            </mesh>
            {/* the U, small and grey on top, like on the real one */}
            <group position={[0, 0.242 * ap.R, 0]} rotation-y={az}>
              <group rotation-x={-Math.PI / 2}>
                {MARK.letters.map((l, i) => (
                  <mesh
                    key={i}
                    geometry={l.geometry}
                    position={[l.x * markScale, l.y * markScale, 0]}
                    scale={[markScale, markScale, 0.25]}
                  >
                    <meshLambertMaterial color={c.mark} />
                  </mesh>
                ))}
              </group>
            </group>
          </group>
        </group>
      )}

      {/* the roof deck round it */}
      {deck && (
        <group position={[deck.x, roofY, deck.z]} rotation-y={pl.yaw}>
          <group ref={deckRef} visible={false}>
            {geo.deck && (
              <mesh geometry={geo.deck} receiveShadow>
                <meshLambertMaterial color={c.deckWood} />
              </mesh>
            )}
          </group>
          <group ref={furnRef} visible={false} position-y={0.35}>
            {deck.loungers.map(([u, v], i) => (
              <group key={`l${i}`} position={[u, 0, v]}>
                {box("lb", [0, 0.25, 0], [1.1, 0.5, 2.6], mats.white)}
                <mesh
                  position={[0, 0.56, 0.1]}
                  scale={[0.95, 0.14, 2.2]}
                  geometry={unit}
                >
                  <meshLambertMaterial color={i % 2 ? UI_BLUE : "#FFFFFF"} />
                </mesh>
                <mesh
                  position={[0, 0.85, -1.05]}
                  rotation-x={-0.5}
                  scale={[0.95, 0.7, 0.14]}
                  geometry={unit}
                >
                  <meshLambertMaterial color={i % 2 ? UI_BLUE : "#FFFFFF"} />
                </mesh>
              </group>
            ))}
            {deck.corners.map(([u, v], i) => (
              <group key={`c${i}`} position={[u, 0, v]}>
                <mesh
                  position={[-1.9, 0.45, 0]}
                  scale={[0.9, 0.9, 3.6]}
                  geometry={unit}
                  castShadow
                >
                  <meshLambertMaterial color="#9AA0A8" />
                </mesh>
                <mesh
                  position={[0, 0.45, -1.9]}
                  scale={[3.6, 0.9, 0.9]}
                  geometry={unit}
                  castShadow
                >
                  <meshLambertMaterial color="#9AA0A8" />
                </mesh>
                {box("tbl", [0, 0.3, 0], [1.6, 0.6, 1.6], mats.wood)}
                <mesh position={[0.6, 1.8, 0.6]}>
                  <cylinderGeometry args={[0.06, 0.06, 3.2, 6]} />
                  <meshLambertMaterial color="#D8DBDE" />
                </mesh>
                <mesh position={[0.6, 3.4, 0.6]} castShadow>
                  <coneGeometry args={[2.4, 0.8, 8]} />
                  <meshLambertMaterial
                    color={i % 2 ? "#FFFFFF" : UI_BLUE}
                    flatShading
                  />
                </mesh>
              </group>
            ))}
            {deck.planters.map(([u, v], i) => (
              <group key={`p${i}`} position={[u, 0, v]}>
                {box("pl", [0, 0.5, 0], [1.8, 1, 1.8], mats.unit)}
                <mesh position={[0, 1.9, 0]} castShadow>
                  <icosahedronGeometry args={[1.3, 0]} />
                  <meshLambertMaterial color="#4FA83A" flatShading />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      )}
      <Crowd
        people={deckPeople}
        colors={{
          shirts: [
            "#FFFFFF",
            "#BFD7EA",
            "#1D3557",
            UI_BLUE,
            "#E9C46A",
            "#E76F51",
            "#2A9D8F"
          ],
          skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
          pants: "#2F3540"
        }}
        bpm={96}
        rig={crowdRig}
        y={roofY + 0.35}
      />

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
      {CRANES.map(([mx, my], i) => (
        <Crane
          key={i}
          position={[mx, 0, -my]}
          height={H + 12}
          jib={34}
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
