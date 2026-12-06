import * as THREE from "three";
import type { StreetBake } from "./streetGeometry";
import type { DeckOutline } from "./bridgeGeometry";
import { laneLifts, setLift } from "./bridgeLift";

/*
 * public/stockholm/city.json stores coordinates in decimeters: x = east, y = north.
 * Scene space is meters: x = east, y = up, z = south (so north is -z).
 */

export type Ring = number[];
export type PolygonRings = Ring[];

export interface CityBuilding {
  h: number;
  mh: number;
  r: PolygonRings;
  ri?: PolygonRings[]; // inset outline(s) for the roof parapet
  // detailed buildings (scripts/stockholm/add_detail.py)
  c?: number; // wall color 0xRRGGBB
  rc?: number; // roof color
  rs?: "p" | "h"; // roof shape: pyramid, or hipped (sloped up to a top shrunk by rk)
  rh?: number; // roof height, m, part of h
  rk?: number;
}

export interface CityStop {
  id: string;
  name: string;
  years: string;
  color: string;
  x: number;
  y: number;
  building: number;
  // neighbours the workplace takes in when it builds up (indices into buildings)
  annex?: number[];
}

export interface CityLane {
  c: string;
  w: number;
  p: number[];
  // lift per point when the lane runs over a lifted bridge: 100 = the bridge height (layer 2+ up to 140)
  e?: number[];
}

// A road bridge that crosses a railway, lifted off the ground (scripts/stockholm/add_rail.py).
export interface CityBridge {
  n: string;
  w: number;
  l: number;
  p: number[];
  e: number[];
}

// A train route from the map edge: stop = where the front halts (m along p),
// back = reverses out after the stop, hide = [from, to, ...] tunnel stretches (m).
export interface CityTrain {
  id: string;
  p: number[];
  stop: number;
  back: boolean;
  hide: number[];
}

export interface CityData {
  bounds: [number, number, number, number];
  stops: CityStop[];
  buildings: CityBuilding[];
  water: PolygonRings[];
  green: PolygonRings[];
  roads: PolygonRings[];
  paths: PolygonRings[];
  lanes?: CityLane[];
  // railways (scripts/stockholm/add_rail.py)
  rails?: { k: string; p: number[] }[];
  railbed?: PolygonRings[];
  platforms?: PolygonRings[];
  bridges?: CityBridge[];
  // footbridges over the water (add_detail.py): a deck w m wide along p, lifted by e per point
  footbridges?: { n: string; w: number; p: number[]; e: number[] }[];
  // [x, y, e, ...] posts under lifted bridges
  pillars?: number[];
  trains?: CityTrain[];
  // dense woods (scripts/stockholm/add_green.py), drawn as green with trees close together
  woods?: PolygonRings[];
  // groves: old parks and churchyards (add_green.py), green with big tall trees close together
  groves?: PolygonRings[];
  // lawns with no trees: green at the map's edge, past what the camera shows (trim_city.py)
  lawns?: PolygonRings[];
  // hand-picked landmarks (scripts/stockholm/add_landmarks.py)
  landmarks?: {
    // Sergels torg's sunken plaza
    plattan?: PolygonRings;
    // Sergelfontänen: [x, y, radius]
    fountain?: number[];
  };
  // footway and pedestrian street centerlines, flat [x, y, x, y, ...] in decimeters
  walks?: number[][];
  // lift per point of the walks that cross the water (by walk index), % of the bridge height
  walkE?: Record<string, number[]>;
}

export interface Hero extends CityStop {
  geometry: THREE.BufferGeometry;
  center: [number, number];
  height: number;
  // the neighbours it takes in, drawn as the city has them until the hero builds up
  annexes: { building: number; geometry: THREE.BufferGeometry }[];
}

// Per-instance placements, 7 floats each: x, y (base height), z, sizeX, sizeY, sizeZ, rotation.
export interface Placements {
  data: Float32Array;
  count: number;
}

