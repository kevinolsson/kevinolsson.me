import React from "react";
import { glowRef } from "./night";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { motion } from "./lifeClock";
import { folder, useControls } from "leva";
import wordmarkSvg from "./assets/handelsbanken-wordmark.svg?raw";
import {
  CityBuilding,
  hash,
  Hero,
  normalizePolygon,
  PARAPET
} from "./cityGeometry";
import { Look } from "./CameraRig";
import { anims, spring } from "./heroShared";
import {
  along,
  Crane,
  craneRig,
  fillInstances,
  inRing,
  offsetRing,
  pathOf,
  ringArea,
  scaffoldAround,
  setCrane,
  Truck,
  TruckKind,
  XZ
} from "./construction";
import { svgLetters } from "./heroLetters";
import { BankCard, CARD_ASPECT, CardColors } from "./bankCard";
import { Crowd, CrowdRig, Person } from "./people";
import { Party, PartyRig, XYZ } from "./party";

/*
 * Handelsbanken, exaggerated (from Kevin's sketches). Arriving plays a construction timelapse:
 * trucks roll in and two cranes go up (one in the courtyard), one scaffold climbs the block, the
 * block stacks extra floors and turns brand blue inside it (the shared hero build, retimed), the
 * scaffold comes off top-down and the wordmark pops out in white along the top floors of the long
 * facade on the camera's left. Then a glass pavilion rises on the right of the roof, a giant
 * Bankkort drops on as its roof, a wood terrace opens beside it and people walk out of the
 * pavilion's doors to the coffee bar, the tables and the ping pong. Owns the "Handelsbanken"
 * Tweak folder (its build time and floors also drive the shared build).
 */

const HB_BLUE = "#005FA5";

// Steps along the build progress p: one construction, start to finish.
const CRANE_UP = 0.05;
const SCAFFOLD_OLD = 0.08; // the scaffold climbs the old block
const FLOORS_FROM = 0.08; // the block stacks its extra floors (the shared build's floors)
const FLOORS_TO = 0.3;
const CRANE_A_DOWN_FROM = 0.28; // the courtyard crane leaves before the pavilion roofs it over
const CRANE_A_DOWN_TO = 0.32;
const PAV_FROM = 0.32; // the pavilion stacks its floors on the roof, in its own scaffold
const PAV_TO = 0.42;
const CARD_AT = 0.43; // the east crane swings the card in and lowers it onto the pavilion
const CLAD_FROM = 0.46; // the facade turns blue floor by floor (the shared build's color)
const CLAD_TO = 0.64;
const SCAFFOLD_DOWN_FROM = 0.64; // the scaffold comes off top-down; the letters pop out behind it
const SCAFFOLD_DOWN_TO = 0.76;
const CRANE_B_DOWN_FROM = 0.74;
const CRANE_B_DOWN_TO = 0.8;
const TRUCKS_OUT = 0.76;
const DECK_AT = 0.78;
const FURNITURE_AT = 0.81;
const CROWD_FROM = 0.86;
const CROWD_TO = 0.97;
const BALLOONS_AT = 0.92;
const ROAD_Y = 1.0;
// spring slots
const DECK = 1;
const BALLOONS = 2;
const FURNITURE = 3;
const LETTERS = 4;

// The shared build's steps (floors 0 to 0.3, blue 0.3 to 0.7) in this build's time.
export const handelsbankenRemap = (p: number) => {
  if (p < FLOORS_FROM) return 0;
  if (p < FLOORS_TO)
    return (0.3 * (p - FLOORS_FROM)) / (FLOORS_TO - FLOORS_FROM);
  if (p < CLAD_FROM) return 0.3;
  if (p < CLAD_TO) return 0.3 + (0.4 * (p - CLAD_FROM)) / (CLAD_TO - CLAD_FROM);
  return Math.min(1, 0.7 + (0.3 * (p - CLAD_TO)) / (1 - CLAD_TO));
};

const PONG_LEN = 4.4; // table, exaggerated about 1.6 times like the people
const PONG_W = 2.45;
const PONG_Y = 1.2;

/*
 * The site, in map meters (x east, y north): trucks park on the street along the south-east
 * facade, on the street up its east side and by the roundabout off the west tip. Spots are x, y,
 * heading (° from east), with the way in; they leave the way they came.
 */
const EAST_IN = [
  [-395, 345],
  [-488, 337],
  [-501, 342],
  [-509, 357]
];
const WEST_IN = [
  [-760, 318],
  [-722, 340],
  [-700, 356]
];
const back = (pts: number[][]) => [...pts].reverse();
const SITES: { kind: TruckKind; at: number[]; in: number[][] }[] = [
  { kind: "mixer", at: [-524, 349.5, 207], in: EAST_IN },
  { kind: "flatbed", at: [-540, 341.3, 207], in: EAST_IN },
  { kind: "dump", at: [-556, 333.1, 207], in: EAST_IN },
  { kind: "mixer", at: [-516, 371, 117], in: EAST_IN },
  { kind: "dump", at: [-692, 361.5, 37], in: WEST_IN },
  { kind: "flatbed", at: [-683, 368.4, 37], in: WEST_IN }
];
// the second crane stands by the east face, within reach of the pavilion (it drops the card in)
const CRANE_EAST: XZ = [-526, 410];

