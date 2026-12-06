import * as THREE from "three";
import {
  CityBuilding,
  CityData,
  Placements,
  PolygonRings,
  Ring,
  hash
} from "./cityGeometry";
import { laneLifts, setLift } from "./bridgeLift";

/*
 * Street detail built from the lane centerlines: sidewalks, curbs, zebra crossings and street trees.
 * Everything here works in map meters (x = east, y = north) and writes scene space (x, height, -y).
 * Sidewalks and curbs on lifted bridges carry the lift per vertex (aLift, see bridgeLift.ts).
 */

// Sidewalk band from the road edge (w/2) outwards. People walk at w/2 + 1.5 on y = 0.9.
export const SIDEWALK = 3;
export const SIDEWALK_Y = 0.9;
// between the road paving (0.95) and the asphalt (1.0), so the curb never z-fights the paving
export const CURB_Y = 0.97;
export const CROSSWALK_Y = 1.16;

export const NO_SIDEWALK = new Set(["motorway", "trunk"]);
const CROSSWALK_CLASSES = new Set([
  "minor",
  "tertiary",
  "secondary",
  "primary"
]);
const TREE_CLASSES = new Set(["minor", "tertiary", "secondary"]);
// crossings with these are bridges or tunnels, not junctions
const GRADE_SEPARATED = new Set(["motorway", "trunk"]);

// line ends closer than this are the same node
const NODE_TOL = 1.5;
// a lane passing this close to a node takes part in it
const TOUCH_TOL = 2;
// sidewalk pieces are tested for water at most this far apart
const WATER_STEP = 8;
// road polygons were simplified apart from the lanes: their edge strays up to ~0.7 m from w/2
const TUCK = 0.75;
// lanes whose lift differs more than this (share of the bridge height) are on different levels
const LEVEL_TOL = 0.1;

interface Line {
  c: string;
  half: number;
  // x, y pairs in meters
  xy: Float64Array;
  // distance along the line at each point
  arc: Float64Array;
  // lift at each point (1 = the bridge height)
  lift: Float64Array;
  lifted: boolean;
  n: number;
  len: number;
}

// One street leaving a node: along `line` from distance `at`, forwards (dir 1) or backwards (-1).
export interface Arm {
  line: number;
  at: number;
  dir: number;
  // distance to the next node on the line, or to its end
  len: number;
  // unit direction away from the node
  ux: number;
  uy: number;
}

export interface Node {
  x: number;
  y: number;
  arms: Arm[];
  // widest half road width meeting here
  reach: number;
  motorway: boolean;
  // lift of the streets meeting here (0 on the ground)
  lift: number;
}

export interface StreetNet {
  lines: Line[];
  // nodes with two or more arms; junctions are the ones with three or more
  nodes: Node[];
  junctions: Node[];
  segs: SegIndex;
  water: (x: number, y: number) => boolean;
  road: (x: number, y: number) => boolean;
  building: (x: number, y: number) => boolean;
  nearJunction: (x: number, y: number, pad: number) => boolean;
  // under (or within pad of) a lifted road and its sidewalks
  underBridge: (x: number, y: number, pad: number) => boolean;
}

/* ---------- small spatial helpers ---------- */

const cellKey = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768);

// Buckets items by the grid cells their boxes touch.
class Grid {
  cells = new Map<number, number[]>();
  constructor(public size: number) {}

  add(x0: number, y0: number, x1: number, y1: number, v: number) {
    const s = this.size;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) {
      for (let j = Math.floor(y0 / s); j <= Math.floor(y1 / s); j++) {
        const k = cellKey(i, j);
        const list = this.cells.get(k);
        if (list) list.push(v);
        else this.cells.set(k, [v]);
      }
    }
  }

  // Calls fn for every item in cells touching the box (items can repeat); stops when fn returns true.
  some(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    fn: (v: number) => boolean | void
  ) {
    const s = this.size;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) {
      for (let j = Math.floor(y0 / s); j <= Math.floor(y1 / s); j++) {
        const list = this.cells.get(cellKey(i, j));
        if (!list) continue;
        for (const v of list) if (fn(v)) return true;
      }
    }
    return false;
  }
}

// All lane segments, for "what road is near this point" questions.
class SegIndex {
  line: Int32Array;
  idx: Int32Array;
  grid = new Grid(20);

  constructor(public lines: Line[]) {
    const count = lines.reduce((n, l) => n + Math.max(l.n - 1, 0), 0);
    this.line = new Int32Array(count);
    this.idx = new Int32Array(count);
    let k = 0;
    lines.forEach((l, li) => {
      for (let i = 0; i < l.n - 1; i++, k++) {
        this.line[k] = li;
        this.idx[k] = i;
        const ax = l.xy[2 * i];
        const ay = l.xy[2 * i + 1];
        const bx = l.xy[2 * i + 2];
        const by = l.xy[2 * i + 3];
        this.grid.add(
          Math.min(ax, bx),
          Math.min(ay, by),
          Math.max(ax, bx),
          Math.max(ay, by),
          k
        );
      }
    });
  }

