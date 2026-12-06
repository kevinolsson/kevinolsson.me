import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import logoSvg from "./assets/ubiquiti-logomark.svg?raw";
import wordSvg from "./assets/ubiquiti-wordmark.svg?raw";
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
import { Crowd, CrowdRig, Person } from "./people";

/*
 * Ubiquiti, exaggerated (from Kevin's sketches and his home mini rack): the Epicenter block 30%
 * taller, in Ubiquiti blue, with the full logo raised in white across its top band, and a niche at its
 * front-right corner, framed by a black steel bar, holding a giant toy mini rack: a black frame
 * with square rail holes and chunky white gear (patch panel with colorful patch cables, switch
 * with blinking ports, gateway with its screen, a shelf with a Pi tower, a mini PC and a cloud key,
 * the NAS with its drive bays, a power strip) and two tiny technicians, one up a ladder. On the
 * roof a round pavilion: a drum under a giant UniFi access point turned dome up, its light ring
 * and a small grey U on top, inside a wood deck where people lounge.
 *
 * Arriving plays the construction: trucks and cranes, the old block down floor by floor, the
 * building and the rack frame up on one floor clock inside one scaffold, the pavilion on the roof,
 * the gear sliding into the rack from the front, cables growing in, lights on, the scaffold off with
 * the logo popping out behind it, then the deck and people walking out. Owns the "Ubiquiti" folder.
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
const GEAR_FROM = 0.4; // the units slide in one after another...
const GEAR_STEP = 0.035; // ...this far apart, each taking this long
const CABLES_FROM = 0.6;
const CABLES_TO = 0.68;
const LIGHTS_AT = 0.66;
const SCAFFOLD_DOWN_FROM = 0.64;
const SCAFFOLD_DOWN_TO = 0.76;
const LOGO_FROM = 0.7;
const LOGO_TO = 0.8;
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
const DOME = 1;
const DECK = 2;
const FURNITURE = 3;
const LOGO = 4;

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

// patch cable colors, a toy box of them
const PATCH = [
  "#2E6BFF",
  "#F2C230",
  "#3CC46A",
  "#E8412F",
  "#FFFFFF",
  "#2E6BFF",
  "#F2C230",
  "#3CC46A"
];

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
        walls: { value: UI_BLUE, label: "walls" },
        trim: { value: "#E9EEF6", label: "roof edge" },
        glass: { value: "#BFD8FF", label: "windows" },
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
    Logo: folder(
      {
        logo: true,
        logoColor: { value: "#FFFFFF", label: "color" },
        logoHeight: {
          value: 5.8,
          min: 1,
          max: 20,
          step: 0.1,
          label: "wordmark height (m)"
        },
        logoDepth: {
          value: 1.4,
          min: 0.2,
          max: 4,
          step: 0.1,
          label: "raised (m)"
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
          value: 18,
          min: 8,
          max: 60,
          step: 0.5,
          label: "depth (m)"
        },
        sideWall: {
          value: 6,
          min: 0,
          max: 15,
          step: 0.5,
          label: "wall right of it (m)"
        },
        steel: { value: "#1C1D20", label: "steel" },
        gear: { value: "#F4F4F2", label: "gear" },
        screen: { value: "#2E6BFF", label: "screens" },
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
      unit: new THREE.MeshLambertMaterial({ color: "#26282C" }),
      port: new THREE.MeshLambertMaterial({ color: "#3A3D42" }),
      hole: new THREE.MeshLambertMaterial({ color: "#8E9399" }),
      silver: new THREE.MeshLambertMaterial({ color: "#C9CDD2" }),
      board: new THREE.MeshLambertMaterial({ color: "#2F8F46" }),
      brass: new THREE.MeshLambertMaterial({ color: "#C9A14A" }),
      fan: new THREE.MeshLambertMaterial({ color: "#1E1F22" }),
      wood: new THREE.MeshLambertMaterial({ color: "#B98A5E" }),
      windows: new THREE.MeshLambertMaterial(),
      screen: new THREE.MeshLambertMaterial(),
      leds: new THREE.MeshBasicMaterial({ toneMapped: false }),
      bars: new THREE.MeshBasicMaterial({
        color: "#D6E6FF",
        toneMapped: false
      }),
      blackCable: new THREE.MeshLambertMaterial({ color: "#16171A" }),
      ring: new THREE.MeshLambertMaterial({ emissiveIntensity: 0 })
    }),
    []
  );
  React.useEffect(() => {
    mats.walls.color.set(c.walls);
    mats.trim.color.set(c.trim);
    mats.steel.color.set(c.steel);
    mats.gear.color.set(c.gear);
    mats.screen.color.set(c.screen);
    mats.screen.emissive.set(c.screen);
    mats.screen.emissiveIntensity = 0.55;
    mats.ring.color.set(c.ring);
    mats.ring.emissive.set(c.ring);
  }, [mats, c.walls, c.trim, c.steel, c.gear, c.screen, c.ring]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );
  const patchMats = React.useMemo(
    () => PATCH.map(col => new THREE.MeshLambertMaterial({ color: col })),
    []
  );
  React.useEffect(() => () => patchMats.forEach(m => m.dispose()), [patchMats]);

  // seen from its own turn
  const az = THREE.MathUtils.degToRad(look.ubiquitiTurn ?? look.azimuth);
  const fh = look.floorHeight;
  const floors = Math.max(3, Math.round(c.height / fh));
  const band = Math.min(c.bandFloors, floors - 2);
  const H = floors * fh;
  const Hr = (floors - band) * fh;
  const bandH = band * fh;
  const podium = Math.max(0, Math.min(c.podiumFloors, floors - band - 3)) * fh;
  const rackH = Hr - podium;
  const drumH = c.drumFloors * fh;
  const roofY = H + 0.6; // on top of the roof slab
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
    const R = Math.min(c.apRadius, room - 6);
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

  // ---- the roof: a wood deck over the left of it round the pavilion, a little park over the right;
  // in the building's frame around the pavilion's center
  const deck = React.useMemo(() => {
    if (!ap || !c.deck) return null;
    const [au, av] = toUV(ap.x, ap.z);
    const R = ap.R;
    // the roof, 1.5 m in from its edges
    const roofUV = normalizePolygon(building.r).outer.map(q => toUV(q.x, -q.y));
    const sign = Math.sign(ringArea(roofUV as XZ[])) || 1;
    let roof: UV[] = roofUV;
    for (let i = 0; i < roofUV.length; i++) {
      const a = roofUV[i];
      const b = roofUV[(i + 1) % roofUV.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nu = (-sign * (b[1] - a[1])) / len;
      const nv = (sign * (b[0] - a[0])) / len;
      roof = clip(roof, q => (q[0] - a[0]) * nu + (q[1] - a[1]) * nv - 1.5);
    }
    const split = Math.min(au + R + 7, pl.uR - 8);
    const toLocal = (poly: UV[]) => poly.map(([u, v]): UV => [u - au, v - av]);
    const poly = toLocal(clip(roof, q => split - q[0]));
    const parkPoly = toLocal(clip(roof, q => q[0] - split - 0.4));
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
        [u0 + 5.5, v0 + 6],
        [u0 + 5.5, (v0 + v1) / 2 + 2],
        [u1 - 5, v0 + 6]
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
    const spreadIn = (
      ok: (u: number, v: number) => boolean,
      taken: UV[],
      n: number,
      minD: number,
      box: [number, number, number, number]
    ) => {
      const out: UV[] = [];
      for (let k = 0; k < n; k++) {
        let best: UV | null = null;
        let bestD = minD;
        for (let u = box[0]; u <= box[1]; u += 1.5)
          for (let v = box[2]; v <= box[3]; v += 1.5) {
            if (!ok(u, v)) continue;
            let d = Infinity;
            for (const q of [...taken, ...out])
              d = Math.min(d, Math.hypot(q[0] - u, q[1] - v));
            if (d > bestD) {
              bestD = d;
              best = [u, v];
            }
          }
        if (!best) break;
        out.push(best);
      }
      return out;
    };
    const pairs = spreadIn(
      (u, v) => inside(u, v, 1) && clearOfDrum(u, v, 2),
      [...loungers, ...corners],
      8,
      4.5,
      [u0 + 2, u1 - 2, v0 + 2, v1 - 2]
    );
    // the park: a lawn inside a paved border, trees and benches
    let park: {
      poly: UV[];
      lawn: UV[];
      trees: UV[];
      benches: { at: UV; yaw: number }[];
    } | null = null;
    if (parkPoly.length >= 3 && Math.abs(ringArea(parkPoly as XZ[])) > 80) {
      const pu = parkPoly.map(q => q[0]);
      const pv = parkPoly.map(q => q[1]);
      const cu = (Math.min(...pu) + Math.max(...pu)) / 2;
      const cv = (Math.min(...pv) + Math.max(...pv)) / 2;
      let lawn: UV[] = parkPoly;
      lawn = clip(lawn, q => q[0] - Math.min(...pu) - 1.6);
      lawn = clip(lawn, q => Math.max(...pu) - 1.6 - q[0]);
      lawn = clip(lawn, q => q[1] - Math.min(...pv) - 1.6);
      lawn = clip(lawn, q => Math.max(...pv) - 1.6 - q[1]);
      const inLawn = (u: number, v: number, m: number) =>
        [
          [u - m, v - m],
          [u + m, v - m],
          [u + m, v + m],
          [u - m, v + m]
        ].every(([x, y]) => inRing(x, y, lawn as XZ[]));
      const trees = spreadIn((u, v) => inLawn(u, v, 2.5), [], 6, 6.5, [
        Math.min(...pu),
        Math.max(...pu),
        Math.min(...pv),
        Math.max(...pv)
      ]);
      const benches = (
        [
          [cu - 3, cv + 3, -Math.PI / 2],
          [cu + 3.5, cv - 2, Math.PI / 2]
        ] as [number, number, number][]
      )
        .filter(([u, v]) => inLawn(u, v, 1.6))
        .map(([u, v, yaw]) => ({ at: [u, v] as UV, yaw }));
      park = { poly: parkPoly, lawn, trees, benches };
    }
    const [dx, dz] = placeUV(pl, au, av);
    return {
      poly,
      x: dx,
      z: dz,
      loungers,
      corners,
      planters,
      pairs,
      park,
      gate: [split - au - 1, (v0 + v1) / 2] as UV
    };
  }, [ap, c.deck, toUV, building, pl, drumR]);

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
      paving: deck?.park ? prismUV(deck.park.poly, 0.3) : null,
      lawn: deck?.park ? prismUV(deck.park.lawn, 0.42) : null
    };
  }, [pl, deck]);
  React.useEffect(
    () => () => {
      geo.parts.forEach(g => g.dispose());
      geo.unit.dispose();
      geo.dome.dispose();
      geo.deck?.dispose();
      geo.paving?.dispose();
      geo.lawn?.dispose();
    },
    [geo]
  );

  // ---- the rack, rack-local: x across, z out of the front, y up from its base
  const P = 1.6; // post
  const rail = 1.0;
  const zFront = Dr / 2;
  const Wi = Wr - 2 * P - 2 * rail - 0.4;
  const zf = zFront - 0.7; // the units' fronts
  const Dd = Dr * 0.7;
  const zc = zf - Dd / 2;
  const yB = 1.4;
  const yT = rackH - 2.2;
  const hIn = yT - yB;
  const lay = React.useMemo(() => {
    let y = yT;
    const take = (share: number) => {
      const h = hIn * share;
      y -= h;
      return { y0: y, h };
    };
    const gap = () => {
      y -= hIn * 0.015;
    };
    gap();
    const patch = take(0.075);
    gap();
    const sw = take(0.12);
    gap();
    const gw = take(0.12);
    gap();
    const shelf = take(0.3);
    const nas = take(0.24);
    gap();
    const pdu = take(0.05);
    return { patch, sw, gw, shelf, nas, pdu };
  }, [yT, hIn]);
  const shelfTop = lay.shelf.y0 + 0.45;
  const portX = (i: number) => -Wi / 2 + Wi * 0.1 + i * ((Wi * 0.55) / 7);

  const cables = React.useMemo(() => {
    const mid = (u: { y0: number; h: number }) => u.y0 + u.h * 0.48;
    const patch = Array.from({ length: 8 }, (_, i) =>
      cable(
        [
          [portX(i), mid(lay.patch), zf + 0.9],
          [portX(i) + 0.4, lay.patch.y0 - 0.5, zf + 1.6],
          [portX(i), mid(lay.sw) + 0.2, zf + 0.9]
        ],
        0.22
      )
    );
    const right = [0, 1].map(k =>
      cable(
        [
          [Wi / 2 - 3.2 + k * 1.1, mid(lay.sw), zf + 0.9],
          [Wi / 2 - 0.6 + k * 0.4, lay.gw.y0, zf + 1.4 + k * 0.4],
          [
            Wi / 2 - 0.6 + k * 0.4,
            lay.nas.y0 + lay.nas.h + 0.6,
            zf + 1.4 + k * 0.4
          ],
          [Wi / 2 - 3.6 - k * 1.2, lay.nas.y0 + lay.nas.h * 0.72, zf + 0.5]
        ],
        0.24
      )
    );
    const piX = -Wi / 2 + Wi * 0.18;
    const toPi = cable(
      [
        [-Wi / 2 + Wi * 0.42, mid(lay.gw), zf + 0.9],
        [-Wi / 2 + Wi * 0.36, lay.gw.y0 - 1.2, zf + 1.6],
        [piX + 1.2, shelfTop + 4.4, zf - 0.2],
        [piX + 1.2, shelfTop + 3.6, zf - 1.4]
      ],
      0.22
    );
    const power = [lay.nas, lay.shelf, lay.gw].map((t, k) =>
      cable(
        [
          [-Wi / 2 + 2 + k * 1.3, mid(lay.pdu), zf + 0.9],
          [-Wi / 2 + 0.5 + k * 0.35, lay.pdu.y0 + lay.pdu.h + 1.2, zf + 1.3],
          [-Wi / 2 + 0.5 + k * 0.35, t.y0 + 0.8, zf + 1.3],
          [-Wi / 2 + 1.6, t.y0 + t.h * (k === 1 ? 0.25 : 0.5), zf + 0.4]
        ],
        0.25
      )
    );
    return { patch, right, toPi, power };
    // the points follow from these sizes
  }, [Wi, zf, lay, shelfTop]);
  React.useEffect(
    () => () => {
      [...cables.patch, ...cables.right, cables.toPi, ...cables.power].forEach(
        g => g.dispose()
      );
    },
    [cables]
  );

  // LEDs: switch ports, NAS bays, the Pis, the mini PC, the cloud key, the gateway
  const leds = React.useMemo(() => {
    const out: { x: number; y: number; z: number; kind: number }[] = [];
    for (let i = 0; i < 8; i++)
      out.push({
        x: portX(i),
        y: lay.sw.y0 + lay.sw.h * 0.82,
        z: zf + 0.06,
        kind: 0
      });
    for (let i = 0; i < 4; i++)
      out.push({
        x: -Wi / 2 + Wi * 0.42 + i * (Wi * 0.13) + 1.2,
        y: lay.nas.y0 + lay.nas.h * 0.86,
        z: zf + 0.1,
        kind: 1
      });
    for (let i = 0; i < 3; i++)
      out.push({
        x: -Wi / 2 + Wi * 0.18 + 1.6,
        y: shelfTop + 0.9 + i * 1.5,
        z: zf - 1.2,
        kind: 2
      });
    out.push({ x: 0.9, y: shelfTop + 0.9, z: zf - 0.3, kind: 3 });
    out.push({ x: Wi / 2 - 3.4, y: shelfTop + 0.75, z: zf - 0.6, kind: 4 });
    out.push({
      x: Wi / 2 - 1.6,
      y: lay.gw.y0 + lay.gw.h * 0.7,
      z: zf + 0.06,
      kind: 4
    });
    return out;
  }, [Wi, zf, lay, shelfTop]);
  const ledRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = ledRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    leds.forEach(({ x, y, z }, i) => {
      o.position.set(x, y, z);
      o.scale.set(0.45, 0.45, 0.15);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, new THREE.Color("#333333"));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [leds]);
  // screen bars: 4 on the gateway's screen, 7 on the NAS display
  const BARS = 11;
  const barsRef = React.useRef<THREE.InstancedMesh>(null);
  // rail holes, two columns of them
  const holes = React.useMemo(() => {
    const out: [number, number][] = [];
    for (const s of [-1, 1])
      for (let y = yB + 0.5; y < yT - 0.3; y += 1.2)
        out.push([s * (Wr / 2 - P - rail / 2), y]);
    return out;
  }, [Wr, yB, yT]);
  const holeRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = holeRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    holes.forEach(([x, y], i) => {
      o.position.set(x, y, zFront + 0.42);
      o.scale.set(0.5, 0.5, 0.1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [holes, zFront]);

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

  // ---- the wordmark across the band, left of the niche
  const logo = React.useMemo(() => {
    const wordH = c.logoHeight;
    const room = pl.uS - 3 - (pl.fu0 + 3);
    const s = Math.min(1, room / (WORD.width * wordH));
    const cu = (pl.fu0 + 3 + pl.uS - 3) / 2;
    const pieces = WORD.letters.map(l => ({
      l,
      x: l.x * wordH * s,
      y: l.y * wordH * s,
      k: wordH * s
    }));
    const [lx, lz] = placeUV(pl, cu, pl.vF + 0.05);
    return { pieces, x: lx, z: lz };
  }, [c.logoHeight, pl]);
  React.useEffect(
    () => () =>
      [...MARK.letters, ...WORD.letters].forEach(l => l.geometry.dispose()),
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
  const parkPeople = React.useMemo(() => {
    const out: Person[] = [];
    if (!deck?.park) return out;
    const [du, dv] = toUV(deck.x, deck.z);
    const at = (u: number, v: number): XZ => placeUV(pl, du + u, dv + v);
    const gate = at(deck.gate[0], deck.gate[1]);
    let k = 0;
    const add = (u: number, v: number, face: number, pose: Person["pose"]) => {
      const [x, z] = at(u, v);
      out.push({
        x,
        z,
        yaw: face + pl.yaw,
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2),
        from: gate
      });
    };
    deck.park.benches.forEach(b => {
      for (const side of [-0.6, 0.6])
        add(
          b.at[0] + Math.sin(b.yaw) * side,
          b.at[1] + Math.cos(b.yaw) * side,
          b.yaw,
          "sit"
        );
    });
    deck.park.trees
      .slice(0, 3)
      .forEach(([u, v], i) =>
        add(u + 2.3, v + (i % 2 ? 1.4 : -1.4), Math.PI, "stand")
      );
    return out;
  }, [deck, toUV, pl]);
  const rackPeople = React.useMemo(() => {
    if (!c.techs) return { shelf: [] as Person[], ladder: [] as Person[] };
    const shelf: Person[] = [
      {
        x: -Wi / 2 + Wi * 0.36,
        z: zf - 0.6,
        yaw: -Math.PI / 2,
        pose: "stand",
        phase: 0,
        arms: true
      }
    ];
    const ladder: Person[] = [
      {
        x: -Wi / 2 + Wi * 0.66,
        z: zf + 2.3,
        yaw: Math.PI / 2,
        pose: "stand",
        phase: 1.3
      }
    ];
    return { shelf, ladder };
  }, [c.techs, Wi, zf]);
  const ladderY = lay.nas.y0 + lay.nas.h * 0.55;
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
  const bandRef = React.useRef<THREE.Mesh>(null);
  const bandCapRef = React.useRef<THREE.Mesh>(null);
  const podiumRef = React.useRef<THREE.Mesh>(null);
  const frameRef = React.useRef<THREE.Group>(null);
  const topBarRef = React.useRef<THREE.Group>(null);
  const unitRefs = React.useRef<(THREE.Group | null)[]>([]);
  const cableRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const fanRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const drumRef = React.useRef<THREE.Group>(null);
  const domeRef = React.useRef<THREE.Group>(null);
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
      tmp: [0, 0, 0],
      col: new THREE.Color(),
      o: new THREE.Object3D()
    }),
    []
  );
  const allCables = [
    ...cables.patch,
    ...cables.right,
    cables.toPi,
    ...cables.power
  ];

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

    // one floor clock: the building, the base and the rack's frame in the niche, the band on top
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
    const baseNow = Math.min(top, podium);
    if (podiumRef.current) {
      podiumRef.current.visible = baseNow > 0;
      podiumRef.current.scale.set(Wr, Math.max(baseNow, 0.001), Dr);
      podiumRef.current.position.y = baseNow / 2;
    }
    const rackNow = THREE.MathUtils.clamp(top - podium, 0, rackH);
    if (frameRef.current) {
      frameRef.current.visible = rackNow > 0;
      frameRef.current.scale.y = Math.max(rackNow / rackH, 0.001);
    }
    if (topBarRef.current) topBarRef.current.visible = top >= Hr;
    const bandNow = Math.max(0, top - Hr);
    if (bandRef.current) {
      bandRef.current.visible = bandNow > 0;
      bandRef.current.scale.set(Wr, Math.max(bandNow, 0.001), Dr);
      bandRef.current.position.y = Hr + bandNow / 2;
    }
    // the roof slab carries on over the band, so the roof stays one piece
    if (bandCapRef.current) bandCapRef.current.visible = F >= floors;

    // one scaffold round the building, the band and the pavilion; the rack's opening stays clear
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

    // the gear slides into the rack from the front, bottom unit first
    unitRefs.current.forEach((g, i) => {
      if (!g) return;
      const t0 = GEAR_FROM + GEAR_STEP * i;
      const s = THREE.MathUtils.smoothstep(p, t0, t0 + GEAR_STEP);
      g.visible = p > t0;
      g.position.z = (1 - s) * (Dr + 14);
    });
    // the cables grow out of the ports
    const grow = frac(CABLES_FROM, CABLES_TO, p);
    cableRefs.current.forEach((m, i) => {
      if (!m) return;
      const g = m.geometry as THREE.BufferGeometry;
      const total = g.index ? g.index.count : 0;
      const k = THREE.MathUtils.clamp(grow * 1.4 - i * 0.025, 0, 1);
      m.visible = k > 0;
      g.setDrawRange(0, Math.floor((total * k) / 6) * 6);
    });
    st.lights = p >= LIGHTS_AT;
    mats.ring.emissiveIntensity = st.lights ? 0.9 : 0;
    techRig.shown = st.lights ? 1 : 0;

    // the pavilion's drum, then the access point drops on
    if (drumRef.current) {
      drumRef.current.visible = drumOn > 0;
      drumRef.current.scale.y = Math.max(drumOn / c.drumFloors, 0.001);
    }
    const dk = pop(DOME, !!ap && c.pavilion && p >= DOME_AT);
    if (domeRef.current) {
      domeRef.current.visible = dk > 0.001;
      domeRef.current.position.y = roofY + drumH + (1 - Math.min(dk, 1)) * 20;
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

    // the logo pops out piece by piece as the scaffold comes off the band
    const n = logo.pieces.length;
    for (let i = 0; i < n; i++) {
      const at = LOGO_FROM + ((LOGO_TO - LOGO_FROM) * i) / Math.max(n - 1, 1);
      const k = pop(LOGO + i, c.logo && p >= at);
      const m = pieceRefs.current[i];
      if (!m) continue;
      const s = logo.pieces[i].k;
      m.visible = k > 0.001;
      m.scale.set(s * k, s * k, c.logoDepth * Math.max(k, 0.001));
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

  // the ports blink, the screens' bars bounce, the Pi fans spin
  const live = (dt: number) => {
    st.life += dt;
    const m = ledRef.current;
    if (m) {
      const tick = Math.floor(st.life * 6);
      leds.forEach((led, i) => {
        const on = st.lights && hash(i * 7 + tick, 13) > 0.3;
        const col = !st.lights
          ? "#333333"
          : led.kind === 0
            ? on
              ? i % 3 === 0
                ? "#FFC23A"
                : "#53E36B"
              : "#2E3A2E"
            : led.kind === 1
              ? on
                ? "#4AA3FF"
                : "#1E3354"
              : led.kind === 2
                ? on
                  ? "#FF4A3A"
                  : "#5A1E1A"
                : led.kind === 3
                  ? "#FFFFFF"
                  : "#4AA3FF";
        st.col.set(col);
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
        const onGw = i < 4;
        o.position.set(
          onGw
            ? -Wi / 2 + 2.2 + i * 0.7
            : -Wi / 2 + Wi * 0.08 + 0.5 + (i - 4) * 0.62,
          onGw ? lay.gw.y0 + lay.gw.h * 0.35 : lay.nas.y0 + lay.nas.h * 0.45,
          zf + 0.14
        );
        o.scale.set(0.38, (onGw ? 1.1 : 1.6) * h, 0.06);
        o.updateMatrix();
        b.setMatrixAt(i, o.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
    if (st.lights)
      for (const f of fanRefs.current) if (f) f.rotation.y += dt * 9;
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
  const front = (u: { y0: number; h: number }, share = 0.5) =>
    u.y0 + u.h * share;
  const piX = -Wi / 2 + Wi * 0.18;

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

      {/* the logo across the band */}
      <group position={[logo.x, Hr + bandH / 2, logo.z]} rotation-y={pl.yaw}>
        {logo.pieces.map((q, i) => (
          <mesh
            key={i}
            ref={m => {
              pieceRefs.current[i] = m;
            }}
            geometry={q.l.geometry}
            position={[q.x, q.y, 0]}
            visible={false}
            castShadow
          >
            <meshLambertMaterial
              color={c.logoColor}
              emissive={c.logoColor}
              emissiveIntensity={0.15}
            />
          </mesh>
        ))}
      </group>

      {/* the niche: the base, the band over it, and the rack */}
      <group position={[rx, 0, rz]} rotation-y={pl.yaw}>
        <mesh
          ref={bandRef}
          geometry={unit}
          material={mats.walls}
          visible={false}
          castShadow
          receiveShadow
        />
        <mesh
          ref={bandCapRef}
          geometry={unit}
          material={mats.trim}
          position={[0, H + 0.3, 0]}
          scale={[Wr + 0.4, 0.6, Dr + 0.4]}
          visible={false}
          receiveShadow
        />
        <mesh
          ref={podiumRef}
          geometry={unit}
          material={mats.walls}
          visible={false}
          castShadow
          receiveShadow
        />
        {/* the black steel bar framing the opening's top, and a sill */}
        <group ref={topBarRef} visible={false}>
          {box(
            "bar",
            [0, Hr - 1.1, zFront + 0.4],
            [Wr + 2.4, 2.2, 1.6],
            mats.steel
          )}
        </group>
        <group position-y={podium}>
          {box(
            "sill",
            [0, 0.7, zFront + 0.3],
            [Wr + 1.6, 1.4, 1.4],
            mats.steel
          )}
          {/* the frame: chunky posts, rails with square holes, back posts */}
          <group ref={frameRef} visible={false}>
            {[-1, 1].map(s =>
              box(
                `fp${s}`,
                [s * (Wr / 2 - P / 2), rackH / 2, zFront - P / 2 + 0.2],
                [P, rackH, P],
                mats.steel
              )
            )}
            {[-1, 1].map(s =>
              box(
                `bp${s}`,
                [s * (Wr / 2 - P / 2), rackH / 2, -Dr / 2 + P / 2],
                [P, rackH, P],
                mats.steel
              )
            )}
            {[-1, 1].map(s =>
              box(
                `r${s}`,
                [s * (Wr / 2 - P - rail / 2), rackH / 2, zFront + 0.1],
                [rail, rackH, 0.6],
                mats.steel
              )
            )}
            <instancedMesh
              key={`h${holes.length}`}
              ref={holeRef}
              args={[unit, mats.hole, Math.max(holes.length, 1)]}
              frustumCulled={false}
            />
          </group>

          {/* the gear, bottom unit first: power strip, NAS, shelf, gateway, switch, patch panel */}
          <group
            ref={g => {
              unitRefs.current[0] = g;
            }}
            visible={false}
          >
            {box(
              "pdu",
              [0, front(lay.pdu), zc],
              [Wi, lay.pdu.h, Dd],
              mats.unit
            )}
            {Array.from({ length: 6 }, (_, i) =>
              box(
                `o${i}`,
                [-Wi / 2 + 2 + i * 1.3, front(lay.pdu), zf + 0.05],
                [0.9, lay.pdu.h * 0.6, 0.1],
                mats.port,
                false
              )
            )}
            {[0, 1, 2].map(i =>
              box(
                `op${i}`,
                [-Wi / 2 + 2 + i * 1.3, front(lay.pdu), zf + 0.45],
                [0.8, lay.pdu.h * 0.5, 0.8],
                mats.blackCable
              )
            )}
          </group>
          <group
            ref={g => {
              unitRefs.current[1] = g;
            }}
            visible={false}
          >
            {box(
              "nas",
              [0, front(lay.nas), zc],
              [Wi, lay.nas.h, Dd],
              mats.gear
            )}
            {/* the display */}
            {box(
              "disp",
              [-Wi / 2 + Wi * 0.08 + 2.4, front(lay.nas, 0.5), zf + 0.06],
              [5.6, lay.nas.h * 0.42, 0.1],
              mats.screen,
              false
            )}
            {/* four drive bays */}
            {Array.from({ length: 4 }, (_, i) => (
              <group
                key={i}
                position={[
                  -Wi / 2 + Wi * 0.42 + i * (Wi * 0.13),
                  front(lay.nas),
                  zf
                ]}
              >
                {box(
                  "bay",
                  [0, 0, 0.08],
                  [Wi * 0.115, lay.nas.h * 0.78, 0.16],
                  mats.port,
                  false
                )}
                {box(
                  "handle",
                  [0, -lay.nas.h * 0.28, 0.22],
                  [Wi * 0.08, 0.35, 0.18],
                  mats.silver,
                  false
                )}
              </group>
            ))}
          </group>
          <group
            ref={g => {
              unitRefs.current[2] = g;
            }}
            visible={false}
          >
            {box(
              "shelf",
              [0, lay.shelf.y0 + 0.22, zc],
              [Wi + rail * 2, 0.45, Dd],
              mats.steel
            )}
            {/* a Pi tower: three boards on brass standoffs, a fan on each */}
            <group position={[piX, shelfTop, zf - 1.6]}>
              {[0, 1, 2].map(k => (
                <group key={k} position={[0, 0.6 + k * 1.5, 0]}>
                  {box("pb", [0, 0, 0], [3.4, 0.25, 2.6], mats.board)}
                  {box(
                    "chip",
                    [-0.8, 0.25, 0.4],
                    [1, 0.3, 1],
                    mats.unit,
                    false
                  )}
                  <mesh
                    ref={m => {
                      fanRefs.current[k] = m;
                    }}
                    position={[0.7, 0.3, -0.3]}
                    material={mats.fan}
                  >
                    <cylinderGeometry args={[0.7, 0.7, 0.2, 6]} />
                  </mesh>
                </group>
              ))}
              {[
                [-1.5, -1.1],
                [1.5, -1.1],
                [-1.5, 1.1],
                [1.5, 1.1]
              ].map(([x, z], k) => (
                <mesh key={k} position={[x, 2.1, z]} material={mats.brass}>
                  <cylinderGeometry args={[0.1, 0.1, 3.8, 6]} />
                </mesh>
              ))}
            </group>
            {/* a mini PC */}
            {box(
              "mini",
              [0.9, shelfTop + 0.8, zf - 2.2],
              [4.8, 1.6, 4.2],
              mats.silver
            )}
            {/* a cloud key, a little white wedge */}
            <mesh
              position={[Wi / 2 - 3.4, shelfTop + 0.65, zf - 1.4]}
              rotation-x={-0.25}
              scale={[2.6, 1.2, 1.8]}
              geometry={unit}
              material={mats.gear}
              castShadow
            />
          </group>
          <group
            ref={g => {
              unitRefs.current[3] = g;
            }}
            visible={false}
          >
            {box("gw", [0, front(lay.gw), zc], [Wi, lay.gw.h, Dd], mats.gear)}
            {box(
              "bezel",
              [-Wi / 2 + 3.25, front(lay.gw, 0.45), zf + 0.05],
              [3.8, lay.gw.h * 0.62, 0.1],
              mats.unit,
              false
            )}
            {box(
              "scr",
              [-Wi / 2 + 3.25, front(lay.gw, 0.45), zf + 0.11],
              [3.4, lay.gw.h * 0.5, 0.05],
              mats.screen,
              false
            )}
            {[0, 1, 2, 3].map(i =>
              box(
                `gp${i}`,
                [-Wi / 2 + Wi * 0.36 + i * 1.6, front(lay.gw, 0.48), zf + 0.05],
                [1.2, 0.95, 0.1],
                mats.port,
                false
              )
            )}
            {box(
              "gpl",
              [-Wi / 2 + Wi * 0.42, front(lay.gw, 0.48), zf + 0.45],
              [1, 0.8, 0.8],
              mats.gear
            )}
            <mesh
              position={[Wi / 2 - 2.6, front(lay.gw, 0.48), zf + 0.4]}
              rotation-x={Math.PI / 2}
              material={mats.gear}
            >
              <cylinderGeometry args={[0.6, 0.6, 0.8, 16]} />
            </mesh>
          </group>
          <group
            ref={g => {
              unitRefs.current[4] = g;
            }}
            visible={false}
          >
            {box("sw", [0, front(lay.sw), zc], [Wi, lay.sw.h, Dd], mats.gear)}
            {Array.from({ length: 8 }, (_, i) => (
              <group key={i}>
                {box(
                  `sp${i}`,
                  [portX(i), front(lay.sw, 0.48), zf + 0.05],
                  [1.25, 1, 0.1],
                  mats.port,
                  false
                )}
                <mesh
                  position={[portX(i), front(lay.sw, 0.48), zf + 0.45]}
                  scale={[1.05, 0.85, 0.8]}
                  geometry={unit}
                  material={patchMats[i]}
                  castShadow
                />
              </group>
            ))}
            {box(
              "sfp",
              [Wi / 2 - 2.6, front(lay.sw, 0.48), zf + 0.05],
              [2.8, 1, 0.1],
              mats.port,
              false
            )}
          </group>
          <group
            ref={g => {
              unitRefs.current[5] = g;
            }}
            visible={false}
          >
            {box(
              "patch",
              [0, front(lay.patch), zc],
              [Wi, lay.patch.h, Dd],
              mats.unit
            )}
            {Array.from({ length: 8 }, (_, i) => (
              <group key={i}>
                {box(
                  `k${i}`,
                  [portX(i), front(lay.patch, 0.48), zf + 0.05],
                  [1.05, 0.95, 0.1],
                  mats.gear,
                  false
                )}
                <mesh
                  position={[portX(i), front(lay.patch, 0.48), zf + 0.45]}
                  scale={[0.95, 0.8, 0.8]}
                  geometry={unit}
                  material={patchMats[i]}
                  castShadow
                />
              </group>
            ))}
          </group>

          <instancedMesh
            ref={ledRef}
            args={[unit, mats.leds, leds.length]}
            frustumCulled={false}
          />
          <instancedMesh
            ref={barsRef}
            args={[unit, mats.bars, BARS]}
            frustumCulled={false}
          />
          {/* the cables */}
          {allCables.map((g, i) => (
            <mesh
              key={i}
              ref={m => {
                cableRefs.current[i] = m;
              }}
              geometry={g}
              material={
                i < cables.patch.length
                  ? patchMats[i]
                  : i < allCables.length - cables.power.length
                    ? mats.gear
                    : mats.blackCable
              }
              visible={false}
              castShadow
            />
          ))}
          {/* the technicians: one on the shelf, one up a ladder */}
          {c.techs && (
            <group>
              <group position={[-Wi / 2 + Wi * 0.66, 0, zf + 2.6]}>
                {[-0.7, 0.7].map(x =>
                  box(
                    `lr${x}`,
                    [x, (ladderY + 1) / 2, 0],
                    [0.22, ladderY + 1, 0.22],
                    mats.silver
                  )
                )}
                {Array.from({ length: Math.floor(ladderY / 1.1) }, (_, k) =>
                  box(
                    `rung${k}`,
                    [0, 0.8 + k * 1.1, 0],
                    [1.4, 0.16, 0.16],
                    mats.silver,
                    false
                  )
                )}
              </group>
              <Crowd
                people={rackPeople.ladder}
                colors={{
                  shirts: ["#F2C230"],
                  skins: ["#EDC3A0"],
                  pants: "#2F3540"
                }}
                bpm={90}
                rig={techRig}
                y={ladderY}
              />
              <Crowd
                people={rackPeople.shelf}
                colors={{
                  shirts: [UI_BLUE],
                  skins: ["#C98E64"],
                  pants: "#2F3540"
                }}
                bpm={90}
                rig={techRig}
                y={shelfTop}
              />
            </group>
          )}
        </group>
      </group>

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
                mats.gear,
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
            {geo.paving && (
              <mesh geometry={geo.paving} receiveShadow>
                <meshLambertMaterial color="#D9D6CF" />
              </mesh>
            )}
            {geo.lawn && (
              <mesh geometry={geo.lawn} receiveShadow>
                <meshLambertMaterial color="#6CC13A" />
              </mesh>
            )}
          </group>
          <group ref={furnRef} visible={false} position-y={0.35}>
            {deck.loungers.map(([u, v], i) => (
              <group key={`l${i}`} position={[u, 0, v]}>
                {box("lb", [0, 0.25, 0], [1.1, 0.5, 2.6], mats.gear)}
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
            {deck.park?.trees.map(([u, v], i) => {
              const sz = 0.85 + hash(i, 9) * 0.45;
              return (
                <group key={`t${i}`} position={[u, 0.07, v]} scale={sz}>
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
            {deck.park?.benches.map((b, i) => (
              <group
                key={`bn${i}`}
                position={[b.at[0], 0.07, b.at[1]]}
                rotation-y={b.yaw}
              >
                {box("seat", [0, 0.55, 0], [0.8, 0.15, 2.8], mats.wood)}
                {box("back", [-0.38, 0.95, 0], [0.12, 0.7, 2.8], mats.wood)}
                {box(
                  "leg1",
                  [0, 0.25, -1.1],
                  [0.7, 0.5, 0.15],
                  mats.unit,
                  false
                )}
                {box(
                  "leg2",
                  [0, 0.25, 1.1],
                  [0.7, 0.5, 0.15],
                  mats.unit,
                  false
                )}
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
        people={parkPeople}
        colors={{
          shirts: ["#FFFFFF", "#BFD7EA", "#1D3557", UI_BLUE, "#E9C46A"],
          skins: ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"],
          pants: "#2F3540"
        }}
        bpm={96}
        rig={crowdRig}
        y={roofY + 0.42}
      />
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