export interface CityScene {
  buildings: THREE.BufferGeometry;
  trees: Placements;
  roofUnits: Placements;
  solar: Placements;
  markings: THREE.BufferGeometry;
  water: THREE.BufferGeometry;
  green: THREE.BufferGeometry;
  paths: THREE.BufferGeometry;
  // every road surface from the data, including plazas, piers and alleys: drawn as paving
  roads: THREE.BufferGeometry;
  // the asphalt: a ribbon w wide along each lane centerline, on top of the paving
  asphalt: THREE.BufferGeometry;
  heroes: Hero[];
  bounds: { cx: number; cz: number; w: number; d: number };
  // the street detail at its default settings, when the build worker made it (streetGeometry.ts)
  streets?: StreetBake;
  // the lifted bridges' deck outline (bridgeGeometry.ts), also from the worker
  bridgeOutline?: DeckOutline;
}

export type Vec3 = [number, number, number];

// Palette slots: walls use 0..WALL_SLOTS-1, roofs use the next ROOF_SLOTS.
export const WALL_SLOTS = 8;
export const ROOF_SLOTS = 4;
export const PARAPET = 0.9;
// Roof faces store ROOF_CODE + a random 0..1 in "pal"; the shader turns that into a dark grey,
// red or green roof, with the red and green shares live in the Tweak panel.
export const ROOF_CODE = 100;

// Cheap stable hash so every building keeps its look between reloads.
export const hash = (i: number, salt: number) => {
  let x = (Math.imul(i + 1, 374761393) + Math.imul(salt, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

export const ringToVec2 = (flat: Ring): THREE.Vector2[] => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    pts.push(new THREE.Vector2(flat[i] / 10, flat[i + 1] / 10));
  }
  return pts;
};

export const signedArea = (pts: THREE.Vector2[]): number => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
};

// Outer ring counter-clockwise, holes clockwise.
export const normalizePolygon = (rings: PolygonRings) => {
  const outer = ringToVec2(rings[0]);
  if (signedArea(outer) < 0) outer.reverse();
  const holes = rings
    .slice(1)
    .map(ringToVec2)
    .filter(h => h.length >= 3);
  holes.forEach(h => {
    if (signedArea(h) > 0) h.reverse();
  });
  return { outer, holes };
};

export const pointInRing = (x: number, y: number, ring: THREE.Vector2[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a.y > y !== b.y > y &&
      x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x
    )
      inside = !inside;
  }
  return inside;
};

export const pointInPolygon = (
  x: number,
  y: number,
  outer: THREE.Vector2[],
  holes: THREE.Vector2[][]
) => pointInRing(x, y, outer) && !holes.some(h => pointInRing(x, y, h));

// A growable Float32Array: the builder writes millions of numbers, so no plain arrays or spreads.
class Floats {
  a = new Float32Array(4096);
  n = 0;
  // makes room for k more and returns where they go
  take(k: number) {
    const at = this.n;
    if (at + k > this.a.length) {
      const b = new Float32Array(Math.max(this.a.length * 2, at + k));
      b.set(this.a.subarray(0, at));
      this.a = b;
    }
    this.n = at + k;
    return at;
  }
  done() {
    return this.a.slice(0, this.n);
  }
}

export class Builder {
  pos = new Floats();
  nrm = new Floats();
  pal = new Floats();
  top = new Floats();
  col = new Floats();
  bid = new Floats();
  // the building the next faces belong to, plus 1 (0: not a building); see RoutePops
  id = 0;
  hasIds = false;
  slot = 0;
  // a set color for the next faces (linear rgb + 1), or [0, 0, 0, 0] to use the palette
  color: number[] = [0, 0, 0, 0];
  // height of the roof for wall faces (windows stop below it); 0 means no windows
  roofTop = 0;