  // Distance from a point to segment k, and the distance along its line and lift of the closest point.
  dist(k: number, x: number, y: number) {
    const l = this.lines[this.line[k]];
    const i = this.idx[k];
    const ax = l.xy[2 * i];
    const ay = l.xy[2 * i + 1];
    const dx = l.xy[2 * i + 2] - ax;
    const dy = l.xy[2 * i + 3] - ay;
    const len2 = dx * dx + dy * dy;
    const t = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / len2, 0), 1);
    return {
      d: Math.hypot(ax + dx * t - x, ay + dy * t - y),
      at: l.arc[i] + Math.sqrt(len2) * t,
      e: l.lift[i] + (l.lift[i + 1] - l.lift[i]) * t
    };
  }

  some(x: number, y: number, r: number, fn: (k: number) => boolean | void) {
    return this.grid.some(x - r, y - r, x + r, y + r, fn);
  }
}

const toLines = (data: CityData): Line[] => {
  const lanes = data.lanes ?? [];
  const lifts = laneLifts(lanes);
  return lanes.map(lane => {
    const e = lifts.get(lane);
    const pts: number[] = [];
    const lift: number[] = [];
    for (let i = 0; i < lane.p.length; i += 2) {
      const x = lane.p[i] / 10;
      const y = lane.p[i + 1] / 10;
      const k = pts.length;
      if (k && Math.hypot(x - pts[k - 2], y - pts[k - 1]) < 0.05) continue;
      pts.push(x, y);
      lift.push(e ? e[i / 2] : 0);
    }
    const n = pts.length / 2;
    const arc = new Float64Array(n);
    for (let i = 1; i < n; i++) {
      arc[i] =
        arc[i - 1] +
        Math.hypot(
          pts[2 * i] - pts[2 * i - 2],
          pts[2 * i + 1] - pts[2 * i - 1]
        );
    }
    return {
      c: lane.c,
      half: lane.w / 2,
      xy: Float64Array.from(pts),
      arc,
      lift: Float64Array.from(lift),
      lifted: lift.some(v => v > 0),
      n,
      len: n ? arc[n - 1] : 0
    };
  });
};

