import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import wordmarkSvg from "./assets/handelsbanken-wordmark.svg?raw";
import { CityBuilding, Hero, normalizePolygon, PARAPET } from "./cityGeometry";
import { Look } from "./CameraRig";
import { anims, spring } from "./heroShared";
import {
  along,
  Crane,
  craneRig,
  fillInstances,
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
const CARD_AT = 0.43; // the card drops into the pavilion as its roof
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
const ROOF = 0;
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
          value: 8,
          min: 3,
          max: 20,
          step: 0.5,
          label: "height (m)"
        },
        glass: { value: "#86BFE3", label: "glass" },
        frame: { value: "#F2F2EF", label: "frames" },
        cardFace: { value: "#26BBEC", label: "card" },
        cardEdge: { value: "#0B6FB4", label: "card edge" }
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
  deck: { u0: number; u1: number; v0: number; v1: number } | null;
  doors: number[];
  pong: [number, number] | null;
  tables: { u: number; v: number; parasol: boolean }[];
  groups: [number, number][];
  courtyard: XZ | null;
}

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
        if (!fits(x, z, -w / 2 - 1.5, w / 2 + 1.5, -d / 2 - 1.5, d / 2 + 1.5))
          continue;
        const s = dot(rel([x, z]), uAxis) + 0.5 * dot(rel([x, z]), vAxis);
        if (s > score) {
          score = s;
          pav = { x, z, w, d };
        }
      }
    if (pav) break;
  }

  // the terrace: the biggest stretch beside the pavilion's left wall that fits on the roof,
  // sliding along the wall (the roof's left face angles away, so the front may not fit)
  let deck = null as Layout["deck"];
  if (pav) {
    const u1 = -pav.w / 2;
    let most = 0;
    for (const share of [1, 0.85, 0.7, 0.55, 0.4]) {
      const len = pav.d * share;
      if (len < 12) continue;
      for (let v0 = -pav.d / 2; v0 + len <= pav.d / 2 + 1e-6; v0 += 2) {
        const v1 = v0 + len;
        for (let t = terraceW; t >= 10; t -= 2) {
          if (t * len <= most) break;
          if (fits(pav.x, pav.z, u1 - t - 1, u1, v0, v1)) {
            most = t * len;
            deck = { u0: u1 - t, u1, v0, v1 };
            break;
          }
        }
      }
    }
  }

  const doors: number[] = [];
  let pong: Layout["pong"] = null;
  const out: Layout["tables"] = [];
  const groups: Layout["groups"] = [];
  if (pav && deck) {
    const dv = deck.v1 - deck.v0;
    doors.push(deck.v0 + dv * 0.3, deck.v0 + dv * 0.7);
    const du = deck.u1 - deck.u0;
    const pu = deck.u0 + du * 0.42;
    const pv = (deck.v0 + deck.v1) / 2;
    if (du >= 13) pong = [pu, pv];
    const busy = (u: number, v: number) =>
      (pong && Math.abs(u - pong[0]) < 7.5 && Math.abs(v - pong[1]) < 6) ||
      // the coffee bar between the doors
      (u > deck.u1 - 6 && Math.abs(v - pv) < 6);
    const cols = [deck.u0 + 4, deck.u0 + du / 2, deck.u1 - 5.5];
    for (let v = deck.v0 + 4; v <= deck.v1 - 4 && out.length < tables; v += 7.5)
      for (const u of cols) {
        if (out.length >= tables) break;
        if (busy(u, v)) continue;
        if (out.some(t => Math.hypot(t.u - u, t.v - v) < 6.5)) continue;
        out.push({ u, v, parasol: out.length % 2 === 0 });
      }
    for (const [u, v] of [
      [deck.u1 - 3.5, doors[0] - 3],
      [deck.u1 - 3.5, doors[1] + 3],
      [deck.u0 + du * 0.25, deck.v1 - 3.5],
      [deck.u0 + du * 0.7, deck.v0 + 3.5]
    ] as [number, number][])
      if (!out.some(t => Math.hypot(t.u - u, t.v - v) < 4.5))
        groups.push([u, v]);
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
    doors,
    pong,
    tables: out,
    groups,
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

  // the crowd: out of the doors to the coffee bar and the groups first, then the game and the
  // tables, then the ones watching
  const people = React.useMemo(() => {
    const out: Person[] = [];
    if (!pav || !deck) return out;
    let k = 0;
    const door = (v: number): [number, number] => {
      const d = L.doors.reduce((a, b) =>
        Math.abs(b - v) < Math.abs(a - v) ? b : a
      );
      return at(deck.u1 - 1.2, d);
    };
    const add = (
      u: number,
      v: number,
      lu: number,
      lv: number,
      pose: Person["pose"],
      reach?: number
    ) => {
      const [x, z] = at(u, v);
      const [tx, tz] = at(lu, lv);
      out.push({
        x,
        z,
        yaw: Math.atan2(-(tz - z), tx - x),
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2),
        reach,
        from: door(v)
      });
    };
    const pv = (deck.v0 + deck.v1) / 2;
    // queueing at the coffee bar
    for (let i = 0; i < 3; i++)
      add(deck.u1 - 3.4 - i * 0.9, pv + (i - 1) * 1.2, deck.u1, pv, "stand");
    L.groups.forEach(([u, v], i) => {
      const n = 3 + (i % 2);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 + i;
        add(u + Math.cos(a) * 1.1, v + Math.sin(a) * 1.1, u, v, "stand");
      }
    });
    if (L.pong && c.pingpong) {
      const [u, v] = L.pong;
      add(u - PONG_LEN / 2 - 1.1, v, u, v, "play", 0.8);
      add(u + PONG_LEN / 2 + 1.1, v, u, v, "play", 0.8);
    }
    L.tables.forEach((t, i) => {
      const seats = 2 + (i % 3);
      for (let s = 0; s < seats && s < CHAIRS.length; s++)
        add(t.u + CHAIRS[s][0], t.v + CHAIRS[s][1], t.u, t.v, "sit");
    });
    if (L.pong && c.pingpong) {
      const [u, v] = L.pong;
      for (const [du, dv] of [
        [-1.2, 3.6],
        [1.4, 3.8],
        [0.2, -3.7],
        [-2.6, -3.4]
      ])
        add(u + du, v + dv, u, v, "stand");
    }
    return out.slice(0, c.people);
  }, [pav, deck, L, at, c.pingpong, c.people]);

  const crowdRig = React.useMemo<CrowdRig>(() => ({ shown: 0 }), []);
  const partyRig = React.useMemo<PartyRig>(() => ({ k: 0 }), []);
  const balloons = React.useMemo(() => {
    const anchors: XYZ[] = [];
    if (!deck) return anchors;
    for (const [u, v] of [
      [deck.u0 + 1, deck.v0 + 1],
      [deck.u0 + 1, deck.v1 - 1],
      [deck.u1 - 1.5, L.doors[0] ?? 0],
      [deck.u1 - 1.5, L.doors[1] ?? 0]
    ]) {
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
  // the pavilion's glass wall posts, every 3 m round it
  const posts = React.useMemo(() => {
    if (!pav) return [] as [number, number][];
    const out: [number, number][] = [];
    const hw = pav.w / 2 - 0.6;
    const hd = pav.d / 2 - 0.6;
    const nu = Math.max(1, Math.round((2 * hw) / 3));
    const nv = Math.max(1, Math.round((2 * hd) / 3));
    for (let i = 0; i <= nu; i++) {
      const u = -hw + (2 * hw * i) / nu;
      out.push([u, -hd], [u, hd]);
    }
    for (let i = 1; i < nv; i++) {
      const v = -hd + (2 * hd * i) / nv;
      out.push([-hw, v], [hw, v]);
    }
    return out;
  }, [pav]);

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
    st.t += dt;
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
    const rk = pop(ROOF, c.pavilion && p >= CARD_AT);
    const cardY = finalTop + pavH + (1 - Math.min(rk, 1)) * 18;
    const toPav = pav
      ? Math.atan2(-(pav.z - east[1]), pav.x - east[0])
      : -Math.PI / 2;
    const placing = p >= CARD_AT - 0.05 && p < CARD_AT + 0.03;
    setCrane(
      craneB,
      craneUp(CRANE_B_DOWN_FROM, CRANE_B_DOWN_TO),
      placing ? toPav : toPav + 0.6 * Math.sin(p * 17),
      placing ? eastReach : eastReach * (0.55 + 0.25 * Math.sin(p * 11)),
      placing ? cardY + 2 : Math.min(top + pavOn * fh + 6, finalTop + 14)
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
    if (cardRef.current) {
      cardRef.current.visible = rk > 0.001;
      cardRef.current.position.y = cardY - top;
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
      furnitureRef.current.scale.setScalar(Math.max(fk, 0.001));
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

  const pv = deck ? (deck.v0 + deck.v1) / 2 : 0;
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
            {/* the glass pavilion: walls, posts, a white fascia, doors onto the terrace */}
            <group ref={pavRef} visible={false}>
              <mesh
                position={[0, (pavH - 0.3) / 2, 0]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[pav.w - 1.2, pavH - 0.3, pav.d - 1.2]} />
                <meshLambertMaterial color={c.glass} />
              </mesh>
              {/* its concrete roof slab, which the card lands on */}
              <mesh position={[0, pavH - 0.15, 0]} receiveShadow>
                <boxGeometry args={[pav.w - 1.4, 0.3, pav.d - 1.4]} />
                <meshLambertMaterial color="#B9BDC1" />
              </mesh>
              {posts.map(([u, v], i) => (
                <mesh
                  key={i}
                  position={[u, pavH / 2, v]}
                  scale={[0.3, pavH, 0.3]}
                  geometry={unitBox}
                >
                  <meshLambertMaterial color={c.frame} />
                </mesh>
              ))}
              {/* a white band round the top */}
              {[
                [0, (pav.d - 1) / 2, pav.w - 1, 0.2],
                [0, -(pav.d - 1) / 2, pav.w - 1, 0.2],
                [(pav.w - 1) / 2, 0, 0.2, pav.d - 1],
                [-(pav.w - 1) / 2, 0, 0.2, pav.d - 1]
              ].map(([u, v, lu, lv], i) => (
                <mesh key={i} position={[u, pavH - 0.4, v]}>
                  <boxGeometry args={[lu, 0.7, lv]} />
                  <meshLambertMaterial color={c.frame} />
                </mesh>
              ))}
              {L.doors.map(v => (
                <group key={v} position={[-pav.w / 2 + 0.55, 0, v]}>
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

            {/* the terrace beside it */}
            {deck && (
              <group ref={terraceRef} visible={false}>
                <mesh
                  position={[(deck.u0 + deck.u1) / 2, deckH / 2, pv]}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry
                    args={[deck.u1 - deck.u0, deckH, deck.v1 - deck.v0]}
                  />
                  <meshLambertMaterial color={c.deckWood} />
                </mesh>
                <group ref={furnitureRef} position-y={deckH - 0.2}>
                  {/* planters with bushes round the outer edges */}
                  {Array.from(
                    { length: Math.floor((deck.v1 - deck.v0 - 2) / 4) },
                    (_, i) => deck.v0 + 2 + i * 4
                  ).map(v => (
                    <group key={`l${v}`} position={[deck.u0 + 0.6, 0, v + 1.5]}>
                      <mesh position={[0, 0.55, 0]} castShadow>
                        <boxGeometry args={[0.9, 0.7, 3]} />
                        <meshLambertMaterial color="#2C2F34" />
                      </mesh>
                      {[-0.9, 0.9].map(z => (
                        <mesh key={z} position={[0, 1.15, z]} castShadow>
                          <icosahedronGeometry args={[0.62, 0]} />
                          <meshLambertMaterial color="#4FA83A" flatShading />
                        </mesh>
                      ))}
                    </group>
                  ))}
                  {[deck.v0 + 0.6, deck.v1 - 0.6].map(v =>
                    Array.from(
                      { length: Math.floor((deck.u1 - deck.u0 - 4) / 4) },
                      (_, i) => deck.u0 + 2.5 + i * 4
                    ).map(u => (
                      <group key={`${v}${u}`} position={[u + 1.5, 0, v]}>
                        <mesh position={[0, 0.55, 0]} castShadow>
                          <boxGeometry args={[3, 0.7, 0.9]} />
                          <meshLambertMaterial color="#2C2F34" />
                        </mesh>
                        {[-0.9, 0.9].map(x => (
                          <mesh key={x} position={[x, 1.15, 0]} castShadow>
                            <icosahedronGeometry args={[0.62, 0]} />
                            <meshLambertMaterial color="#4FA83A" flatShading />
                          </mesh>
                        ))}
                      </group>
                    ))
                  )}
                  {/* the coffee bar between the doors */}
                  <group position={[deck.u1 - 1.4, 0, pv]}>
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
              </group>
            )}
          </group>
        )}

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