  // Adds a triangle, flipped if needed so its face points along n.
  tri(a: Vec3, b: Vec3, c: Vec3, n: Vec3) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) [b, c] = [c, b];
    const p = this.pos.take(9);
    const P = this.pos.a;
    P[p] = a[0];
    P[p + 1] = a[1];
    P[p + 2] = a[2];
    P[p + 3] = b[0];
    P[p + 4] = b[1];
    P[p + 5] = b[2];
    P[p + 6] = c[0];
    P[p + 7] = c[1];
    P[p + 8] = c[2];
    const q = this.nrm.take(9);
    const N = this.nrm.a;
    for (let k = 0; k < 9; k += 3) {
      N[q + k] = n[0];
      N[q + k + 1] = n[1];
      N[q + k + 2] = n[2];
    }
    const s = this.pal.take(3);
    this.pal.a.fill(this.slot, s, s + 3);
    const t = this.top.take(3);
    this.top.a.fill(this.roofTop, t, t + 3);
    const bi = this.bid.take(3);
    this.bid.a.fill(this.id, bi, bi + 3);
    if (this.id > 0) this.hasIds = true;
    const o = this.col.take(12);
    const C = this.col.a;
    const col = this.color;
    for (let k = 0; k < 12; k += 4) {
      C[o + k] = col[0];
      C[o + k + 1] = col[1];
      C[o + k + 2] = col[2];
      C[o + k + 3] = col[3];
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.done(), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.nrm.done(), 3));
    g.setAttribute("pal", new THREE.BufferAttribute(this.pal.done(), 1));
    g.setAttribute("top", new THREE.BufferAttribute(this.top.done(), 1));
    g.setAttribute("col", new THREE.BufferAttribute(this.col.done(), 4));
    if (this.hasIds)
      g.setAttribute("bid", new THREE.BufferAttribute(this.bid.done(), 1));
    g.computeBoundingSphere();
    return g;
  }
}

export const addFlatShape = (
  builder: Builder,
  outer: THREE.Vector2[],
  holes: THREE.Vector2[][],
  y: number
) => {
  if (outer.length < 3) return;
  let tris: number[][];
  try {
    tris = THREE.ShapeUtils.triangulateShape(outer, holes);
  } catch {
    return;
  }
  const all = outer.concat(...holes);
  for (const [i, j, k] of tris) {
    const a = all[i];
    const b = all[j];
    const c = all[k];
    builder.tri([a.x, y, -a.y], [b.x, y, -b.y], [c.x, y, -c.y], [0, 1, 0]);
  }
};

export const addFlat = (builder: Builder, rings: PolygonRings, y: number) => {
  const { outer, holes } = normalizePolygon(rings);
  addFlatShape(builder, outer, holes, y);
};

// Vertical faces along a ring. CCW outer rings face out; flip=true faces them in.
export const addWalls = (
  builder: Builder,
  ring: THREE.Vector2[],
  bot: number,
  top: number,
  flip = false
) => {
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const s = flip ? -1 : 1;
    const n: Vec3 = [(s * dy) / len, 0, (s * dx) / len];
    const pb: Vec3 = [p.x, bot, -p.y];
    const qb: Vec3 = [q.x, bot, -q.y];
    const qt: Vec3 = [q.x, top, -q.y];
    const pt: Vec3 = [p.x, top, -p.y];
    builder.tri(pb, qb, qt, n);
    builder.tri(pb, qt, pt, n);
  }
};

const NO_COLOR = [0, 0, 0, 0];
const tmpColor = new THREE.Color();
const setColor = (v?: number) => {
  if (v === undefined) return NO_COLOR;
  tmpColor.setHex(v);
  return [tmpColor.r, tmpColor.g, tmpColor.b, 1];
};

/*
 * A pitched roof: sloped faces from the eaves up to the outline shrunk toward its middle by k
 * (k = 0 meets in a point: a pyramid or spire), then a flat top.
 */