// Position, unit direction and lift at distance s along a line (clamped to its ends).
const pointAt = (l: Line, s: number) => {
  const d = Math.min(Math.max(s, 0), l.len);
  let lo = 0;
  let hi = l.n - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (l.arc[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const ax = l.xy[2 * lo];
  const ay = l.xy[2 * lo + 1];
  const dx = l.xy[2 * lo + 2] - ax;
  const dy = l.xy[2 * lo + 3] - ay;
  const seg = l.arc[lo + 1] - l.arc[lo];
  const u = (d - l.arc[lo]) / seg;
  return {
    x: ax + dx * u,
    y: ay + dy * u,
    tx: dx / seg,
    ty: dy / seg,
    e: l.lift[lo] + (l.lift[lo + 1] - l.lift[lo]) * u
  };
};

// Inside test for polygons as x spans per row of `step` meters (nonzero winding, so holes and overlaps work).
const rowMask = (polys: PolygonRings[], step: number) => {
  // edges (x0, y0, x1, y1, winding)
  const edges: number[] = [];
  let y0 = Infinity;
  let y1 = -Infinity;
  polys.forEach(rings =>
    rings.forEach((r, ri) => {
      const n = r.length / 2;
      if (n < 3) return;
      let area = 0;
      for (let i = 0, j = n - 1; i < n; j = i++)
        area += r[2 * j] * r[2 * i + 1] - r[2 * i] * r[2 * j + 1];
      // outer rings and holes wind opposite ways, whatever their stored direction
      const sign = (ri === 0 ? 1 : -1) * (area >= 0 ? 1 : -1);
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ay = r[2 * j + 1] / 10;
        const by = r[2 * i + 1] / 10;
        y0 = Math.min(y0, by);
        y1 = Math.max(y1, by);
        if (ay !== by)
          edges.push(
            r[2 * j] / 10,
            ay,
            r[2 * i] / 10,
            by,
            (by > ay ? 1 : -1) * sign
          );
      }
    })
  );
  if (!(y1 > y0)) return () => false;
  const rows = Math.ceil((y1 - y0) / step) + 1;
  // each edge crosses the middle lines of rows lo..hi-1
  const count = edges.length / 5;
  const lo = new Int32Array(count);
  const hi = new Int32Array(count);
  const start = new Int32Array(rows + 1);
  for (let e = 0; e < count; e++) {
    const a = edges[5 * e + 1];
    const b = edges[5 * e + 3];
    lo[e] = Math.max(Math.ceil((Math.min(a, b) - y0) / step - 0.5), 0);
    hi[e] = Math.min(Math.ceil((Math.max(a, b) - y0) / step - 0.5), rows);
    for (let row = lo[e]; row < hi[e]; row++) start[row + 1]++;
  }
  for (let row = 0; row < rows; row++) start[row + 1] += start[row];
  // crossings packed as sortable numbers: x in 1/256 m, the winding in the low bits
  const keys = new Float64Array(start[rows]);
  const fill = start.slice(0, rows);
  for (let e = 0; e < count; e++) {
    const ax = edges[5 * e];
    const ay = edges[5 * e + 1];
    const k = (edges[5 * e + 2] - ax) / (edges[5 * e + 3] - ay);
    const w = edges[5 * e + 4] + 1;
    for (let row = lo[e]; row < hi[e]; row++) {
      const x = ax + (y0 + (row + 0.5) * step - ay) * k;
      keys[fill[row]++] = Math.round((x + 1e5) * 256) * 4 + w;
    }
  }
  // inside spans per row
  const spans: number[] = [];
  const first = new Int32Array(rows + 1);
  for (let row = 0; row < rows; row++) {
    first[row] = spans.length;
    const list = keys.subarray(start[row], start[row + 1]).sort();
    let wind = 0;
    for (let i = 0; i < list.length; i++) {
      const before = wind;
      wind += (list[i] % 4) - 1;
      if (!before !== !wind) spans.push(Math.floor(list[i] / 4) / 256 - 1e5);
    }
    // a broken ring can leave a span open
    if (spans.length % 2) spans.push(Infinity);
  }
  first[rows] = spans.length;
  return (x: number, y: number) => {
    const row = Math.floor((y - y0) / step);
    if (row < 0 || row >= rows) return false;
    let a = first[row] / 2;
    let b = first[row + 1] / 2 - 1;
    let hit = -1;
    while (a <= b) {
      const mid = (a + b) >> 1;
      if (spans[2 * mid] <= x) {
        hit = mid;
        a = mid + 1;
      } else b = mid - 1;
    }
    return hit >= 0 && x <= spans[2 * hit + 1];
  };
};

// Point in a flat ring, both in decimeters.
const inRing = (x: number, y: number, r: Ring) => {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ay = r[i + 1];
    const by = r[j + 1];
    if (ay > y !== by > y && x < ((r[j] - r[i]) * (y - ay)) / (by - ay) + r[i])
      inside = !inside;
  }
  return inside;
};

// Inside-a-building test: grid of footprint boxes, then point in polygon.
const buildingMask = (buildings: CityBuilding[]) => {
  const grid = new Grid(25);
  const box = new Float64Array(buildings.length * 4);
  buildings.forEach((b, i) => {
    const r = b.r[0];
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < r.length; k += 2) {
      x0 = Math.min(x0, r[k]);
      x1 = Math.max(x1, r[k]);
      y0 = Math.min(y0, r[k + 1]);
      y1 = Math.max(y1, r[k + 1]);
    }
    box.set([x0, y0, x1, y1], i * 4);
    grid.add(x0 / 10, y0 / 10, x1 / 10, y1 / 10, i);
  });
  return (x: number, y: number) => {
    const X = x * 10;
    const Y = y * 10;
    return grid.some(x, y, x, y, i => {
      const o = i * 4;
      if (X < box[o] || Y < box[o + 1] || X > box[o + 2] || Y > box[o + 3])
        return false;
      const r = buildings[i].r;
      if (!inRing(X, Y, r[0])) return false;
      for (let h = 1; h < r.length; h++) if (inRing(X, Y, r[h])) return false;
      return true;
    });
  };
};

/* ---------- street network: nodes, junctions, arms ---------- */

// Crossing point of segments ab and cd, strictly inside both.
const crossing = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
) => {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return null;
  return [ax + rx * t, ay + ry * t];
};

/*
 * Finds where streets meet. Candidates are line ends, inner vertices that touch another lane
 * (shared nodes) and mid-segment crossings of ordinary streets (shared nodes lost to simplification).
 * Candidates within NODE_TOL merge; every lane passing within TOUCH_TOL then adds its arms.
 * Lanes on different levels (a lifted bridge over a street) never meet.
 */