export const useHandelsbankenControls = () =>
  useControls("Handelsbanken", {
    buildTime: {
      value: 3.4,
      min: 0.5,
      max: 15,
      step: 0.1,
      label: "build (s)"
    },
    floors: { value: 4, min: 0, max: 8, step: 1, label: "extra floors" },
    Wordmark: folder(
      {
        wordmark: true,
        wordColor: { value: "#FFFFFF", label: "color" },
        wordHeight: {
          value: 11.9,
          min: 2,
          max: 20,
          step: 0.5,
          label: "height (m)"
        },
        wordDepth: {
          value: 1.2,
          min: 0.2,
          max: 4,
          step: 0.1,
          label: "raised (m)"
        },
        wordGlow: { value: 0.2, min: 0, max: 1, step: 0.01, label: "glow" },
        wordTop: {
          value: 5,
          min: 0,
          max: 15,
          step: 0.5,
          label: "below roof (m)"
        }
      },
      { collapsed: true }
    ),
    Pavilion: folder(
      {
        pavilion: { value: true, label: "card pavilion" },
        cardWidth: {
          value: 48,
          min: 8,
          max: 50,
          step: 0.5,
          label: "card width (m)"
        },
        pavilionHeight: {
          value: 10,
          min: 3,
          max: 20,
          step: 0.5,
          label: "height (m)"
        },
        pavWalls: { value: "#EEF1F4", label: "walls" },
        pavGlass: { value: "#6FA9D6", label: "windows" },
        walkway: { value: "#D9D6CF", label: "walkway" },
        frame: { value: "#F2F2EF", label: "door frames" },
        cardFace: { value: "#26BBEC", label: "card" },
        cardEdge: { value: "#0B6FB4", label: "card edge" },
        cardTime: {
          value: 0.8,
          min: 0.2,
          max: 3,
          step: 0.05,
          label: "card on the crane (s)"
        }
      },
      { collapsed: true }
    ),
    Terrace: folder(
      {
        terraceWidth: {
          value: 24,
          min: 8,
          max: 50,
          step: 1,
          label: "width (m)"
        },
        tables: { value: 8, min: 0, max: 16, step: 1, label: "coffee tables" },
        pingpong: { value: true, label: "ping pong" },
        pongColor: { value: "#1E8C4E", label: "ping pong table" },
        people: { value: 50, min: 0, max: 120, step: 1 },
        deckWood: { value: "#B98A5E", label: "decking" },
        parasol: { value: HB_BLUE, label: "parasols" },
        balloons: true
      },
      { collapsed: true }
    ),
    Construction: folder(
      {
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
export type HandelsbankenConfig = ReturnType<typeof useHandelsbankenControls>;

const WORDMARK = svgLetters(wordmarkSvg);

// a point in a camera-aligned frame (u right, v toward the camera) around (ox, oz), in the scene
const place = (
  ox: number,
  oz: number,
  yaw: number,
  u: number,
  v: number
): XZ => [
  ox + u * Math.cos(yaw) + v * Math.sin(yaw),
  oz - u * Math.sin(yaw) + v * Math.cos(yaw)
];

interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}
interface Layout {
  // the roof terrace's frame: turned like the block's front-right face (u along it, v out of it)
  yaw: number;
  ring: XZ[];
  holes: XZ[][];
  facade: { x: number; z: number; yaw: number; len: number } | null;
  // the pavilion (center, width along u, depth along v) and the terrace beside it, both in the
  // camera-aligned frame around the pavilion's center; items are (u, v) in that frame
  pav: Rect | null;
  // the roof beside it, filled: a wood deck along the pavilion's left wall, a mini park beyond
  deck: {
    poly: UV[];
    // the pavilion's wall (u) and the deck's edge with the park (u)
    uL: number;
    uP: number;
    // the stretch of the pavilion's wall the deck runs along (v)
    v0: number;
    v1: number;
    // edges with a railing, and the edge with the park (planters)
    rails: [UV, UV][];
    parkSide: [UV, UV][];
  } | null;
  park: {
    poly: UV[];
    lawn: UV[];
    trees: UV[];
    benches: { at: UV; yaw: number }[];
  } | null;
  doors: number[];
  pong: UV | null;
  tables: { u: number; v: number; parasol: boolean }[];
  groups: UV[];
  // people on their own along the railing, looking out
  loners: { at: UV; yaw: number }[];
  courtyard: XZ | null;
}

type UV = [number, number];

// Keep the part of a polygon where f(p) >= 0 (f linear): Sutherland-Hodgman against one line.
const clipPoly = (poly: UV[], f: (p: UV) => number): UV[] => {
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
// how far a point is from a polygon's edges
const edgeDist = (p: UV, poly: UV[]) => {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = THREE.MathUtils.clamp(
      ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1),
      0,
      1
    );
    d = Math.min(d, Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]));
  }
  return d;
};
// spots inside a polygon on a grid, at least `clear` from its edges
const spots = (poly: UV[], clear: number, step = 1.5) => {
  const us = poly.map(q => q[0]);
  const vs = poly.map(q => q[1]);
  const out: UV[] = [];
  for (let u = Math.min(...us); u <= Math.max(...us); u += step)
    for (let v = Math.min(...vs); v <= Math.max(...vs); v += step)
      if (inRing(u, v, poly as XZ[]) && edgeDist([u, v], poly) >= clear)
        out.push([u, v]);
  return out;
};
// spread out: keep picking the spot farthest from everything taken, while it is at least minD away
const spread = (cands: UV[], taken: UV[], n: number, minD: number) => {
  const out: UV[] = [];
  for (let k = 0; k < n; k++) {
    let best: UV | null = null;
    let bestD = minD;
    for (const c of cands) {
      let d = Infinity;
      for (const t of [...taken, ...out])
        d = Math.min(d, Math.hypot(c[0] - t[0], c[1] - t[1]));
      if (d > bestD) {
        bestD = d;
        best = c;
      }
    }
    if (!best) break;
    out.push(best);
  }
  return out;
};

/*
 * Where everything goes. The wordmark: the longest wall facing the camera and to its left. The
 * pavilion: as far right and forward on the roof as its card fits (it may roof over the
 * courtyard). The terrace: beside it on its left, as wide as fits, with the doors, a coffee bar,
 * the ping pong in the middle and tables round it.
 */