const addPitchedRoof = (
  builder: Builder,
  outer: THREE.Vector2[],
  eave: number,
  ridge: number,
  k: number
) => {
  let cx = 0;
  let cy = 0;
  outer.forEach(p => {
    cx += p.x;
    cy += p.y;
  });
  cx /= outer.length;
  cy /= outer.length;
  const inner = outer.map(
    p => new THREE.Vector2(cx + (p.x - cx) * k, cy + (p.y - cy) * k)
  );
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const p0 = outer[i];
    const p1 = outer[(i + 1) % n];
    const q0 = inner[i];
    const q1 = inner[(i + 1) % n];
    const a: Vec3 = [p0.x, eave, -p0.y];
    const b: Vec3 = [p1.x, eave, -p1.y];
    const c: Vec3 = [q1.x, ridge, -q1.y];
    const d: Vec3 = [q0.x, ridge, -q0.y];
    // face normal, pointing up and out
    const ex = b[0] - a[0];
    const ez = b[2] - a[2];
    const sx = (c[0] + d[0]) / 2 - (a[0] + b[0]) / 2;
    const sy = ridge - eave;
    const sz = (c[2] + d[2]) / 2 - (a[2] + b[2]) / 2;
    let nx = -ez * sy;
    let ny = ez * sx - ex * sz;
    let nz = ex * sy;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const nl = Math.hypot(nx, ny, nz) || 1;
    const nrm: Vec3 = [nx / nl, ny / nl, nz / nl];
    builder.tri(a, b, c, nrm);
    if (k > 0) builder.tri(a, c, d, nrm);
  }
  if (k > 0) addFlatShape(builder, inner, [], ridge);
};

export const addBuilding = (builder: Builder, b: CityBuilding, i: number) => {
  const { outer, holes } = normalizePolygon(b.r);
  if (outer.length < 3) return;
  const roof = Math.max(b.mh + 0.5, b.h);
  const pitched = !!b.rs && !holes.length && (b.rh ?? 0) > 0.3;
  const eave = pitched ? Math.max(roof - (b.rh ?? 0), b.mh + 0.5) : roof;
  const hasParapet = !pitched && !!b.ri?.length;
  const wallTop = hasParapet ? roof + PARAPET : eave;
  builder.id = i + 1;
  builder.roofTop = 0;
  // roof surface
  builder.slot = ROOF_CODE + hash(i, 2) * 0.999;
  builder.color = setColor(b.rc);
  if (pitched) addPitchedRoof(builder, outer, eave, roof, b.rk ?? 0);
  else addFlatShape(builder, outer, holes, roof);
  // outer walls and courtyard walls get windows
  builder.slot = Math.floor(hash(i, 1) * WALL_SLOTS);
  builder.color = setColor(b.c);
  builder.roofTop = eave;
  addWalls(builder, outer, b.mh, wallTop);
  holes.forEach(h => addWalls(builder, h, b.mh, wallTop));
  // parapet: inner faces of the raised roof edge, wall colored, no windows
  if (hasParapet) {
    builder.roofTop = 0;
    b.ri!.forEach(rings => {
      const inset = normalizePolygon(rings);
      addWalls(builder, inset.outer, roof, wallTop, true);
      inset.holes.forEach(h => addWalls(builder, h, roof, wallTop, true));
    });
  }
  builder.id = 0;
};