export const analyzeStreets = (data: CityData): StreetNet => {
  const lines = toLines(data);
  const segs = new SegIndex(lines);

  const cand: number[] = [];
  lines.forEach((l, li) => {
    if (l.n < 2) return;
    cand.push(l.xy[0], l.xy[1], l.xy[2 * l.n - 2], l.xy[2 * l.n - 1]);
    for (let i = 1; i < l.n - 1; i++) {
      const x = l.xy[2 * i];
      const y = l.xy[2 * i + 1];
      const shared = segs.some(x, y, NODE_TOL, k => {
        if (segs.line[k] === li) return false;
        const h = segs.dist(k, x, y);
        return h.d < NODE_TOL && Math.abs(h.e - l.lift[i]) <= LEVEL_TOL;
      });
      if (shared) cand.push(x, y);
    }
  });
  const cell = segs.grid.size;
  segs.grid.cells.forEach((list, key) => {
    for (let a = 0; a < list.length; a++) {
      const la = segs.line[list[a]];
      if (GRADE_SEPARATED.has(lines[la].c)) continue;
      for (let b = a + 1; b < list.length; b++) {
        const lb = segs.line[list[b]];
        if (lb === la || GRADE_SEPARATED.has(lines[lb].c)) continue;
        const A = lines[la];
        const B = lines[lb];
        const i = segs.idx[list[a]];
        const j = segs.idx[list[b]];
        const p = crossing(
          A.xy[2 * i],
          A.xy[2 * i + 1],
          A.xy[2 * i + 2],
          A.xy[2 * i + 3],
          B.xy[2 * j],
          B.xy[2 * j + 1],
          B.xy[2 * j + 2],
          B.xy[2 * j + 3]
        );
        // count each crossing once, in the cell that holds it
        if (
          p &&
          cellKey(Math.floor(p[0] / cell), Math.floor(p[1] / cell)) === key &&
          Math.abs(
            segs.dist(list[a], p[0], p[1]).e - segs.dist(list[b], p[0], p[1]).e
          ) <= LEVEL_TOL
        )
          cand.push(p[0], p[1]);
      }
    }
  });

  // merge candidates closer than NODE_TOL (running mean)
  const sums: number[] = [];
  const mergeGrid = new Grid(NODE_TOL);
  for (let c = 0; c < cand.length; c += 2) {
    const x = cand[c];
    const y = cand[c + 1];
    let best = -1;
    let bestD = NODE_TOL;
    mergeGrid.some(
      x - NODE_TOL,
      y - NODE_TOL,
      x + NODE_TOL,
      y + NODE_TOL,
      m => {
        const d = Math.hypot(
          sums[3 * m] / sums[3 * m + 2] - x,
          sums[3 * m + 1] / sums[3 * m + 2] - y
        );
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
    );
    if (best >= 0) {
      sums[3 * best] += x;
      sums[3 * best + 1] += y;
      sums[3 * best + 2] += 1;
    } else {
      const m = sums.length / 3;
      sums.push(x, y, 1);
      mergeGrid.add(x, y, x, y, m);
    }
  }

  // arms of every merged node
  const nodes: Node[] = [];
  const stops: number[][] = lines.map(() => []);
  for (let m = 0; m < sums.length / 3; m++) {
    const x = sums[3 * m] / sums[3 * m + 2];
    const y = sums[3 * m + 1] / sums[3 * m + 2];
    const closest = new Map<number, { d: number; at: number }>();
    segs.some(x, y, TOUCH_TOL, k => {
      const h = segs.dist(k, x, y);
      if (h.d > TOUCH_TOL) return;
      const li = segs.line[k];
      const prev = closest.get(li);
      if (!prev || h.d < prev.d) closest.set(li, h);
    });
    const arms: Omit<Arm, "len" | "ux" | "uy">[] = [];
    closest.forEach(({ at }, li) => {
      const l = lines[li];
      const end = Math.min(TOUCH_TOL + 0.5, l.len / 2);
      const start = Math.hypot(l.xy[0] - x, l.xy[1] - y) <= TOUCH_TOL;
      const finish =
        Math.hypot(l.xy[2 * l.n - 2] - x, l.xy[2 * l.n - 1] - y) <= TOUCH_TOL;
      if (start || finish) {
        // closed loops can start and end here
        if (start) arms.push({ line: li, at: 0, dir: 1 });
        if (finish) arms.push({ line: li, at: l.len, dir: -1 });
      } else if (at <= end) arms.push({ line: li, at: 0, dir: 1 });
      else if (at >= l.len - end) arms.push({ line: li, at: l.len, dir: -1 });
      else {
        arms.push({ line: li, at, dir: 1 });
        arms.push({ line: li, at, dir: -1 });
      }
    });
    if (arms.length < 2) continue;
    // one node per level: a street passing under a bridge doesn't meet it
    const levels = arms
      .map(a => ({ ...a, e: pointAt(lines[a.line], a.at).e }))
      .sort((p, q) => p.e - q.e);
    let from = 0;
    for (let k = 1; k <= levels.length; k++) {
      if (k < levels.length && levels[k].e - levels[k - 1].e <= LEVEL_TOL)
        continue;
      const group = levels.slice(from, k);
      from = k;
      if (group.length < 2) continue;
      // a single line passing through is no node
      if (
        group.length === 2 &&
        group[0].line === group[1].line &&
        group[0].at === group[1].at
      )
        continue;
      group.forEach(a => stops[a.line].push(a.at));
      nodes.push({
        x,
        y,
        arms: group.map(({ line, at, dir }) => ({
          line,
          at,
          dir,
          len: 0,
          ux: 0,
          uy: 0
        })),
        reach: Math.max(...group.map(a => lines[a.line].half)),
        motorway: group.some(a => lines[a.line].c === "motorway"),
        lift: Math.max(...group.map(a => a.e))
      });
    }
  }

  // arm lengths (to the next node on the same line) and directions
  stops.forEach(s => s.sort((a, b) => a - b));
  nodes.forEach(node =>
    node.arms.forEach(a => {
      const l = lines[a.line];
      const s = stops[a.line];
      if (a.dir > 0) {
        const next = s.find(v => v > a.at + 0.5);
        a.len = (next ?? l.len) - a.at;
      } else {
        let prev = 0;
        s.forEach(v => {
          if (v < a.at - 0.5) prev = v;
        });
        a.len = a.at - prev;
      }
      // direction from the node to a point a few meters out
      const p = pointAt(l, a.at + a.dir * Math.min(8, a.len));
      const dx = p.x - node.x;
      const dy = p.y - node.y;
      const d = Math.hypot(dx, dy);
      const t = pointAt(l, a.at);
      a.ux = d > 0.5 ? dx / d : t.tx * a.dir;
      a.uy = d > 0.5 ? dy / d : t.ty * a.dir;
    })
  );

  const junctions = nodes.filter(n => n.arms.length >= 3);
  const jGrid = new Grid(32);
  junctions.forEach((j, i) => jGrid.add(j.x, j.y, j.x, j.y, i));
  const maxReach = Math.max(0, ...junctions.map(j => j.reach));

  return {
    lines,
    nodes,
    junctions,
    segs,
    water: rowMask(data.water, 1),
    // coarser rows: only used to keep tree trunks off the asphalt
    road: rowMask(data.roads, 2),
    building: buildingMask(data.buildings),
    nearJunction: (x, y, pad) => {
      const r = maxReach + pad;
      return jGrid.some(x - r, y - r, x + r, y + r, i => {
        const j = junctions[i];
        return Math.hypot(j.x - x, j.y - y) < j.reach + pad;
      });
    },
    underBridge: (x, y, pad) =>
      segs.some(x, y, 8 + SIDEWALK + pad, k => {
        const l = lines[segs.line[k]];
        if (!l.lifted) return false;
        const h = segs.dist(k, x, y);
        return h.e > 0.02 && h.d < l.half + sidewalkOf(l.c) + pad;
      })
  };
};

// How far the sidewalk reaches past the road edge on a street of class c.
export const sidewalkOf = (c: string) => (NO_SIDEWALK.has(c) ? 0 : SIDEWALK);

// One street analysis per data set, shared by the street detail and the bridges.
const nets = new WeakMap<CityData, StreetNet>();
export const streetNet = (data: CityData) => {
  let net = nets.get(data);
  if (!net) {
    net = analyzeStreets(data);
    nets.set(data, net);
  }
  return net;
};

/* ---------- flat geometry ---------- */

// Upward-facing triangles from map points, written to scene space at one height, with a lift per corner.
class Flat {
  pos: number[] = [];
  lift: number[] = [];
  // lift of the corners when a call gives none
  e = 0;
  constructor(public y: number) {}

  tri(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    ea = this.e,
    eb = this.e,
    ec = this.e
  ) {
    const y = this.y;
    // counter-clockwise on the map faces up in the scene
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) >= 0) {
      this.pos.push(ax, y, -ay, bx, y, -by, cx, y, -cy);
      this.lift.push(ea, eb, ec);
    } else {
      this.pos.push(ax, y, -ay, cx, y, -cy, bx, y, -by);
      this.lift.push(ea, ec, eb);
    }
  }

  // Corners in order around the quad.
  quad(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    dx: number,
    dy: number,
    ea = this.e,
    eb = this.e,
    ec = this.e,
    ed = this.e
  ) {
    this.tri(ax, ay, bx, by, cx, cy, ea, eb, ec);
    this.tri(ax, ay, cx, cy, dx, dy, ea, ec, ed);
  }

  // Ring sector around (x, y) between radii r0 and r1, from angle a0 turning by da.
  sector(x: number, y: number, r0: number, r1: number, a0: number, da: number) {
    const steps = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 8)));
    for (let s = 0; s < steps; s++) {
      const p = a0 + (da * s) / steps;
      const q = a0 + (da * (s + 1)) / steps;
      const pc = Math.cos(p);
      const ps = Math.sin(p);
      const qc = Math.cos(q);
      const qs = Math.sin(q);
      this.quad(
        x + pc * r0,
        y + ps * r0,
        x + pc * r1,
        y + ps * r1,
        x + qc * r1,
        y + qs * r1,
        x + qc * r0,
        y + qs * r0
      );
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(this.pos);
    const nrm = new Float32Array(pos.length);
    for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    setLift(g, this.lift);
    g.computeBoundingSphere();
    return g;
  }
}