const layout = (
  b: CityBuilding,
  az: number,
  cardW: number,
  terraceW: number,
  tables: number
): Layout => {
  const cam: XZ = [Math.sin(az), Math.cos(az)];
  const right: XZ = [Math.cos(az), -Math.sin(az)];
  const dot = (a: XZ, v: XZ) => a[0] * v[0] + a[1] * v[1];
  const poly = normalizePolygon(b.r);
  const ring = poly.outer.map(p => [p.x, -p.y] as XZ);
  const holes = poly.holes.map(h => h.map(p => [p.x, -p.y] as XZ));

  const sign = Math.sign(ringArea(ring)) || 1;
  let facade: Layout["facade"] = null;
  let best = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az0] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az0);
    if (len < 1) continue;
    const n: XZ = [(sign * (bz - az0)) / len, (-sign * (bx - ax)) / len];
    if (dot(n, cam) < 0.2 || dot(n, right) > -0.1 || len <= best) continue;
    best = len;
    facade = {
      x: (ax + bx) / 2 + n[0] * 0.05,
      z: (az0 + bz) / 2 + n[1] * 0.05,
      yaw: Math.atan2(n[0], n[1]),
      len
    };
  }

  // the pavilion and terrace line up with the block: u along its front-right face (the longest
  // wall facing the camera and to its right), v out of that face
  let yaw = az;
  let along = 0;
  for (let i = 0; i < ring.length; i++) {
    const [ax, az0] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, bz - az0);
    if (len < 1) continue;
    const n: XZ = [(sign * (bz - az0)) / len, (-sign * (bx - ax)) / len];
    if (dot(n, cam) < 0.2 || dot(n, right) < 0.1 || len <= along) continue;
    along = len;
    // v = (sin yaw, cos yaw) = n, so u = (cos yaw, -sin yaw) runs along the face
    yaw = Math.atan2(n[0], n[1]);
  }
  const uAxis: XZ = [Math.cos(yaw), -Math.sin(yaw)];
  const vAxis: XZ = [Math.sin(yaw), Math.cos(yaw)];

  // a rectangle in that frame around (x, z) is on the roof (holes allowed: they get roofed over)
  const inside = (x: number, z: number) => inRing(x, z, ring);
  const fits = (
    x: number,
    z: number,
    u0: number,
    u1: number,
    v0: number,
    v1: number
  ) => {
    for (let u = u0; u <= u1 + 1e-6; u += Math.max((u1 - u0) / 6, 0.5))
      for (let v = v0; v <= v1 + 1e-6; v += Math.max((v1 - v0) / 6, 0.5)) {
        const [px, pz] = place(x, z, yaw, u, v);
        if (!inside(px, pz)) return false;
      }
    return true;
  };
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [x, z] of ring) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  const mid: XZ = [(x0 + x1) / 2, (z0 + z1) / 2];
  const rel = (p: XZ): XZ => [p[0] - mid[0], p[1] - mid[1]];

  let pav = null as Rect | null;
  for (const w of [cardW, cardW * 0.85, cardW * 0.7, cardW * 0.55]) {
    const d = w * CARD_ASPECT;
    let score = -Infinity;
    for (let x = x0; x <= x1; x += 1.5)
      for (let z = z0; z <= z1; z += 1.5) {
        // in from the roof's edges, with room for a walkway round it
        if (!fits(x, z, -w / 2 - 5, w / 2 + 5, -d / 2 - 5, d / 2 + 5)) continue;
        const s = dot(rel([x, z]), uAxis) + 0.5 * dot(rel([x, z]), vAxis);
        if (s > score) {
          score = s;
          pav = { x, z, w, d };
        }
      }
    if (pav) break;
  }

  // the rest of the roof, in the pavilion's frame: a deck along its left wall, a park beyond
  let deck = null as Layout["deck"];
  let park = null as Layout["park"];
  const doors: number[] = [];
  let pong: Layout["pong"] = null;
  let out: Layout["tables"] = [];
  let groups: Layout["groups"] = [];
  const loners: Layout["loners"] = [];
  if (pav) {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const roof = ring.map(([x, z]): UV => {
      const dx = x - pav!.x;
      const dz = z - pav!.z;
      return [dx * cs - dz * sn, dx * sn + dz * cs];
    });
    const uL = -pav.w / 2;
    const uMin = Math.min(...roof.map(q => q[0]));
    const T = THREE.MathUtils.clamp(
      terraceW,
      10,
      Math.max(10, (uL - uMin) * 0.55)
    );
    const uP = uL - T;
    const poly = clipPoly(
      clipPoly(roof, q => uL - q[0]),
      q => q[0] - uP
    );
    const parkPoly = clipPoly(roof, q => uP - q[0]);
    if (poly.length >= 3) {
      // where the deck meets the pavilion's wall
      const wall = poly.filter(q => Math.abs(q[0] - uL) < 0.05).map(q => q[1]);
      const v0 = Math.max(Math.min(...wall), -pav.d / 2);
      const v1 = Math.min(Math.max(...wall), pav.d / 2);
      const rails: [UV, UV][] = [];
      const parkSide: [UV, UV][] = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) continue;
        if (Math.abs(a[0] - uL) < 0.05 && Math.abs(b[0] - uL) < 0.05) continue;
        if (Math.abs(a[0] - uP) < 0.05 && Math.abs(b[0] - uP) < 0.05)
          parkSide.push([a, b]);
        else rails.push([a, b]);
      }
      deck = { poly, uL, uP, v0, v1, rails, parkSide };
      doors.push(v0 + (v1 - v0) * 0.3, v0 + (v1 - v0) * 0.7);
      const vm = (v0 + v1) / 2;
      // the coffee bar between the doors keeps its stretch of the wall
      const free = spots(poly, 3).filter(
        q => !(q[0] > uL - 6.5 && Math.abs(q[1] - vm) < 6.5)
      );
      const middle: UV = [
        poly.reduce((s2, q) => s2 + q[0], 0) / poly.length,
        poly.reduce((s2, q) => s2 + q[1], 0) / poly.length
      ];
      const court = free
        .filter(q => edgeDist(q, poly) >= 6)
        .sort(
          (a, b) =>
            Math.hypot(a[0] - middle[0], a[1] - middle[1]) -
            Math.hypot(b[0] - middle[0], b[1] - middle[1])
        )[0];
      if (court) pong = court;
      const taken: UV[] = [[uL - 2, vm], ...(pong ? [pong] : [])];
      const nearPong = (q: UV) =>
        pong && Math.abs(q[0] - pong[0]) < 7.5 && Math.abs(q[1] - pong[1]) < 6;
      const tableSpots = spread(
        free.filter(q => !nearPong(q) && edgeDist(q, poly) >= 3.5),
        taken,
        tables,
        8
      );
      out = tableSpots.map(([u, v], i) => ({ u, v, parasol: i % 2 === 0 }));
      groups = spread(
        free.filter(q => !nearPong(q)),
        [...taken, ...tableSpots],
        Math.ceil(tables * 0.6),
        5.5
      );
      // a few along the railing, looking out
      for (const [a, b] of rails) {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const nu = (b[1] - a[1]) / len;
        const nv = -(b[0] - a[0]) / len;
        // the normal pointing out of the deck
        const mid: UV = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const sgn = inRing(mid[0] + nu, mid[1] + nv, poly as XZ[]) ? -1 : 1;
        for (let t = 6; t < len - 4; t += 11) {
          const f = t / len;
          const q: UV = [
            a[0] + (b[0] - a[0]) * f - sgn * nu * 1.4,
            a[1] + (b[1] - a[1]) * f - sgn * nv * 1.4
          ];
          if (
            [...taken, ...tableSpots, ...groups].some(
              o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 4
            )
          )
            continue;
          loners.push({ at: q, yaw: Math.atan2(-(sgn * nv), sgn * nu) });
        }
      }
    }
    if (parkPoly.length >= 3 && Math.abs(ringArea(parkPoly as XZ[])) > 60) {
      const lawn = offsetRing(parkPoly as XZ[], -2.5) as UV[];
      const trees = spread(spots(lawn, 2.5), [], 9, 6);
      const benches: { at: UV; yaw: number }[] = [];
      for (let i = 0; i < lawn.length && benches.length < 4; i++) {
        const a = lawn[i];
        const b = lawn[(i + 1) % lawn.length];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 10) continue;
        const nu = (b[1] - a[1]) / len;
        const nv = -(b[0] - a[0]) / len;
        const mid: UV = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const sgn = inRing(mid[0] + nu, mid[1] + nv, lawn as XZ[]) ? 1 : -1;
        const q: UV = [mid[0] + sgn * nu * 1.6, mid[1] + sgn * nv * 1.6];
        if (trees.some(t => Math.hypot(t[0] - q[0], t[1] - q[1]) < 3)) continue;
        // facing into the lawn
        benches.push({ at: q, yaw: Math.atan2(-(sgn * nv), sgn * nu) });
      }
      park = { poly: parkPoly, lawn, trees, benches };
    }
  }

  // the courtyard crane stands in the biggest hole
  let courtyard: XZ | null = null;
  let area = 0;
  for (const h of holes) {
    const a = Math.abs(ringArea(h));
    if (a > area) {
      area = a;
      const cxz = h.reduce<XZ>((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
      courtyard = [cxz[0] / h.length, cxz[1] / h.length];
    }
  }
  return {
    yaw,
    ring,
    holes,
    facade,
    pav,
    deck,
    park,
    doors,
    pong,
    tables: out,
    groups,
    loners,
    courtyard
  };
};

const CHAIRS: [number, number][] = [
  [1.35, 0],
  [-1.35, 0],
  [0, 1.35],
  [0, -1.35]
];

export const HandelsbankenExtras = ({
  hero,
  building,
  look,
  c
}: {
  hero: Hero;
  building: CityBuilding;
  look: Look;
  c: HandelsbankenConfig;
}) => {
  const az = THREE.MathUtils.degToRad(look.azimuth);
  const fh = look.floorHeight;
  const oldRoof = Math.max(building.mh + 0.5, building.h);
  const finalTop = oldRoof + c.floors * fh;
  // the terrace is a platform over the roof's low walls (the old courtyard's edge runs under
  // it); they grow with the block, so the platform clears them at its final height
  const deckH =
    (PARAPET * (finalTop - building.mh)) / Math.max(oldRoof - building.mh, 1) +
    0.3;
  const L = React.useMemo(
    () => layout(building, az, c.cardWidth, c.terraceWidth, c.tables),
    [building, az, c.cardWidth, c.terraceWidth, c.tables]
  );
  const pav = L.pav;
  const deck = L.deck;
  // pavilion frame to scene
  const at = React.useCallback(
    (u: number, v: number): XZ =>
      pav ? place(pav.x, pav.z, L.yaw, u, v) : [0, 0],
    [pav, L.yaw]
  );

  const wordScale = L.facade
    ? Math.min(c.wordHeight, (L.facade.len * 0.9) / WORDMARK.width)
    : 0;

  // the crowd, spread over the deck and the park: out of the doors to the coffee bar first, then
  // the game, the tables, small groups, people along the railing, and out into the park
  const people = React.useMemo(() => {
    const out: Person[] = [];
    if (!pav || !deck) return out;
    let k = 0;
    const door = (v: number): [number, number] => {
      const d = L.doors.reduce((a, b) =>
        Math.abs(b - v) < Math.abs(a - v) ? b : a
      );
      return at(deck.uL - 1.2, d);
    };
    const add = (
      u: number,
      v: number,
      yawOrLook: number | UV,
      pose: Person["pose"],
      reach?: number
    ) => {
      const [x, z] = at(u, v);
      let yaw: number;
      if (typeof yawOrLook === "number") yaw = yawOrLook + L.yaw;
      else {
        const [tx, tz] = at(yawOrLook[0], yawOrLook[1]);
        yaw = Math.atan2(-(tz - z), tx - x);
      }
      out.push({
        x,
        z,
        yaw,
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2),
        reach,
        from: door(v)
      });
    };
    const vm = (deck.v0 + deck.v1) / 2;
    for (let i = 0; i < 3; i++)
      add(deck.uL - 3.4 - i * 0.9, vm + (i - 1) * 1.3, [deck.uL, vm], "stand");
    if (L.pong && c.pingpong) {
      const [u, v] = L.pong;
      add(u - PONG_LEN / 2 - 1.1, v, [u, v], "play", 0.8);
      add(u + PONG_LEN / 2 + 1.1, v, [u, v], "play", 0.8);
    }
    L.tables.forEach((t, i) => {
      const seats = 2 + (i % 2);
      for (let s2 = 0; s2 < seats && s2 < CHAIRS.length; s2++)
        add(t.u + CHAIRS[s2][0], t.v + CHAIRS[s2][1], [t.u, t.v], "sit");
    });
    L.groups.forEach(([u, v], i) => {
      const n = 2 + (i % 2);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 + i;
        add(u + Math.cos(a) * 0.9, v + Math.sin(a) * 0.9, [u, v], "stand");
      }
    });
    L.loners.forEach(l => add(l.at[0], l.at[1], l.yaw, "stand"));
    if (L.pong && c.pingpong) {
      const [u, v] = L.pong;
      add(u + 0.4, v + 3.8, [u, v], "stand");
      add(u - 1.6, v - 3.7, [u, v], "stand");
    }
    return out.slice(0, c.people);
  }, [pav, deck, L, at, c.pingpong, c.people]);
  // the park's people, on the lawn: on the benches and under the trees; they come over from the
  // deck's edge
  const parkPeople = React.useMemo(() => {
    const out: Person[] = [];
    if (!pav || !deck || !L.park) return out;
    const gate = at(deck.uP - 1, (deck.v0 + deck.v1) / 2);
    let k = 0;
    const add = (u: number, v: number, yaw: number, pose: Person["pose"]) => {
      const [x, z] = at(u, v);
      out.push({
        x,
        z,
        yaw: yaw + L.yaw,
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2),
        from: gate
      });
    };
    L.park.benches.forEach(b => {
      for (const side of [-0.6, 0.6])
        add(
          b.at[0] + Math.sin(b.yaw) * side,
          b.at[1] + Math.cos(b.yaw) * side,
          b.yaw,
          "sit"
        );
    });
    L.park.trees
      .slice(0, 4)
      .forEach(([u, v], i) =>
        add(
          u + 2.4,
          v + (i % 2 ? 1.5 : -1.5),
          Math.PI + (i % 2 ? 0.5 : -0.5),
          "stand"
        )
      );
    return out;
  }, [pav, deck, L, at]);

  const crowdRig = React.useMemo<CrowdRig>(() => ({ shown: 0 }), []);
  const partyRig = React.useMemo<PartyRig>(() => ({ k: 0 }), []);
  const balloons = React.useMemo(() => {
    const anchors: XYZ[] = [];
    if (!deck) return anchors;
    const pts: UV[] = [
      [deck.uL - 1.5, L.doors[0] ?? 0],
      [deck.uL - 1.5, L.doors[1] ?? 0],
      ...deck.parkSide.map(([a]) => a)
    ];
    for (const [u, v] of pts) {
      const [x, z] = at(u, v);
      anchors.push([x, deckH + 0.1, z]);
    }
    return anchors;
  }, [deck, L.doors, at, deckH]);

  const cardColors = React.useMemo<CardColors>(
    () => ({
      face: c.cardFace,
      edge: c.cardEdge,
      stripe: ["#00305C", "#0A4C86", HB_BLUE, "#1A86CF", "#0B6FB4"]
    }),
    [c.cardFace, c.cardEdge]
  );

  // construction: one scaffold round the block, two cranes, trucks
  const lift = fh / 2;
  // the pavilion is whole floors tall and gets its own stretch of the one scaffold
  const pavFloors = Math.max(1, Math.round(c.pavilionHeight / fh));
  const pavH = pavFloors * fh;
  const scaffold = React.useMemo(() => {
    const parts = [{ ring: L.ring, top: finalTop }];
    if (pav && c.pavilion) {
      const hw = pav.w / 2 - 0.6;
      const hd = pav.d / 2 - 0.6;
      parts.push({
        ring: [
          [-hw, -hd],
          [hw, -hd],
          [hw, hd],
          [-hw, hd]
        ].map(([u, v]) => place(pav.x, pav.z, L.yaw, u, v)),
        top: finalTop + pavH,
        base: finalTop
      } as (typeof parts)[number]);
    }
    return scaffoldAround(parts, lift, 1.6, 3, 4);
  }, [L.ring, L.yaw, pav, c.pavilion, finalTop, pavH, lift]);
  const scafRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(
    () =>
      fillInstances(scafRef.current, scaffold, [
        new THREE.Color(c.steel),
        new THREE.Color(c.boards)
      ]),
    [scaffold, c.steel, c.boards]
  );
  const craneA = React.useMemo(() => craneRig(), []);
  const craneB = React.useMemo(() => craneRig(), []);
  const east: XZ = [CRANE_EAST[0], -CRANE_EAST[1]];
  const eastReach = pav ? Math.hypot(pav.x - east[0], pav.z - east[1]) : 20;
  // which way the east crane swings the card away: the side away from the building
  const cardSwing = React.useMemo(() => {
    if (!pav) return 1.9;
    const to = Math.atan2(-(pav.z - -CRANE_EAST[1]), pav.x - CRANE_EAST[0]);
    const away = (sgn: number) => {
      const a = to + sgn * 1.9;
      return Math.hypot(
        CRANE_EAST[0] + Math.cos(a) * eastReach - hero.center[0],
        -CRANE_EAST[1] - Math.sin(a) * eastReach - hero.center[1]
      );
    };
    return away(1) >= away(-1) ? 1.9 : -1.9;
  }, [pav, eastReach, hero.center]);
  const paths = React.useMemo(
    () =>
      SITES.map(s => ({
        in: pathOf([...s.in, [s.at[0], s.at[1]]]),
        out: pathOf([[s.at[0], s.at[1]], ...back(s.in)])
      })),
    []
  );
  const unitBox = React.useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const holeCaps = React.useMemo(
    () =>
      L.holes.map(h => {
        const g = new THREE.ShapeGeometry(
          new THREE.Shape(h.map(([x, z]) => new THREE.Vector2(x, -z)))
        );
        g.rotateX(-Math.PI / 2);
        return g;
      }),
    [L.holes]
  );
  React.useEffect(
    () => () => {
      unitBox.dispose();
      holeCaps.forEach(g => g.dispose());
    },
    [unitBox, holeCaps]
  );
  // the deck (a platform over the old courtyard's walls), the park's paving and lawn, in the
  // pavilion's frame
  const terraceGeo = React.useMemo(() => {
    const prism = (poly: UV[], h: number) => {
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
      deck: L.deck ? prism(L.deck.poly, deckH) : null,
      paving: L.park ? prism(L.park.poly, 0.35) : null,
      lawn: L.park && L.park.lawn.length >= 3 ? prism(L.park.lawn, 0.5) : null
    };
  }, [L, deckH]);
  React.useEffect(
    () => () => Object.values(terraceGeo).forEach(g => g?.dispose()),
    [terraceGeo]
  );
  const wordRef = React.useRef<THREE.Group>(null);
  const letterRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const roofRef = React.useRef<THREE.Group>(null);
  const pavRef = React.useRef<THREE.Group>(null);
  const cardRef = React.useRef<THREE.Group>(null);
  const capRef = React.useRef<THREE.Group>(null);
  const terraceRef = React.useRef<THREE.Group>(null);
  const furnitureRef = React.useRef<THREE.Group>(null);
  // the courtyard's cover takes the old roof's color until the block turns blue
  const capMat = React.useMemo(() => new THREE.MeshLambertMaterial(), []);
  React.useEffect(() => () => capMat.dispose(), [capMat]);
  const ballRef = React.useRef<THREE.Mesh>(null);
  const truckRefs = React.useRef<(THREE.Group | null)[]>([]);
  const mixerRefs = React.useRef<(THREE.Group | null)[]>([]);

  const st = React.useMemo(
    () => ({
      x: new Float32Array(LETTERS + WORDMARK.letters.length),
      v: new Float32Array(LETTERS + WORDMARK.letters.length),
      t: 0,
      // the card on the crane: 0 swung away (gone), 0.55 high over the pavilion, 1 in place
      card: 0,
      tmp: [0, 0, 0]
    }),
    []
  );
  const frac = (a: number, b: number, x: number) =>
    THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  useFrame((_, delta) => {
    const a = anims.get(hero);
    if (!a) return;
    const dt = Math.min(delta, 0.1);
    st.t += motion.reduced ? 0 : dt;
    const p = a.p;
    const w = Math.PI * 2 * 2.5;
    const zeta = 0.52;
    const pop = (slot: number, on: boolean) => {
      spring(st.x, st.v, slot, on ? 1 : 0, dt, w, zeta);
      return Math.max(st.x[slot], 0);
    };
    const top = a.top;
    if (roofRef.current) roofRef.current.position.y = top;
    if (wordRef.current) wordRef.current.position.y = top;
    const pavOn = Math.min(
      pavFloors,
      Math.ceil(frac(PAV_FROM, PAV_TO, p) * pavFloors)
    );

    // one scaffold: up the old block, a lift over the new floors, then over the pavilion's,
    // off again top-down
    let levels = 0;
    if (c.scaffold && p > 0) {
      if (p < SCAFFOLD_OLD)
        levels = Math.ceil((p / SCAFFOLD_OLD) * ((oldRoof + 1) / lift));
      else if (p < PAV_FROM) levels = Math.ceil((top + 1) / lift) + 1;
      else if (p < SCAFFOLD_DOWN_FROM)
        levels = Math.ceil((finalTop + pavOn * fh + 1) / lift) + 1;
      else
        levels = Math.ceil(
          (1 - frac(SCAFFOLD_DOWN_FROM, SCAFFOLD_DOWN_TO, p)) * scaffold.levels
        );
    }
    levels = Math.min(levels, scaffold.levels);
    if (scafRef.current) scafRef.current.count = scaffold.cum[levels];

    // cranes: up first; the courtyard one leaves before the pavilion roofs the courtyard over,
    // the east one drops the card in and leaves with the scaffold
    const craneUp = (from: number, to: number) =>
      c.cranes && p > 0
        ? p < from
          ? frac(0, CRANE_UP, p)
          : 1 - frac(from, to, p)
        : 0;
    const hook = Math.min(top + 6, finalTop + 8);
    if (L.courtyard)
      setCrane(
        craneA,
        craneUp(CRANE_A_DOWN_FROM, CRANE_A_DOWN_TO),
        0.6 + 2.2 * Math.sin(p * 9),
        12 + 6 * Math.sin(p * 13),
        hook
      );
    /*
     * The card rides the east crane, on its own clock so it reads even when the building comes
     * down fast: building up, the crane swings it in high over the pavilion and lowers it onto
     * it; coming down, it lifts it straight up and swings it away, where it's gone.
     */
    const cardOn = c.pavilion && p >= CARD_AT;
    const cardRate = dt / Math.max(c.cardTime * (cardOn ? 1 : 0.7), 0.05);
    st.card = THREE.MathUtils.clamp(
      st.card + (cardOn ? cardRate : -cardRate),
      0,
      1
    );
    const ct = st.card;
    const toPav = pav
      ? Math.atan2(-(pav.z - east[1]), pav.x - east[0])
      : -Math.PI / 2;
    const placedY = finalTop + pavH;
    const highY = placedY + 12;
    const swungIn = THREE.MathUtils.smoothstep(ct, 0, 0.55);
    const lowered = THREE.MathUtils.smoothstep(ct, 0.55, 1);
    const jib = toPav + cardSwing * (1 - swungIn);
    const cardY = highY + (placedY - highY) * lowered;
    // waiting at the swung-away point just before it's needed, or carrying it
    const carrying =
      (ct > 0 && ct < 1) || (cardOn && ct === 0) || (!cardOn && ct === 1);
    const waiting = !carrying && p >= CARD_AT - 0.06 && p < CARD_AT;
    if (carrying || waiting)
      setCrane(
        craneB,
        Math.max(craneUp(CRANE_B_DOWN_FROM, CRANE_B_DOWN_TO), 1),
        jib,
        eastReach,
        cardY + 2.5
      );
    else
      setCrane(
        craneB,
        craneUp(CRANE_B_DOWN_FROM, CRANE_B_DOWN_TO),
        toPav + 0.6 * Math.sin(p * 17),
        eastReach * (0.55 + 0.25 * Math.sin(p * 11)),
        Math.min(top + pavOn * fh + 6, finalTop + 14)
      );

    // trucks roll in one after another, park, and roll out
    for (let i = 0; i < SITES.length; i++) {
      const g = truckRefs.current[i];
      if (!g) continue;
      const a0 = 0.005 + 0.022 * i;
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

    // the wordmark pops out letter by letter as the scaffold comes down past it
    const wordTopY = finalTop - c.wordTop;
    const wordAt = c.scaffold
      ? SCAFFOLD_DOWN_FROM +
        THREE.MathUtils.clamp(1 - wordTopY / (scaffold.levels * lift), 0, 1) *
          (SCAFFOLD_DOWN_TO - SCAFFOLD_DOWN_FROM)
      : SCAFFOLD_DOWN_FROM;
    const n = WORDMARK.letters.length;
    for (let i = 0; i < n; i++) {
      const k = pop(LETTERS + i, c.wordmark && p >= wordAt + 0.005 * i);
      const m = letterRefs.current[i];
      if (!m) continue;
      m.visible = k > 0.001;
      m.scale.set(
        wordScale * k,
        wordScale * k,
        c.wordDepth * Math.max(k, 0.001)
      );
    }

    // the pavilion stacks its floors; the card drops in as its roof
    if (pavRef.current) {
      pavRef.current.visible = c.pavilion && pavOn > 0;
      pavRef.current.scale.y = Math.max(pavOn / pavFloors, 0.001);
    }
    if (capRef.current) capRef.current.visible = c.pavilion && p >= PAV_FROM;
    capMat.color.set(p >= CLAD_TO ? hero.color : (building.rc ?? 0xc3cbc4));
    // the card hangs under the hook: from the crane's world position into the pavilion's frame
    if (cardRef.current && pav) {
      const g = cardRef.current;
      const s = THREE.MathUtils.smoothstep(ct, 0, 0.12);
      g.visible = ct > 0.001;
      const hx = east[0] + Math.cos(jib) * eastReach - pav.x;
      const hz = east[1] - Math.sin(jib) * eastReach - pav.z;
      const cy = Math.cos(L.yaw);
      const sy = Math.sin(L.yaw);
      g.position.set(hx * cy - hz * sy, cardY - top, hx * sy + hz * cy);
      g.rotation.y = jib - toPav;
      g.scale.setScalar(Math.max(s, 0.001));
    }

    // the terrace: the deck goes in, then the furniture, then people walk out
    const dk = pop(DECK, p >= DECK_AT);
    if (terraceRef.current) {
      terraceRef.current.visible = dk > 0.001;
      terraceRef.current.scale.set(1, Math.max(dk, 0.001), 1);
    }
    const fk = pop(FURNITURE, p >= FURNITURE_AT);
    if (furnitureRef.current) {
      furnitureRef.current.visible = fk > 0.001;
      furnitureRef.current.scale.set(1, Math.max(fk, 0.001), 1);
    }
    crowdRig.shown = frac(CROWD_FROM, CROWD_TO, p);
    partyRig.k = pop(BALLOONS, c.balloons && p >= BALLOONS_AT);

    // the rally: the ball goes end to end, bouncing once on each side
    const ball = ballRef.current;
    if (ball) {
      ball.visible = crowdRig.shown > 0.2;
      const period = 1.1;
      const u = (st.t % (2 * period)) / period;
      const dir = u < 1 ? 1 : -1;
      const f = u < 1 ? u : u - 1;
      const half = PONG_LEN / 2 + 0.6;
      const arc =
        f < 0.55
          ? Math.sin((f / 0.55) * Math.PI) * 1.1
          : Math.sin(((f - 0.55) / 0.45) * Math.PI) * 0.7;
      ball.position.set(
        dir * (-half + 2 * half * f),
        PONG_Y + 0.15 + arc,
        (f - 0.5) * 0.6 * dir
      );
    }
    for (const d of mixerRefs.current) if (d) d.rotation.x += dt * 2.5;
  });

  const vm = deck ? (deck.v0 + deck.v1) / 2 : 0;
  return (
    <group>
      {/* the wordmark along the top floors */}
      {L.facade && (
        <group ref={wordRef}>
          <group
            position={[L.facade.x, -c.wordTop - wordScale / 2, L.facade.z]}
            rotation-y={L.facade.yaw}
          >
            {WORDMARK.letters.map((l, i) => (
              <mesh
                key={i}
                ref={m => {
                  letterRefs.current[i] = m;
                }}
                geometry={l.geometry}
                position={[l.x * wordScale, l.y * wordScale, 0]}
                visible={false}
                castShadow
              >
                <meshLambertMaterial
                  ref={glowRef(c.wordColor, 0.85)}
                  color={c.wordColor}
                  emissive={c.wordColor}
                  emissiveIntensity={c.wordGlow}
                />
              </mesh>
            ))}
          </group>
        </group>
      )}

      <group ref={roofRef}>
        {/* the courtyard roofed over once the pavilion goes up */}
        <group ref={capRef} visible={false} position={[0, 0.05, 0]}>
          {holeCaps.map((g, i) => (
            <mesh key={i} geometry={g} receiveShadow>
              <primitive object={capMat} attach="material" />
            </mesh>
          ))}
        </group>

        {pav && (
          <group position={[pav.x, 0, pav.z]} rotation-y={L.yaw}>
            {/* the pavilion: light walls with bands of windows, doors onto the deck */}
            <group ref={pavRef} visible={false}>
              <mesh
                position={[0, (pavH - 0.3) / 2, 0]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[pav.w - 1.2, pavH - 0.3, pav.d - 1.2]} />
                <meshLambertMaterial color={c.pavWalls} />
              </mesh>
              {/* bands of windows round it, above the walkway */}
              {Array.from(
                {
                  length: Math.max(
                    0,
                    Math.floor((pavH - 0.6 - deckH - 0.2) / 2.6)
                  )
                },
                (_, k) => deckH + 1.3 + k * 2.6
              ).flatMap(y => [
                <mesh key={`f${y}`} position={[0, y, (pav.d - 1.2) / 2 + 0.06]}>
                  <boxGeometry args={[pav.w - 3.2, 1.6, 0.12]} />
                  <meshLambertMaterial color={c.pavGlass} />
                </mesh>,
                <mesh
                  key={`b${y}`}
                  position={[0, y, -(pav.d - 1.2) / 2 - 0.06]}
                >
                  <boxGeometry args={[pav.w - 3.2, 1.6, 0.12]} />
                  <meshLambertMaterial color={c.pavGlass} />
                </mesh>,
                <mesh key={`r${y}`} position={[(pav.w - 1.2) / 2 + 0.06, y, 0]}>
                  <boxGeometry args={[0.12, 1.6, pav.d - 3.2]} />
                  <meshLambertMaterial color={c.pavGlass} />
                </mesh>,
                <mesh
                  key={`l${y}`}
                  position={[-(pav.w - 1.2) / 2 - 0.06, y, 0]}
                >
                  <boxGeometry args={[0.12, 1.6, pav.d - 3.2]} />
                  <meshLambertMaterial color={c.pavGlass} />
                </mesh>
              ])}
              {/* its concrete roof slab, which the card lands on */}
              <mesh position={[0, pavH - 0.15, 0]} receiveShadow>
                <boxGeometry args={[pav.w - 1.4, 0.3, pav.d - 1.4]} />
                <meshLambertMaterial color="#B9BDC1" />
              </mesh>
              {L.doors.map(v => (
                <group key={v} position={[-pav.w / 2 + 0.55, deckH, v]}>
                  <mesh position={[-0.08, 1.6, 0]}>
                    <boxGeometry args={[0.1, 3.2, 3]} />
                    <meshLambertMaterial
                      color="#FFF4D6"
                      emissive="#FFE7A8"
                      emissiveIntensity={0.35}
                    />
                  </mesh>
                  {[-1.55, 0, 1.55].map(z => (
                    <mesh key={z} position={[-0.12, 1.65, z]}>
                      <boxGeometry args={[0.16, 3.3, 0.16]} />
                      <meshLambertMaterial color={c.frame} />
                    </mesh>
                  ))}
                </group>
              ))}
            </group>
            {/* the card as its roof, face up, its bottom edge toward the camera */}
            <group ref={cardRef} visible={false}>
              <group position={[0, 0, pav.d / 2]} rotation-x={-Math.PI / 2}>
                <BankCard width={pav.w} thickness={0.9} colors={cardColors} />
              </group>
            </group>

            {/* the deck along its left wall, and the mini park beyond */}
            {deck && (
              <group ref={terraceRef} visible={false}>
                {/* a walkway platform round the pavilion, just under the deck's level */}
                <mesh
                  position={[0, (deckH - 0.02) / 2, 0]}
                  receiveShadow
                  castShadow
                >
                  <boxGeometry args={[pav.w + 7, deckH - 0.02, pav.d + 7]} />
                  <meshLambertMaterial color={c.walkway} />
                </mesh>
                {terraceGeo.deck && (
                  <mesh geometry={terraceGeo.deck} castShadow receiveShadow>
                    <meshLambertMaterial color={c.deckWood} />
                  </mesh>
                )}
                {terraceGeo.paving && (
                  <mesh geometry={terraceGeo.paving} receiveShadow>
                    <meshLambertMaterial color="#D9D6CF" />
                  </mesh>
                )}
                {terraceGeo.lawn && (
                  <mesh geometry={terraceGeo.lawn} receiveShadow>
                    <meshLambertMaterial color="#6CC13A" />
                  </mesh>
                )}
                {/* a glass railing round the deck's open edges */}
                {deck.rails.map(([a, b], i) => {
                  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                  const r = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
                  return (
                    <group
                      key={i}
                      position={[(a[0] + b[0]) / 2, deckH, (a[1] + b[1]) / 2]}
                      rotation-y={r}
                    >
                      <mesh position={[0, 0.6, 0]}>
                        <boxGeometry args={[len, 1.1, 0.08]} />
                        <meshLambertMaterial
                          color="#BFE3F2"
                          transparent
                          opacity={0.45}
                        />
                      </mesh>
                      <mesh position={[0, 1.18, 0]}>
                        <boxGeometry args={[len, 0.08, 0.14]} />
                        <meshLambertMaterial color="#F2F2EF" />
                      </mesh>
                    </group>
                  );
                })}
              </group>
            )}
            {deck && (
              <group ref={furnitureRef} visible={false}>
                <group position-y={deckH - 0.2}>
                  {/* planters along the edge with the park */}
                  {deck.parkSide.flatMap(([a, b], i) => {
                    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
                    const n = Math.max(1, Math.floor(len / 4.5));
                    return Array.from({ length: n }, (_, k) => {
                      const f = (k + 0.5) / n;
                      return (
                        <group
                          key={`${i}-${k}`}
                          position={[
                            a[0] + (b[0] - a[0]) * f + 0.7,
                            0,
                            a[1] + (b[1] - a[1]) * f
                          ]}
                        >
                          <mesh position={[0, 0.55, 0]} castShadow>
                            <boxGeometry args={[0.9, 0.7, 3.4]} />
                            <meshLambertMaterial color="#2C2F34" />
                          </mesh>
                          {[-0.9, 0.9].map(z => (
                            <mesh key={z} position={[0, 1.15, z]} castShadow>
                              <icosahedronGeometry args={[0.62, 0]} />
                              <meshLambertMaterial
                                color="#4FA83A"
                                flatShading
                              />
                            </mesh>
                          ))}
                        </group>
                      );
                    });
                  })}
                  {/* the coffee bar between the doors */}
                  <group position={[deck.uL - 1.4, 0, vm]}>
                    <mesh position={[0, 0.75, 0]} castShadow>
                      <boxGeometry args={[1.2, 1.1, 6]} />
                      <meshLambertMaterial color="#1D2B3A" />
                    </mesh>
                    <mesh position={[-0.62, 0.75, 0]}>
                      <boxGeometry args={[0.04, 0.7, 5.6]} />
                      <meshLambertMaterial
                        color={HB_BLUE}
                        emissive={HB_BLUE}
                        emissiveIntensity={0.3}
                      />
                    </mesh>
                    <mesh position={[0.2, 2.9, 0]} rotation-z={0.25} castShadow>
                      <boxGeometry args={[2.4, 0.15, 6.6]} />
                      <meshLambertMaterial color="#FFFFFF" />
                    </mesh>
                  </group>
                  {/* coffee tables, some under parasols */}
                  {L.tables.map((t, i) => (
                    <group key={i} position={[t.u, 0.2, t.v]}>
                      <mesh position={[0, 0.85, 0]} castShadow>
                        <cylinderGeometry args={[0.8, 0.8, 0.1, 16]} />
                        <meshLambertMaterial color="#F4F3EF" />
                      </mesh>
                      <mesh position={[0, 0.4, 0]}>
                        <cylinderGeometry args={[0.08, 0.12, 0.8, 6]} />
                        <meshLambertMaterial color="#2B2D31" />
                      </mesh>
                      {CHAIRS.map(([x, z], j) => (
                        <group
                          key={j}
                          position={[x, 0, z]}
                          rotation-y={Math.atan2(-z, x) + Math.PI}
                        >
                          <mesh position={[0, 0.45, 0]} castShadow>
                            <boxGeometry args={[0.6, 0.12, 0.6]} />
                            <meshLambertMaterial color="#2B2D31" />
                          </mesh>
                          <mesh position={[-0.3, 0.8, 0]}>
                            <boxGeometry args={[0.08, 0.7, 0.6]} />
                            <meshLambertMaterial color="#2B2D31" />
                          </mesh>
                        </group>
                      ))}
                      {t.parasol && (
                        <React.Fragment>
                          <mesh position={[0, 1.7, 0]}>
                            <cylinderGeometry args={[0.06, 0.06, 3, 6]} />
                            <meshLambertMaterial color="#D8DBDE" />
                          </mesh>
                          <mesh position={[0, 3.3, 0]} castShadow>
                            <coneGeometry args={[2.3, 0.8, 8]} />
                            <meshLambertMaterial
                              color={i % 4 === 0 ? c.parasol : "#FFFFFF"}
                              flatShading
                            />
                          </mesh>
                        </React.Fragment>
                      )}
                    </group>
                  ))}
                  {/* the ping pong table on its court */}
                  {L.pong && c.pingpong && (
                    <group position={[L.pong[0], 0.2, L.pong[1]]}>
                      <mesh position={[0, 0.03, 0]} receiveShadow>
                        <boxGeometry args={[11, 0.06, 8]} />
                        <meshLambertMaterial color="#5B7C99" />
                      </mesh>
                      <mesh position={[0, PONG_Y, 0]} castShadow>
                        <boxGeometry args={[PONG_LEN, 0.14, PONG_W]} />
                        <meshLambertMaterial color={c.pongColor} />
                      </mesh>
                      {[
                        [0, PONG_W / 2 - 0.04, PONG_LEN, 0.07],
                        [0, -PONG_W / 2 + 0.04, PONG_LEN, 0.07],
                        [PONG_LEN / 2 - 0.04, 0, 0.07, PONG_W],
                        [-PONG_LEN / 2 + 0.04, 0, 0.07, PONG_W],
                        [0, 0, PONG_LEN, 0.04]
                      ].map(([x, z, lx, lz], j) => (
                        <mesh key={j} position={[x, PONG_Y + 0.075, z]}>
                          <boxGeometry args={[lx, 0.02, lz]} />
                          <meshBasicMaterial color="#FFFFFF" />
                        </mesh>
                      ))}
                      <mesh position={[0, PONG_Y + 0.2, 0]}>
                        <boxGeometry args={[0.05, 0.3, PONG_W + 0.3]} />
                        <meshLambertMaterial color="#F4F3EF" />
                      </mesh>
                      {[
                        [-1.7, -0.9],
                        [-1.7, 0.9],
                        [1.7, -0.9],
                        [1.7, 0.9]
                      ].map(([x, z], j) => (
                        <mesh key={j} position={[x, PONG_Y / 2, z]}>
                          <boxGeometry args={[0.12, PONG_Y, 0.12]} />
                          <meshLambertMaterial color="#2B2D31" />
                        </mesh>
                      ))}
                      <mesh ref={ballRef} visible={false}>
                        <sphereGeometry args={[0.16, 8, 6]} />
                        <meshBasicMaterial color="#FFFFFF" />
                      </mesh>
                    </group>
                  )}
                </group>
                {/* the park's trees and benches */}
                {L.park &&
                  L.park.trees.map(([u, v], i) => {
                    const sz = 0.85 + hash(i, 7) * 0.45;
                    return (
                      <group key={`t${i}`} position={[u, 0.5, v]} scale={sz}>
                        <mesh position={[0, 1.2, 0]}>
                          <cylinderGeometry args={[0.22, 0.3, 2.4, 6]} />
                          <meshLambertMaterial color="#6B4A2F" />
                        </mesh>
                        <mesh position={[0, 3.4, 0]} castShadow>
                          <icosahedronGeometry args={[2.1, 0]} />
                          <meshLambertMaterial
                            color={i % 3 === 0 ? "#3E9A36" : "#4FA83A"}
                            flatShading
                          />
                        </mesh>
                      </group>
                    );
                  })}
                {L.park &&
                  L.park.benches.map((b, i) => (
                    <group
                      key={`b${i}`}
                      position={[b.at[0], 0.5, b.at[1]]}
                      rotation-y={b.yaw}
                    >
                      <mesh position={[0, 0.55, 0]} castShadow>
                        <boxGeometry args={[0.8, 0.15, 2.8]} />
                        <meshLambertMaterial color="#B98A5E" />
                      </mesh>
                      <mesh position={[-0.38, 0.95, 0]}>
                        <boxGeometry args={[0.12, 0.7, 2.8]} />
                        <meshLambertMaterial color="#B98A5E" />
                      </mesh>
                      {[-1.1, 1.1].map(z => (
                        <mesh key={z} position={[0, 0.25, z]}>
                          <boxGeometry args={[0.7, 0.5, 0.15]} />
                          <meshLambertMaterial color="#2B2D31" />
                        </mesh>
                      ))}
                    </group>
                  ))}
              </group>
            )}
          </group>
        )}

        <Crowd
          people={parkPeople}
          colors={{
            shirts: [
              "#FFFFFF",
              "#BFD7EA",
              "#1D3557",
              HB_BLUE,
              "#E9C46A",
              "#E76F51"
            ],
            skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
            pants: "#2F3540"
          }}
          bpm={100}
          rig={crowdRig}
          y={0.5}
        />
        <Crowd
          people={people}
          colors={{
            shirts: [
              "#FFFFFF",
              "#BFD7EA",
              "#1D3557",
              HB_BLUE,
              "#9AA3AD",
              "#E9C46A",
              "#E76F51",
              "#2A9D8F"
            ],
            skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
            pants: "#2F3540"
          }}
          bpm={100}
          rig={crowdRig}
          y={deckH}
        />
        {balloons.length > 0 && (
          <Party
            anchors={balloons}
            release={balloons}
            area={{ x: 0, z: 0, r: 1, top: 1, bottom: 0 }}
            colors={[HB_BLUE, "#FFFFFF", "#26BBEC", "#00305C", "#FFFFFF"]}
            confetti={false}
            floaters={8}
            rig={partyRig}
          />
        )}
      </group>

      {/* construction */}
      <instancedMesh
        key={`s${scaffold.colors.length}`}
        ref={scafRef}
        args={[unitBox, undefined, Math.max(scaffold.colors.length, 1)]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial />
      </instancedMesh>
      {L.courtyard && (
        <Crane
          position={[L.courtyard[0], 0, L.courtyard[1]]}
          height={finalTop + 14}
          jib={30}
          color={c.craneColor}
          rig={craneA}
          unitBox={unitBox}
        />
      )}
      <Crane
        position={[east[0], 0, east[1]]}
        height={finalTop + pavH + 22}
        jib={Math.ceil(eastReach + 6)}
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