// Small boxes on roofs: rooftop units on most roofs, solar panel rows on some big ones.
const roofProps = (city: CityData, skip: Set<number>) => {
  const units: number[] = [];
  const solar: number[] = [];
  city.buildings.forEach((b, i) => {
    if (!b.ri?.length || skip.has(i)) return;
    const { outer, holes } = normalizePolygon(b.ri[0]);
    const area = Math.abs(signedArea(outer));
    if (area < 120) return;
    const roof = Math.max(b.mh + 0.5, b.h);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    outer.forEach(p => {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    });
    // main direction of the building: its longest edge
    let angle = 0;
    let longest = 0;
    for (let k = 0; k < outer.length; k++) {
      const p = outer[k];
      const q = outer[(k + 1) % outer.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len > longest) {
        longest = len;
        angle = Math.atan2(q.y - p.y, q.x - p.x);
      }
    }
    const n = Math.min(5, Math.floor(area / 260) + 1);
    let salt = 30;
    for (let k = 0; k < n; k++) {
      for (let tries = 0; tries < 8; tries++) {
        const x = x0 + (x1 - x0) * hash(i, salt++);
        const y = y0 + (y1 - y0) * hash(i, salt++);
        if (!pointInPolygon(x, y, outer, holes)) continue;
        const sx = 1.6 + hash(i, salt++) * 2.6;
        const sy = 1.2 + hash(i, salt++) * 1.2;
        const sz = 1.4 + hash(i, salt++) * 1.8;
        units.push(x, roof, -y, sx, sy, sz, angle);
        break;
      }
    }
    // solar rows on about a third of the bigger roofs
    if (area > 500 && hash(i, 5) < 0.35) {
      const cx = x0 + (x1 - x0) * (0.3 + hash(i, 6) * 0.4);
      const cy = y0 + (y1 - y0) * (0.3 + hash(i, 7) * 0.4);
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      const cols = 4 + Math.floor(hash(i, 8) * 6);
      const rows = 2 + Math.floor(hash(i, 9) * 4);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const u = (c - (cols - 1) / 2) * 2.2;
          const v = (r - (rows - 1) / 2) * 1.6;
          const x = cx + u * ca - v * sa;
          const y = cy + u * sa + v * ca;
          if (!pointInPolygon(x, y, outer, holes)) continue;
          solar.push(x, roof, -y, 1.9, 0.35, 1.2, angle);
        }
      }
    }
  });
  return {
    roofUnits: { data: new Float32Array(units), count: units.length / 7 },
    solar: { data: new Float32Array(solar), count: solar.length / 7 }
  };
};

/*
 * Asphalt ribbons, w wide, along each lane centerline, with mitred corners (capped so sharp
 * turns don't spike). The road polygons in the data also hold plazas, piers and alleys, which
 * then show as paving around the ribbons instead of as asphalt.
 * Lanes over a lifted bridge carry their lift per vertex (aLift, see bridgeLift.ts).
 */
const asphaltRibbons = (lanes: CityLane[], y: number) => {
  const pos: number[] = [];
  const lift: number[] = [];
  const lifts = laneLifts(lanes);
  lanes.forEach(l => {
    const pts = ringToVec2(l.p);
    const n = pts.length;
    if (n < 2) return;
    const half = l.w / 2;
    const e = lifts.get(l);
    // square caps: run each end on by half the width, so bends between two lines have no notch
    const cap = (p: THREE.Vector2, q: THREE.Vector2) => {
      const d = p.clone().sub(q);
      const len = d.length();
      if (len > 1e-3) p.addScaledVector(d, half / len);
    };
    cap(pts[0], pts[1]);
    cap(pts[n - 1], pts[n - 2]);
    const left: THREE.Vector2[] = [];
    const right: THREE.Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(i - 1, 0)];
      const b = pts[Math.min(i + 1, n - 1)];
      const p = pts[i];
      // direction in and out of this point
      const d0 = new THREE.Vector2().subVectors(p, i > 0 ? a : p);
      const d1 = new THREE.Vector2().subVectors(i < n - 1 ? b : p, p);
      if (d0.lengthSq() < 1e-6) d0.copy(d1);
      if (d1.lengthSq() < 1e-6) d1.copy(d0);
      d0.normalize();
      d1.normalize();
      const t = d0.clone().add(d1);
      if (t.lengthSq() < 1e-6) t.copy(d1);
      t.normalize();
      // miter normal, stretched so the ribbon keeps its width through the turn
      const nx = -t.y;
      const ny = t.x;
      const cos = Math.max(nx * -d1.y + ny * d1.x, 0.35);
      const m = half / cos;
      left.push(new THREE.Vector2(p.x + nx * m, p.y + ny * m));
      right.push(new THREE.Vector2(p.x - nx * m, p.y - ny * m));
    }
    for (let i = 0; i < n - 1; i++) {
      const l0 = left[i];
      const l1 = left[i + 1];
      const r0 = right[i];
      const r1 = right[i + 1];
      // two triangles, counter-clockwise seen from above (scene z = -map y)
      pos.push(r0.x, y, -r0.y, r1.x, y, -r1.y, l1.x, y, -l1.y);
      pos.push(r0.x, y, -r0.y, l1.x, y, -l1.y, l0.x, y, -l0.y);
      const e0 = e ? e[i] : 0;
      const e1 = e ? e[i + 1] : 0;
      lift.push(e0, e1, e1, e0, e1, e0);
    }
  });
  return upFacing(pos, lift);
};