/*
 * A band along both sides of every street, `width` meters out from the road edge: the sidewalk
 * (3) or the curb line (curb width). It starts TUCK under the asphalt so it always meets the real
 * road edge. Pieces over water are left out, except on lifted bridges. Bends get mitre joins on
 * their outer side (round when very sharp); where separate lines meet, outer corners between arms
 * get round sectors.
 */
export const buildBand = (net: StreetNet, width: number, y: number) => {
  const inner = -TUCK;
  const outer = width;
  const out = new Flat(y);
  // lifted pieces belong to the bridge, so they stay even over water
  const dry = (x: number, yy: number, e: number) => e > 0 || !net.water(x, yy);

  // outer-side join at a bend in point (x, y) lifted by e, from direction t1 into t2
  const join = (
    x: number,
    yy: number,
    e: number,
    t1x: number,
    t1y: number,
    t2x: number,
    t2y: number,
    half: number
  ) => {
    const cross = t1x * t2y - t1y * t2x;
    const dot = t1x * t2x + t1y * t2y;
    if (Math.abs(cross) < 0.004 && dot > 0) return;
    const r0 = half + inner;
    const r1 = half + outer;
    const rm = half + SIDEWALK / 2;
    // the gap opens on the right of a left turn
    const side = cross > 0 ? -1 : 1;
    const n1x = -t1y * side;
    const n1y = t1x * side;
    const n2x = -t2y * side;
    const n2y = t2x * side;
    let mx = n1x + n2x;
    let my = n1y + n2y;
    const ml = Math.hypot(mx, my);
    if (ml > 1e-6) {
      mx /= ml;
      my /= ml;
    }
    const k = ml > 1e-6 ? 1 / (mx * n1x + my * n1y) : Infinity;
    if (!dry(x + mx * rm, yy + my * rm, e)) return;
    out.e = e;
    if (k <= 2.5) {
      out.quad(
        x + n1x * r0,
        yy + n1y * r0,
        x + n1x * r1,
        yy + n1y * r1,
        x + mx * r1 * k,
        yy + my * r1 * k,
        x + mx * r0 * k,
        yy + my * r0 * k
      );
      out.quad(
        x + mx * r0 * k,
        yy + my * r0 * k,
        x + mx * r1 * k,
        yy + my * r1 * k,
        x + n2x * r1,
        yy + n2y * r1,
        x + n2x * r0,
        yy + n2y * r0
      );
    } else {
      out.sector(x, yy, r0, r1, Math.atan2(n1y, n1x), Math.atan2(cross, dot));
    }
  };

  net.lines.forEach(l => {
    if (NO_SIDEWALK.has(l.c) || l.n < 2) return;
    const { xy, n, half, lift } = l;
    const r0 = half + inner;
    const r1 = half + outer;
    const rm = half + SIDEWALK / 2;
    for (const side of [1, -1]) {
      for (let i = 0; i < n - 1; i++) {
        const ax = xy[2 * i];
        const ay = xy[2 * i + 1];
        const len = l.arc[i + 1] - l.arc[i];
        const tx = (xy[2 * i + 2] - ax) / len;
        const ty = (xy[2 * i + 3] - ay) / len;
        const nx = -ty * side;
        const ny = tx * side;
        // lift at distance d along this segment
        const e0 = lift[i];
        const de = (lift[i + 1] - e0) / len;
        const pieces = Math.max(1, Math.ceil(len / WATER_STEP));
        let run = -1;
        for (let k = 0; k <= pieces; k++) {
          const d = (len * (k + 0.5)) / pieces;
          const ok =
            k < pieces &&
            dry(ax + tx * d + nx * rm, ay + ty * d + ny * rm, e0 + de * d);
          if (ok && run < 0) run = k;
          if (!ok && run >= 0) {
            const d0 = (len * run) / pieces;
            const d1 = (len * k) / pieces;
            const f0 = e0 + de * d0;
            const f1 = e0 + de * d1;
            out.quad(
              ax + tx * d0 + nx * r0,
              ay + ty * d0 + ny * r0,
              ax + tx * d1 + nx * r0,
              ay + ty * d1 + ny * r0,
              ax + tx * d1 + nx * r1,
              ay + ty * d1 + ny * r1,
              ax + tx * d0 + nx * r1,
              ay + ty * d0 + ny * r1,
              f0,
              f1,
              f1,
              f0
            );
            run = -1;
          }
        }
      }
    }
    // joins at inner vertices (and at the start of closed loops)
    const closed =
      n > 3 && Math.hypot(xy[0] - xy[2 * n - 2], xy[1] - xy[2 * n - 1]) < 0.05;
    for (let i = closed ? 0 : 1; i < n - 1; i++) {
      const p = i === 0 ? n - 2 : i - 1;
      const l1 = l.arc[p + 1] - l.arc[p];
      const l2 = l.arc[i + 1] - l.arc[i];
      join(
        xy[2 * i],
        xy[2 * i + 1],
        lift[i],
        (xy[2 * p + 2] - xy[2 * p]) / l1,
        (xy[2 * p + 3] - xy[2 * p + 1]) / l1,
        (xy[2 * i + 2] - xy[2 * i]) / l2,
        (xy[2 * i + 3] - xy[2 * i + 1]) / l2,
        half
      );
    }
  });

  // outer corners between neighboring arms where separate lines meet
  net.nodes.forEach(node => {
    const arms = node.arms
      .filter(a => !NO_SIDEWALK.has(net.lines[a.line].c))
      .map(a => ({ a, ang: Math.atan2(a.uy, a.ux) }))
      .sort((p, q) => p.ang - q.ang);
    if (arms.length < 2) return;
    arms.forEach((p, i) => {
      const q = arms[(i + 1) % arms.length];
      // the same line passing through is handled by its own joins
      if (p.a.line === q.a.line && p.a.at === q.a.at) return;
      let gap = q.ang - p.ang;
      if (gap <= 0) gap += Math.PI * 2;
      if (gap <= Math.PI + 0.01) return;
      const half = Math.max(net.lines[p.a.line].half, net.lines[q.a.line].half);
      const a0 = p.ang + Math.PI / 2;
      const da = gap - Math.PI;
      const am = a0 + da / 2;
      const rm = half + SIDEWALK / 2;
      const e = node.lift;
      if (!dry(node.x + Math.cos(am) * rm, node.y + Math.sin(am) * rm, e))
        return;
      out.e = e;
      out.sector(node.x, node.y, half + inner, half + outer, a0, da);
    });
  });

  return out.geometry();
};

