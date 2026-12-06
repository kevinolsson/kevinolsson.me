import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import logoSvg from "./assets/ubiquiti-logomark.svg?raw";
import { CityBuilding, Hero, hash, normalizePolygon } from "./cityGeometry";
import { useBuildingMaterial } from "./buildingMaterial";
import { Look } from "./CameraRig";
import { Nav } from "./nav";
import { useLifeClock } from "./lifeClock";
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

/*
 * Ubiquiti, exaggerated (from Kevin's sketch and his home mini rack): the Epicenter block 30%
 * taller, in white, with a niche at its front-right corner holding a giant mini rack (black steel
 * posts, rails with bolt holes, beams, and the rack's two handles up on the roof) full of white
 * gear: the gateway, the switch with blinking ports and white patch cables, a shelf of small boxes
 * with a Pi board, and the NAS with its blue display. A band of top floors spans the whole front over
 * it. On the roof, a round pavilion: a glass drum under a giant UniFi access point turned dome up,
 * its blue light ring round the top and the U logomark big in the middle.
 *
 * Arriving plays the construction: trucks roll in and two cranes go up, the old block comes down
 * floor by floor, the building rises on one floor clock inside one scaffold while the rack's frame
 * rises beside it (the rack is its own frame, its opening stays clear), the gear slides into the
 * rack from the front, bottom unit first, the pavilion's drum rises on the roof and the access point
 * drops on as its roof, the cables grow in, the lights come on (the ring too), the scaffold comes
 * off and the logo pops. Leaving plays it backwards. Owns the "Ubiquiti" Tweak folder.
 */

const UI_BLUE = "#006FFF";

// Steps along the build progress p.
const CRANE_UP = 0.05;
const DEMO_FROM = 0.02;
const DEMO_TO = 0.1;
const GROW_FROM = 0.1;
const GROW_TO = 0.42;
const DRUM_FROM = 0.42; // the pavilion's drum stacks its floors on the roof
const DRUM_TO = 0.5;
const DOME_AT = 0.51; // the access point drops on as its roof
const GEAR_FROM = 0.4; // the units slide in one after another...
const GEAR_STEP = 0.05; // ...this far apart, each taking this long
const CABLES_FROM = 0.6;
const CABLES_TO = 0.68;
const LIGHTS_AT = 0.66;
const SCAFFOLD_DOWN_FROM = 0.64;
const SCAFFOLD_DOWN_TO = 0.76;
const LOGO_FROM = 0.76;
const LOGO_TO = 0.84;
const CRANE_DOWN_FROM = 0.78;
const CRANE_DOWN_TO = 0.86;
const TRUCKS_OUT = 0.8;
const ROAD_Y = 1.0;
// spring slots
const PIN = 0;
const DOME = 1;
const LOGO = 2;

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