// Geometry from upward-facing triangles, with their lift per vertex.
const upFacing = (pos: number[], lift: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  setLift(g, lift);
  g.computeBoundingSphere();
  return g;
};

/*
 * White dashes along road centerlines, stopping short of each line end (mostly junctions).
 * A dash follows the line round its points, so the densely pointed bridge lanes keep whole dashes.
 */
const laneMarkings = (lanes: CityLane[]) => {
  const pos: number[] = [];
  const lift: number[] = [];
  const dash = 3.5;
  const gap = 5.5;
  const half = 0.16;
  const y = 1.15;
  const endGap = 7;
  const lifts = laneLifts(lanes);
  lanes.forEach(l => {
    if (l.w < 7) return;
    const pts = ringToVec2(l.p);
    const n = pts.length;
    const e = lifts.get(l);
    const arc = [0];
    for (let i = 0; i < n - 1; i++)
      arc.push(arc[i] + pts[i].distanceTo(pts[i + 1]));
    const total = arc[n - 1];
    let i = 0;
    for (let s = 0; s + dash <= total - endGap; s += dash + gap) {
      if (s < endGap) continue;
      // the pieces of this dash, one per line segment it touches
      while (i < n - 2 && arc[i + 1] <= s) i++;
      for (let k = i; k < n - 1 && arc[k] < s + dash; k++) {
        const len = arc[k + 1] - arc[k];
        if (len < 0.01) continue;
        const a = pts[k];
        const b = pts[k + 1];
        const ux = (b.x - a.x) / len;
        const uy = (b.y - a.y) / len;
        const nx = -uy * half;
        const ny = ux * half;
        const d0 = Math.max(s - arc[k], 0);
        const d1 = Math.min(s + dash - arc[k], len);
        const p0x = a.x + ux * d0;
        const p0y = a.y + uy * d0;
        const p1x = a.x + ux * d1;
        const p1y = a.y + uy * d1;
        // left and right corners, counter-clockwise seen from above
        pos.push(p0x - nx, y, -(p0y - ny), p1x - nx, y, -(p1y - ny));
        pos.push(p1x + nx, y, -(p1y + ny), p0x - nx, y, -(p0y - ny));
        pos.push(p1x + nx, y, -(p1y + ny), p0x + nx, y, -(p0y + ny));
        const e0 = e ? e[k] : 0;
        const de = e ? e[k + 1] - e0 : 0;
        const l0 = e0 + (de * d0) / len;
        const l1 = e0 + (de * d1) / len;
        lift.push(l0, l1, l1, l0, l1, l0);
      }
    }
  });
  return upFacing(pos, lift);
};

// Scatters trees over the park polygons, weighted by triangle area, about one per spacing² m².
export const scatterTrees = (
  green: PolygonRings[],
  spacing = 8,
  salt = 0,
  max = 90000,
  // the trees' size (1 = the city's usual trees)
  size = 1
): Placements => {
  const tris: number[] = [];
  let total = 0;
  const areas: number[] = [];
  green.forEach(rings => {
    const { outer, holes } = normalizePolygon(rings);
    if (outer.length < 3) return;
    let t: number[][];
    try {
      t = THREE.ShapeUtils.triangulateShape(outer, holes);
    } catch {
      return;
    }
    const all = outer.concat(...holes);
    for (const [i, j, k] of t) {
      const a = all[i];
      const b = all[j];
      const c = all[k];
      const area =
        Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
      if (area < 1) continue;
      tris.push(a.x, a.y, b.x, b.y, c.x, c.y);
      areas.push(area);
      total += area;
    }
  });
  const count = Math.min(max, Math.floor(total / (spacing * spacing)));
  const data = new Float32Array(count * 7);
  // cumulative areas for weighted picks
  const cum = new Float64Array(areas.length);
  areas.reduce((acc, a, i) => (cum[i] = acc + a), 0);
  for (let n = 0; n < count; n++) {
    const k = n + salt * 1000003;
    const r = hash(k, 7) * total;
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    let u = hash(k, 11);
    let v = hash(k, 13);
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const o = lo * 6;
    const x =
      tris[o] + (tris[o + 2] - tris[o]) * u + (tris[o + 4] - tris[o]) * v;
    const y =
      tris[o + 1] +
      (tris[o + 3] - tris[o + 1]) * u +
      (tris[o + 5] - tris[o + 1]) * v;
    const s = (0.75 + hash(k, 17) * 0.6) * size;
    data.set([x, 0, -y, s, s, s, k * 2.399], n * 7);
  }
  return { data, count };
};