/*
 * Zebra crossings across every ordinary street arm at a junction, just past the edge of the
 * street(s) it meets so they line up with that street's sidewalk. Stripes run along the street.
 * None on lifted bridges.
 */
export const buildCrosswalks = (net: StreetNet, depth: number) => {
  const out = new Flat(CROSSWALK_Y);
  const stripe = 0.5;
  const gap = 0.6;
  const clearance = 0.5;
  net.junctions.forEach(j => {
    if (j.motorway || j.lift > 0) return;
    j.arms.forEach(a => {
      const l = net.lines[a.line];
      if (!CROSSWALK_CLASSES.has(l.c)) return;
      // how far out this arm clears the other streets, given the angle between them
      let clear = 0;
      j.arms.forEach(b => {
        if (b === a) return;
        const cos = a.ux * b.ux + a.uy * b.uy;
        // nearly straight on: the same street continuing
        if (cos < -0.87) return;
        const sin = Math.sqrt(Math.max(1 - cos * cos, 0));
        const need =
          (net.lines[b.line].half + l.half * Math.abs(cos)) /
          Math.max(sin, 0.34);
        clear = Math.max(clear, need);
      });
      if (!clear) return;
      const s = Math.min(clear, 30) + clearance + depth / 2;
      // leave room for the crossing at the other end of the block
      if (s + depth / 2 > a.len / 2) return;
      const p = pointAt(l, a.at + a.dir * s);
      if (p.e > 0) return;
      const nx = -p.ty;
      const ny = p.tx;
      // odd count so the middle stripe covers the center dashes
      let count = Math.floor((l.half * 2 - 1 + gap) / (stripe + gap));
      if (count % 2 === 0) count--;
      for (let k = 0; k < count; k++) {
        const off = (k - (count - 1) / 2) * (stripe + gap);
        const cx = p.x + nx * off;
        const cy = p.y + ny * off;
        const ax = p.tx * (depth / 2);
        const ay = p.ty * (depth / 2);
        const bx = nx * (stripe / 2);
        const by = ny * (stripe / 2);
        out.quad(
          cx - ax - bx,
          cy - ay - by,
          cx + ax - bx,
          cy + ay - by,
          cx + ax + bx,
          cy + ay + by,
          cx - ax + bx,
          cy - ay + by
        );
      }
    });
  });
  return out.geometry();
};