const LOGO_SHAPES = svgLetters(logoSvg);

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
        bandFloors: {
          value: 2,
          min: 1,
          max: 10,
          step: 1,
          label: "top band (floors)"
        },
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
    Rack: folder(
      {
        podiumFloors: {
          value: 3,
          min: 0,
          max: 10,
          step: 1,
          label: "stands on floor"
        },
        rackWidth: {
          value: 26,
          min: 12,
          max: 60,
          step: 0.5,
          label: "width (m)"
        },
        rackDepth: {
          value: 20,
          min: 8,
          max: 60,
          step: 0.5,
          label: "depth (m)"
        },
        sideWall: {
          value: 3,
          min: 0,
          max: 15,
          step: 0.5,
          label: "wall right of it (m)"
        },
        steel: { value: "#1B1C1F", label: "steel" },
        gear: { value: "#F4F4F2", label: "gear" },
        display: { value: "#2E6BFF", label: "NAS display" }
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
        apGlass: { value: "#9CC7E6", label: "glass" },
        mark: { value: UI_BLUE, label: "U" },
        logoSize: {
          value: 0.8,
          min: 0.2,
          max: 1,
          step: 0.01,
          label: "U size (of the dome)"
        }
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

/*
 * The plan, in a frame turned like the front (the longest wall facing the camera): u along it to
 * the right, v out of it toward the camera. The rack sits in a niche at the front-right corner;
 * the rest of the footprint is building: left of the niche, right of it (a thin wall) and behind.
 */
interface Plan {
  ox: number;
  oz: number;
  yaw: number;
  // the niche (frame coordinates)
  uS: number;
  uR: number;
  vB: number;
  vF: number;
  // the front wall's ends along u
  fu0: number;
  fu1: number;
  parts: XZ[][];
}
const planOf = (
  b: CityBuilding,
  az: number,
  rackW: number,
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
  // the footprint's right edge at a given v
  const uMaxAt = (v: number) => {
    let m = -Infinity;
    for (let i = 0; i < uv.length; i++) {
      const a = uv[i];
      const c = uv[(i + 1) % uv.length];
      if ((a[1] - v) * (c[1] - v) > 0 || a[1] === c[1]) continue;
      const t = (v - a[1]) / (c[1] - a[1]);
      m = Math.max(m, a[0] + (c[0] - a[0]) * t);
    }
    return m;
  };
  let uR = Infinity;
  for (let v = vB; v <= vF - 0.01; v += 1) uR = Math.min(uR, uMaxAt(v));
  uR = Math.min(uR, uMaxAt(vF - 0.01)) - sideWall;
  const uS = Math.max(fu0 + 12, uR - rackW);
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
  return { ox, oz, yaw, uS, uR, vB, vF, fu0, fu1, parts };
};
const placeUV = (pl: Plan, u: number, v: number): XZ => [
  pl.ox + u * Math.cos(pl.yaw) + v * Math.sin(pl.yaw),
  pl.oz - u * Math.sin(pl.yaw) + v * Math.cos(pl.yaw)
];

// Windows on every wall of the building parts, floor by floor (one floor clock shows them),
// leaving out the walls inside the niche and the top band's front. Color 0 glass, 1 lit.
const buildingWindows = (
  pl: Plan,
  floors: number,
  band: number,
  fh: number,
  bay: number,
  litShare: number,
  // the plain floors under the rack: the niche's footprint, this many floors
  podium: { ring: XZ[]; floors: number }
) => {
  const parts = [...pl.parts.map(ring => ({ ring, floors })), podium];
  const open0 = podium.floors * fh;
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
    parts.forEach(({ ring, floors: top }, pi) => {
      if (k >= top) return;
      const sign = Math.sign(ringArea(ring)) || 1;
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i];
        const [bx, bz] = ring[(i + 1) % ring.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 2) continue;
        const nx = (sign * (bz - az)) / len;
        const nz = (-sign * (bx - ax)) / len;
        // the band's front stays clean for the logo
        const facesFront = nx * sn + nz * cs > 0.9;
        if (facesFront && k >= floors - band) continue;
        const cols = Math.max(1, Math.round(len / bay));
        const yaw = Math.atan2(-(bz - az), bx - ax);
        for (let j = 0; j < cols; j++) {
          const t = (j + 0.5) / cols;
          const x = ax + (bx - ax) * t + nx * 0.05;
          const z = az + (bz - az) * t + nz * 0.05;
          const [u, v] = toUV(x, z);
          // inside the niche above its base (the rack's in there, the band over it)
          if (
            y > open0 &&
            u > pl.uS - 0.3 &&
            u < pl.uR + 0.3 &&
            v > pl.vB - 0.3 &&
            v < pl.vF + 0.3
          )
            continue;
          // against another part
          if (
            parts.some(
              ({ ring: r, floors: f }, oi) =>
                oi !== pi && k < f && inRing(x + nx * 0.4, z + nz * 0.4, r)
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
const cable = (pts: number[][], radius: number) => {
  const curve = new THREE.CatmullRomCurve3(
    pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  );
  return new THREE.TubeGeometry(curve, 40, radius, 6, false);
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
      port: new THREE.MeshLambertMaterial({ color: "#2B2D31" }),
      bolt: new THREE.MeshLambertMaterial({ color: "#4A4D52" }),
      whiteCable: new THREE.MeshLambertMaterial({ color: "#F7F7F5" }),
      blackCable: new THREE.MeshLambertMaterial({ color: "#141517" }),
      windows: new THREE.MeshLambertMaterial(),
      leds: new THREE.MeshBasicMaterial({ toneMapped: false }),
      display: new THREE.MeshLambertMaterial(),
      bars: new THREE.MeshBasicMaterial({ toneMapped: false })
    }),
    []
  );
  React.useEffect(() => {
    mats.walls.color.set(c.walls);
    mats.trim.color.set(c.trim);
    mats.steel.color.set(c.steel);
    mats.gear.color.set(c.gear);
    mats.display.color.set(c.display);
    mats.display.emissive.set(c.display);
    mats.display.emissiveIntensity = 0.6;
    mats.bars.color.set("#CFE0FF");
  }, [mats, c.walls, c.trim, c.steel, c.gear, c.display]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  const az = THREE.MathUtils.degToRad(look.azimuth);
  const fh = look.floorHeight;
  const floors = Math.max(3, Math.round(c.height / fh));
  const band = Math.min(c.bandFloors, floors - 2);
  const H = floors * fh;
  const Hr = (floors - band) * fh;
  // the rack stands on a base of plain floors (hidden behind the block in front anyway)
  const podium = Math.max(0, Math.min(c.podiumFloors, floors - band - 3)) * fh;
  const rackH = Hr - podium;
  const drumH = c.drumFloors * fh;
  const oldTop = Math.max(building.h, 3);

  const pl = React.useMemo(
    () => planOf(building, az, c.rackWidth, c.rackDepth, c.sideWall),
    [building, az, c.rackWidth, c.rackDepth, c.sideWall]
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

  // the pavilion: on the roof over the building left of the niche, as big as fits
  const ap = React.useMemo(() => {
    const left = pl.parts[0];
    if (!left) return null;
    const cx = left.reduce((s2, q) => s2 + q[0], 0) / left.length;
    const cz = left.reduce((s2, q) => s2 + q[1], 0) / left.length;
    const ring = normalizePolygon(building.r).outer.map(q => [q.x, -q.y] as XZ);
    let room = Infinity;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az0] = ring[i];
      const [bx, bz] = ring[(i + 1) % ring.length];
      const dx = bx - ax;
      const dz = bz - az0;
      const t = THREE.MathUtils.clamp(
        ((cx - ax) * dx + (cz - az0) * dz) / (dx * dx + dz * dz || 1),
        0,
        1
      );
      room = Math.min(room, Math.hypot(ax + dx * t - cx, az0 + dz * t - cz));
    }
    const R = Math.min(c.apRadius, room - 1);
    return R > 4 ? { x: cx, z: cz, R } : null;
  }, [pl, building, c.apRadius]);
  const drumR = ap ? ap.R * 0.82 : 0;

  const windows = React.useMemo(
    () =>
      buildingWindows(pl, floors, band, fh, c.bay, c.litShare, {
        ring: nicheRing,
        floors: Math.round(podium / fh)
      }),
    [pl, floors, band, fh, c.bay, c.litShare, nicheRing, podium]
  );
  const lift = fh / 2;
  const scaffold = React.useMemo(
    () =>
      scaffoldAround(
        [
          ...pl.parts.map(ring => ({ ring, top: H })),
          ...(podium > 0 ? [{ ring: nicheRing, top: podium }] : []),
          { ring: nicheRing, top: H, base: Hr },
          { ring: nicheRing, top: Hr, base: podium, bare: true },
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
    [pl, nicheRing, H, Hr, podium, lift, ap, c.pavilion, drumR, drumH]
  );
  const geo = React.useMemo(
    () => ({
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
      )
    }),
    [pl]
  );
  React.useEffect(
    () => () => {
      geo.parts.forEach(g => g.dispose());
      geo.unit.dispose();
      geo.dome.dispose();
    },
    [geo]
  );

  // the rack's inside: units stacked from the top down (rack-local: x across, z out the front)
  const P = 1.2; // post size
  const rail = 1.1;
  const Wi = Wr - 2 * P - 2 * rail - 0.4;
  const Dd = Dr * 0.78;
  const zf = Dr / 2 - 0.8; // the units' fronts
  const zc = zf - Dd / 2;
  const gH = rackH * 0.095;
  const sH = rackH * 0.11;
  const gY = rackH - P - 0.6 - gH;
  const sY = gY - 0.7 - sH;
  const shelfY = rackH * 0.45;
  const boxA = { w: Wi * 0.34, h: rackH * 0.12, x: -Wi * 0.24 };
  const boxB = { w: Wi * 0.3, h: rackH * 0.09, x: Wi * 0.2 };
  const nasY = P + 0.4;
  const nasH = shelfY - 0.8 - nasY;
  const ports = 8;
  const portX = (i: number) => -Wi / 2 + Wi * 0.08 + i * ((Wi * 0.62) / ports);
  const gPortX = (i: number) => -Wi / 2 + Wi * 0.08 + i * (Wi * 0.075);

  const cables = React.useMemo(() => {
    const white = Array.from({ length: ports }, (_, i) => {
      const x = portX(i);
      const toA = i < 4;
      const tx = toA ? boxA.x + (i - 1.5) * 1.1 : boxB.x + (i - 5.5) * 1.1;
      const ty = shelfY + 0.4 + (toA ? boxA.h : boxB.h);
      return cable(
        [
          [x, sY + sH * 0.45, zf + 0.75],
          [x + (tx - x) * 0.2, sY - 1.6, zf + 1.7],
          [tx, ty + 2, zf + 1.4],
          [tx, ty + 0.3, zf - 1.2]
        ],
        0.17
      );
    });
    const gx = gPortX(5);
    const black = cable(
      [
        [gx, gY + gH * 0.45, zf + 0.75],
        [gx - 1.5, gY - 5, zf + 2.4],
        [-Wi * 0.18, nasY + 2.2, zf + 2.8],
        [Wi * 0.22, nasY + 1.6, zf + 2.2],
        [Wi / 2 - 1.6, nasY + nasH * 0.55, zf + 0.6]
      ],
      0.2
    );
    return { white, black };
    // the positions follow from these sizes
  }, [Wi, rackH, Dr, zf, gY, gH, sY, sH, shelfY, nasY, nasH]);
  React.useEffect(
    () => () => {
      cables.white.forEach(g => g.dispose());
      cables.black.dispose();
    },
    [cables]
  );

  // LEDs: two per switch port, one on the gateway
  const leds = React.useMemo(() => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < ports; i++)
      for (const s of [-0.3, 0.3])
        out.push([portX(i) + s, sY + sH * 0.78, zf + 0.05]);
    out.push([Wi / 2 - 2.2, gY + gH * 0.7, zf + 0.05]);
    return out;
  }, [Wi, sY, sH, gY, gH, zf]);
  const ledRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = ledRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    leds.forEach(([x, y, z], i) => {
      o.position.set(x, y, z);
      o.scale.set(0.35, 0.22, 0.1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, new THREE.Color("#333"));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [leds]);
  const BARS = 9;
  const barsRef = React.useRef<THREE.InstancedMesh>(null);
  const bolts = React.useMemo(() => {
    const out: [number, number][] = [];
    for (const s of [-1, 1])
      for (let y = P + 0.8; y < rackH - P; y += 1.15)
        out.push([s * (Wr / 2 - P - rail / 2), y]);
    return out;
  }, [Wr, rackH]);
  const boltRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = boltRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    bolts.forEach(([x, y], i) => {
      o.position.set(x, y, Dr / 2 - 0.25);
      o.scale.set(0.38, 0.38, 0.12);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [bolts, Dr]);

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

  // the U lies on the dome's top, inside the light ring, reading toward the camera
  const logoScale = ap
    ? (ap.R * c.logoSize) / Math.max(LOGO_SHAPES.width, LOGO_SHAPES.height, 1)
    : 1;
  React.useEffect(
    () => () => LOGO_SHAPES.letters.forEach(l => l.geometry.dispose()),
    []
  );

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
  const bandRef = React.useRef<THREE.Mesh>(null);
  const handlesRef = React.useRef<THREE.Group>(null);
  const frameRef = React.useRef<THREE.Group>(null);
  const podiumRef = React.useRef<THREE.Mesh>(null);
  const topBeamRef = React.useRef<THREE.Group>(null);
  const unitRefs = React.useRef<(THREE.Group | null)[]>([]);
  const cableRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const drumRef = React.useRef<THREE.Group>(null);
  const domeRef = React.useRef<THREE.Group>(null);
  const ringMat = React.useMemo(
    () => new THREE.MeshLambertMaterial({ emissiveIntensity: 0 }),
    []
  );
  React.useEffect(() => () => ringMat.dispose(), [ringMat]);
  React.useEffect(() => {
    ringMat.color.set(c.ring);
    ringMat.emissive.set(c.ring);
  }, [ringMat, c.ring]);
  const pieceRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const pinRef = React.useRef<THREE.Group>(null);
  const truckRefs = React.useRef<(THREE.Group | null)[]>([]);
  const mixerRefs = React.useRef<(THREE.Group | null)[]>([]);

  const anim = React.useMemo<HeroAnim>(() => {
    const x = new Float32Array(LOGO + 40);
    x[PIN] = 1;
    return { p: 0, x, v: new Float32Array(LOGO + 40), top: oldTop, pin: 1 };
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

    // one floor clock: the building, the rack's frame beside it, the band on top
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
    const rackNow = THREE.MathUtils.clamp(top - podium, 0, rackH);
    const baseNow = Math.min(top, podium);
    if (podiumRef.current) {
      podiumRef.current.visible = baseNow > 0;
      podiumRef.current.scale.set(Wr, Math.max(baseNow, 0.001), Dr);
      podiumRef.current.position.y = baseNow / 2;
    }
    if (frameRef.current) {
      frameRef.current.visible = rackNow > 0;
      frameRef.current.scale.y = Math.max(rackNow / rackH, 0.001);
    }
    if (topBeamRef.current) topBeamRef.current.visible = top >= Hr;
    const bandNow = Math.max(0, top - Hr);
    if (bandRef.current) {
      bandRef.current.visible = bandNow > 0;
      bandRef.current.scale.set(Wr, Math.max(bandNow, 0.001), Dr);
      bandRef.current.position.y = Hr + bandNow / 2;
    }
    if (handlesRef.current) handlesRef.current.visible = F >= floors;

    // one scaffold round the building and the band; the rack's opening stays clear
    let levels = 0;
    const drumOn =
      ap && c.pavilion
        ? Math.min(
            c.drumFloors,
            Math.ceil(frac(DRUM_FROM, DRUM_TO, p) * c.drumFloors)
          )
        : 0;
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

    // the gear slides into the rack from the front, bottom unit first
    unitRefs.current.forEach((g, i) => {
      if (!g) return;
      const t0 = GEAR_FROM + GEAR_STEP * i;
      const s = THREE.MathUtils.smoothstep(p, t0, t0 + GEAR_STEP);
      g.visible = p > t0;
      g.position.z = (1 - s) * (Dr + 16);
    });
    // the cables grow out of the ports
    const grow = frac(CABLES_FROM, CABLES_TO, p);
    cableRefs.current.forEach((m, i) => {
      if (!m) return;
      const g = m.geometry as THREE.BufferGeometry;
      const total = g.index ? g.index.count : 0;
      const k = THREE.MathUtils.clamp(grow * 1.3 - i * 0.03, 0, 1);
      m.visible = k > 0;
      g.setDrawRange(0, Math.floor((total * k) / 6) * 6);
    });
    st.lights = p >= LIGHTS_AT;

    // cranes up first, swinging over the floors, down at the end
    let up = 0;
    if (c.cranes && p > 0)
      up =
        p < CRANE_DOWN_FROM
          ? frac(0, CRANE_UP, p)
          : 1 - frac(CRANE_DOWN_FROM, CRANE_DOWN_TO, p);
    CRANES.forEach(([mx, my], i) => {
      const toB = Math.atan2(-(pl.oz - -my), pl.ox - mx);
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

    // the pavilion: its drum stacks its floors, the access point drops on, its U pops out
    if (drumRef.current) {
      drumRef.current.visible = drumOn > 0;
      drumRef.current.scale.y = Math.max(drumOn / c.drumFloors, 0.001);
    }
    const dk = pop(DOME, !!ap && c.pavilion && p >= DOME_AT);
    if (domeRef.current) {
      domeRef.current.visible = dk > 0.001;
      domeRef.current.position.y = H + drumH + (1 - Math.min(dk, 1)) * 20;
    }
    ringMat.emissiveIntensity = st.lights ? 0.9 : 0;
    const n = LOGO_SHAPES.letters.length;
    for (let i = 0; i < n; i++) {
      const at = LOGO_FROM + ((LOGO_TO - LOGO_FROM) * i) / Math.max(n - 1, 1);
      const k = pop(LOGO + i, c.pavilion && p >= at);
      const m = pieceRefs.current[i];
      if (!m) continue;
      m.visible = k > 0.001;
      m.scale.set(logoScale * k, logoScale * k, 0.5 * Math.max(k, 0.001));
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

  // the switch ports blink, the NAS display's bars bounce
  const live = (dt: number) => {
    st.life += dt;
    const m = ledRef.current;
    if (m) {
      const tick = Math.floor(st.life * 6);
      leds.forEach((_, i) => {
        const on = st.lights && hash(i * 7 + tick, 13) > 0.25;
        const amber = i % 2 === 1 && i < ports * 2;
        st.col.set(
          !st.lights
            ? "#333333"
            : i === leds.length - 1
              ? "#4AA3FF"
              : on
                ? amber
                  ? "#FFC23A"
                  : "#53E36B"
                : "#2E3A2E"
        );
        m.setColorAt(i, st.col);
      });
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    const b = barsRef.current;
    if (b) {
      const o = st.o;
      for (let i = 0; i < BARS; i++) {
        const h = st.lights
          ? 0.25 + 0.75 * Math.abs(Math.sin(st.life * (2.1 + i * 0.37) + i))
          : 0.05;
        o.position.set(-2.4 + i * 0.6, 0, 0.12);
        o.scale.set(0.3, 1.2 * h, 0.06);
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
    for (const d of mixerRefs.current) if (d) d.rotation.x += dt * 2.5;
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
    st.lifeAcc += dt;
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

      {/* the niche: the rack, its gear, and the band over it */}
      <group position={[rx, 0, rz]} rotation-y={pl.yaw}>
        <mesh
          ref={bandRef}
          geometry={unit}
          material={mats.walls}
          position={[0, Hr, 0]}
          visible={false}
          castShadow
          receiveShadow
        >
          {/* scaled from the bottom: a unit box standing on y = 0 */}
        </mesh>
        <group ref={handlesRef} position={[0, H, 0]} visible={false}>
          {[-1, 1].map(s => (
            <group key={s} position={[s * (Wr / 2 - 4), 0, 0]}>
              {box("a", [0, 1.6, Dr * 0.3], [1.4, 3.2, 1.4], mats.steel)}
              {box("b", [0, 1.6, -Dr * 0.3], [1.4, 3.2, 1.4], mats.steel)}
              {box("c", [0, 3.6, 0], [1.4, 1.4, Dr * 0.6 + 1.4], mats.steel)}
            </group>
          ))}
        </group>

        {/* the plain floors the rack stands on */}
        <mesh
          ref={podiumRef}
          geometry={unit}
          material={mats.walls}
          visible={false}
          castShadow
          receiveShadow
        />
        <group position-y={podium}>
          {/* the steel frame: posts, front rails with bolts, beams, feet */}
          <group ref={frameRef} visible={false}>
            {[
              [-1, -1],
              [1, -1],
              [-1, 1],
              [1, 1]
            ].map(([sx, sz], i) =>
              box(
                i,
                [sx * (Wr / 2 - P / 2), Hr / 2, sz * (Dr / 2 - P / 2)],
                [P, Hr, P],
                mats.steel
              )
            )}
            {[-1, 1].map(s =>
              box(
                `r${s}`,
                [s * (Wr / 2 - P - rail / 2), Hr / 2, Dr / 2 - 0.45],
                [rail, Hr, 0.3],
                mats.steel
              )
            )}
            <instancedMesh
              key={`b${bolts.length}`}
              ref={boltRef}
              args={[unit, mats.bolt, Math.max(bolts.length, 1)]}
              frustumCulled={false}
            />
            {[-1, 1].map(s =>
              box(
                `s${s}`,
                [s * (Wr / 2 - P / 2), shelfY, 0],
                [P * 0.8, 0.6, Dr],
                mats.steel
              )
            )}
          </group>
          <group ref={topBeamRef} visible={false}>
            {box("tf", [0, Hr - P / 2, Dr / 2 - P / 2], [Wr, P, P], mats.steel)}
            {box(
              "tb",
              [0, Hr - P / 2, -Dr / 2 + P / 2],
              [Wr, P, P],
              mats.steel
            )}
          </group>
          {box("bf", [0, P / 2, Dr / 2 - P / 2], [Wr, P, P], mats.steel)}
          {box("bb", [0, P / 2, -Dr / 2 + P / 2], [Wr, P, P], mats.steel)}

          {/* the gear, bottom unit first: NAS, shelf, switch, gateway */}
          <group
            ref={g => {
              unitRefs.current[0] = g;
            }}
            visible={false}
          >
            {box("nas", [0, nasY + nasH / 2, zc], [Wi, nasH, Dd], mats.gear)}
            <group position={[-Wi * 0.08, nasY + nasH * 0.55, zf + 0.06]}>
              {box("pill", [0, 0, 0], [6, 1.9, 0.12], mats.display, false)}
              <instancedMesh
                ref={barsRef}
                args={[unit, mats.bars, BARS]}
                frustumCulled={false}
              />
            </group>
            {box(
              "strip",
              [Wi / 2 - 1.4, nasY + nasH * 0.55, zf + 0.06],
              [0.3, 2.6, 0.1],
              mats.display,
              false
            )}
          </group>
          <group
            ref={g => {
              unitRefs.current[1] = g;
            }}
            visible={false}
          >
            {box(
              "shelf",
              [0, shelfY + 0.2, zc],
              [Wi + rail * 2, 0.4, Dd],
              mats.steel
            )}
            {box(
              "A",
              [boxA.x, shelfY + 0.4 + boxA.h / 2, zc + Dd * 0.1],
              [boxA.w, boxA.h, Dd * 0.7],
              mats.gear
            )}
            {box(
              "B",
              [boxB.x, shelfY + 0.4 + boxB.h / 2, zc + Dd * 0.15],
              [boxB.w, boxB.h, Dd * 0.6],
              mats.gear
            )}
            {/* a Pi on top of box A: green board, chips, a fan */}
            <group
              position={[boxA.x + boxA.w * 0.15, shelfY + 0.4 + boxA.h, zf - 3]}
            >
              <mesh
                position={[0, 0.15, 0]}
                scale={[4.2, 0.3, 3]}
                geometry={unit}
                castShadow
              >
                <meshLambertMaterial color="#2F8F46" />
              </mesh>
              {box("chip1", [-0.9, 0.45, -0.4], [1.1, 0.3, 1.1], mats.port)}
              {box("chip2", [0.9, 0.45, 0.6], [0.8, 0.3, 0.6], mats.port)}
              <mesh position={[0.8, 0.5, -0.7]}>
                <cylinderGeometry args={[0.55, 0.55, 0.4, 12]} />
                <meshLambertMaterial color="#1E1F22" />
              </mesh>
            </group>
          </group>
          <group
            ref={g => {
              unitRefs.current[2] = g;
            }}
            visible={false}
          >
            {box("switch", [0, sY + sH / 2, zc], [Wi, sH, Dd], mats.gear)}
            {Array.from({ length: ports }, (_, i) => (
              <group key={i}>
                {box(
                  `p${i}`,
                  [portX(i), sY + sH * 0.45, zf + 0.04],
                  [0.95, 0.75, 0.1],
                  mats.port,
                  false
                )}
                {box(
                  `q${i}`,
                  [portX(i), sY + sH * 0.45, zf + 0.4],
                  [0.8, 0.6, 0.7],
                  mats.whiteCable
                )}
              </group>
            ))}
            {box(
              "sfp",
              [Wi / 2 - Wi * 0.2, sY + sH * 0.45, zf + 0.04],
              [1.3, 0.8, 0.1],
              mats.port,
              false
            )}
            {box(
              "pwr",
              [Wi / 2 - 2, sY + sH * 0.45, zf + 0.3],
              [0.7, 0.7, 0.6],
              mats.whiteCable
            )}
          </group>
          <group
            ref={g => {
              unitRefs.current[3] = g;
            }}
            visible={false}
          >
            {box("gw", [0, gY + gH / 2, zc], [Wi, gH, Dd], mats.gear)}
            {Array.from({ length: 6 }, (_, i) =>
              box(
                `g${i}`,
                [gPortX(i), gY + gH * 0.45, zf + 0.04],
                [0.95, 0.75, 0.1],
                mats.port,
                false
              )
            )}
            {box(
              "gq4",
              [gPortX(4), gY + gH * 0.45, zf + 0.4],
              [0.8, 0.6, 0.7],
              mats.whiteCable
            )}
            {box(
              "gq5",
              [gPortX(5), gY + gH * 0.45, zf + 0.4],
              [0.8, 0.6, 0.7],
              mats.blackCable
            )}
            {box(
              "gsfp",
              [gPortX(7), gY + gH * 0.45, zf + 0.04],
              [1.3, 0.85, 0.1],
              mats.port,
              false
            )}
            <mesh
              position={[Wi / 2 - 3.2, gY + gH * 0.45, zf + 0.35]}
              rotation-x={Math.PI / 2}
            >
              <cylinderGeometry args={[0.55, 0.55, 0.7, 16]} />
              <primitive object={mats.whiteCable} attach="material" />
            </mesh>
          </group>
          <instancedMesh
            ref={ledRef}
            args={[unit, mats.leds, leds.length]}
            frustumCulled={false}
          />
          {/* the cables */}
          {[...cables.white, cables.black].map((g, i) => (
            <mesh
              key={i}
              ref={m => {
                cableRefs.current[i] = m;
              }}
              geometry={g}
              material={
                i < cables.white.length ? mats.whiteCable : mats.blackCable
              }
              visible={false}
              castShadow
            />
          ))}
        </group>
      </group>

      {/* the round pavilion on the roof: a glass drum under the access point */}
      {ap && c.pavilion && (
        <group position={[ap.x, 0, ap.z]}>
          <group ref={drumRef} position={[0, H, 0]} visible={false}>
            <mesh position={[0, drumH / 2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[drumR, drumR, drumH, 48]} />
              <meshLambertMaterial color={c.apGlass} />
            </mesh>
            {Array.from({ length: 24 }, (_, j) => {
              const t = (j / 24) * Math.PI * 2;
              return box(
                `post${j}`,
                [
                  Math.sin(t) * (drumR + 0.1),
                  drumH / 2,
                  Math.cos(t) * (drumR + 0.1)
                ],
                [0.35, drumH, 0.35],
                mats.gear,
                false
              );
            })}
          </group>
          <group ref={domeRef} position={[0, H + drumH, 0]} visible={false}>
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
              material={ringMat}
            >
              <torusGeometry args={[0.48 * ap.R, 0.022 * ap.R, 8, 96]} />
            </mesh>
            {/* the U, lying on top and reading toward the camera */}
            <group position={[0, 0.242 * ap.R, 0]} rotation-y={az}>
              <group rotation-x={-Math.PI / 2}>
                {LOGO_SHAPES.letters.map((l, i) => (
                  <mesh
                    key={i}
                    ref={m => {
                      pieceRefs.current[i] = m;
                    }}
                    geometry={l.geometry}
                    position={[l.x * logoScale, l.y * logoScale, 0]}
                    visible={false}
                    castShadow
                  >
                    <meshLambertMaterial
                      color={c.mark}
                      emissive={c.mark}
                      emissiveIntensity={0.2}
                    />
                  </mesh>
                ))}
              </group>
            </group>
          </group>
        </group>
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