const mergePlacements = (a: Placements, b: Placements): Placements => {
  const data = new Float32Array((a.count + b.count) * 7);
  data.set(a.data.subarray(0, a.count * 7));
  data.set(b.data.subarray(0, b.count * 7), a.count * 7);
  return { data, count: a.count + b.count };
};

// Each workplace's middle in scene coordinates (x, z): the average of its building's outline.
export const heroCenters = (city: CityData): [number, number][] =>
  city.stops.map(s => {
    const pts = ringToVec2(city.buildings[s.building].r[0]);
    const c = pts
      .reduce((acc, p) => acc.add(p), new THREE.Vector2())
      .divideScalar(pts.length);
    return [c.x, -c.y];
  });

export const buildCity = (city: CityData): CityScene => {
  // workplaces and the neighbours they take in are drawn by the heroes, not the city mesh
  const heroIdx = new Set(
    city.stops.flatMap(s => [s.building, ...(s.annex ?? [])])
  );
  const bld = new Builder();
  city.buildings.forEach((b, i) => {
    if (!heroIdx.has(i)) addBuilding(bld, b, i);
  });

  const layer = (list: PolygonRings[], y: number) => {
    const g = new Builder();
    list.forEach(rings => addFlat(g, rings, y));
    return g.geometry();
  };

  const heroes: Hero[] = city.stops.map(s => {
    const g = new Builder();
    const b = city.buildings[s.building];
    addBuilding(g, b, s.building);
    const pts = ringToVec2(b.r[0]);
    const c = pts
      .reduce((acc, p) => acc.add(p), new THREE.Vector2())
      .divideScalar(pts.length);
    const annexes = (s.annex ?? []).map(i => {
      const a = new Builder();
      addBuilding(a, city.buildings[i], i);
      return { building: i, geometry: a.geometry() };
    });
    return {
      ...s,
      geometry: g.geometry(),
      center: [c.x, -c.y],
      height: b.h,
      annexes
    };
  });

  const [x0, y0, x1, y1] = city.bounds.map(v => v / 10);
  return {
    buildings: bld.geometry(),
    trees: mergePlacements(
      scatterTrees(city.green),
      mergePlacements(
        // woods: trees close together
        scatterTrees(city.woods ?? [], 4.2, 1, 60000),
        // groves: big old trees, close together
        scatterTrees(city.groves ?? [], 6.5, 2, 20000, 1.6)
      )
    ),
    ...roofProps(city, heroIdx),
    markings: laneMarkings(city.lanes ?? []),
    water: layer(city.water, 0.3),
    green: layer(
      [
        ...city.green,
        ...(city.woods ?? []),
        ...(city.groves ?? []),
        ...(city.lawns ?? [])
      ],
      0.6
    ),
    paths: layer(city.paths, 0.8),
    roads: layer(city.roads, 0.95),
    asphalt: asphaltRibbons(city.lanes ?? [], 1.0),
    heroes,
    bounds: {
      cx: (x0 + x1) / 2,
      cz: -(y0 + y1) / 2,
      w: x1 - x0,
      d: y1 - y0
    }
  };
};