/*
 * Rows of street trees on the outer part of the sidewalk (w/2 + 2.5) along ordinary streets,
 * every `spacing` meters with some jitter. Spots in buildings, water, other roads, near
 * junctions, on lifted bridges or under them are skipped. Placements are shuffled so "amount"
 * thins the rows evenly.
 */
export const buildStreetTrees = (
  net: StreetNet,
  spacing: number,
  // only where this says yes (map meters), if given
  keep?: (x: number, y: number) => boolean
): Placements => {
  const offset = 2.5;
  // free space wanted between the trunk and a building wall behind it
  const wall = 1.2;
  const minGap = spacing * 0.55;
  const placed = new Grid(minGap);
  const pts: number[] = [];
  const crowded = (x: number, y: number) =>
    placed.some(
      x - minGap,
      y - minGap,
      x + minGap,
      y + minGap,
      i => Math.hypot(pts[2 * i] - x, pts[2 * i + 1] - y) < minGap
    );
  // the trunk and a meter around it must be off the asphalt
  const onRoad = (x: number, y: number) =>
    net.road(x, y) ||
    net.road(x + 1, y) ||
    net.road(x - 1, y) ||
    net.road(x, y + 1) ||
    net.road(x, y - 1);

  net.lines.forEach((l, li) => {
    if (!TREE_CLASSES.has(l.c) || l.n < 2) return;
    const r = l.half + offset;
    let n = 0;
    for (let d = hash(li, 3) * spacing; d < l.len; d += spacing, n++) {
      for (const side of [1, -1]) {
        const at =
          d + (hash(li * 977 + n, side > 0 ? 5 : 6) - 0.5) * spacing * 0.3;
        if (at < 0 || at > l.len) continue;
        const p = pointAt(l, at);
        if (p.e > 0) continue;
        const nx = -p.ty * side;
        const ny = p.tx * side;
        const x = p.x + nx * r;
        const y = p.y + ny * r;
        if (keep && !keep(x, y)) continue;
        if (net.nearJunction(x, y, SIDEWALK + 5)) continue;
        // the canopy would poke through the deck
        if (net.underBridge(x, y, 2.5)) continue;
        if (net.water(x, y)) continue;
        if (net.building(x, y) || net.building(x + nx * wall, y + ny * wall))
          continue;
        if (onRoad(x, y) || crowded(x, y)) continue;
        placed.add(x, y, x, y, pts.length / 2);
        pts.push(x, y);
      }
    }
  });

  const count = pts.length / 2;
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const k = Math.floor(hash(i, 41) * (i + 1));
    [order[i], order[k]] = [order[k], order[i]];
  }
  const data = new Float32Array(count * 7);
  order.forEach((i, o) => {
    const s = 0.85 + hash(i, 43) * 0.3;
    data.set(
      [
        pts[2 * i],
        SIDEWALK_Y,
        -pts[2 * i + 1],
        s,
        s,
        s,
        hash(i, 47) * Math.PI * 2
      ],
      o * 7
    );
  });
  return { data, count };
};

/*
 * The street detail at the Streets folder's default settings, made with the rest of the city in
 * the build worker (cityWorker.ts) so the page doesn't spend its first moments on it. Streets.tsx
 * uses these while its settings are the defaults and builds its own as soon as one changes.
 */
export const STREET_DEFAULTS = {
  curbWidth: 0.35,
  crosswalkLength: 3,
  treeSpacing: 14,
  // street trees only within this far of a workplace, unless everywhere
  treeRadius: 300,
  treesEverywhere: false,
  // street lamps at night (Night.tsx): one every this many meters, both sides of the street
  lampSpacing: 34
};
export interface StreetBake {
  sidewalks: THREE.BufferGeometry;
  curbs: THREE.BufferGeometry;
  crosswalks: THREE.BufferGeometry;
  trees: Placements;
  // the street lamps' spots (shown at night only)
  lamps: Placements;
}
// Is (x, y) within r of one of the centers (map meters)?
export const nearAny =
  (centers: number[][], r: number) => (x: number, y: number) =>
    centers.some(([cx, cy]) => Math.hypot(x - cx, y - cy) < r);
export const bakeStreets = (
  data: CityData,
  centers: number[][]
): StreetBake => {
  const D = STREET_DEFAULTS;
  const net = streetNet(data);
  return {
    sidewalks: buildBand(net, SIDEWALK, SIDEWALK_Y),
    curbs: buildBand(net, D.curbWidth, CURB_Y),
    crosswalks: buildCrosswalks(net, D.crosswalkLength),
    trees: buildStreetTrees(
      net,
      D.treeSpacing,
      D.treesEverywhere ? undefined : nearAny(centers, D.treeRadius)
    ),
    // lamps stand where a street tree would, everywhere, further apart
    lamps: buildStreetTrees(net, D.lampSpacing)
  };
};
