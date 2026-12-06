import type { CityData } from "./cityGeometry";
import { laneLifts } from "./bridgeLift";

/*
 * Paths for the moving life in the city: cars on lanes, people on walks and sidewalks.
 * Pure data, no three.js. Map meters: x = east, y = north (the scene's z is -y).
 * Paths over lifted bridges carry the lift per vertex (1 = the bridge height, see bridgeLift.ts).
 */

// Lane classes; anything unknown counts as minor.
const CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary"];
const MINOR = 5;
export const WALK = 6;
export const SIDEWALK = 7;

// How much busier a meter of each lane class is than a minor road.
const CAR_WEIGHT = [3, 2.6, 2.2, 1.7, 1.3, 1];
// Car speed range per lane class, m/s.
const CAR_SPEED_MIN = [12, 12, 11, 10, 9, 8];
const CAR_SPEED_SPAN = 2;
// People walk at about this speed, m/s.
const WALK_SPEED = 1.3;

// Line ends closer than this are joined, m.
const JOIN = 1.5;
// Corners sharper than this (about 140°) turn by blending instead of a mitered corner.
const SHARP = -0.766;
// Sidewalk people only keep going when the street runs on within about 35°.
const STRAIGHT = 0.82;
// Chance to keep to the same road class when it is on offer.
const SAME_CLASS = 0.75;

// Line ends on different levels (a bridge over a street) never join.
const LEVEL_TOL = 0.1;

const TAU = Math.PI * 2;
const wrap = (a: number) => a - TAU * Math.round(a / TAU);

interface Line {
  pts: number[];
  // lift per point, when the line runs over a lifted bridge
  lift?: Float32Array;
  off: number;
  y: number;
  cls: number;
  weight: number;
}

export interface PathNet {
  n: number;
  // per path: first vertex index (n + 1 entries)
  first: Int32Array;
  // per vertex: position, lift and the miter vector (right of the forward direction)
  vx: Float32Array;
  vy: Float32Array;
  lift: Float32Array;
  mx: Float32Array;
  my: Float32Array;
  // distance from the path start
  cum: Float64Array;
  // per segment, stored at its first vertex: unit direction, angle, length, 1 / length
  ux: Float32Array;
  uy: Float32Array;
  ang: Float32Array;
  seg: Float32Array;
  inv: Float32Array;
  // per path: length, lateral offset, surface height, class
  len: Float32Array;
  off: Float32Array;
  y: Float32Array;
  cls: Uint8Array;
  // per path end (2p = start, 2p + 1 = end): range into the link lists
  links: Int32Array;
  linkPath: Int32Array;
  linkVert: Int32Array;
  linkDir: Int8Array;
  // cumulative placement weight per path
  pick: Float64Array;
}

const group = (cls: number) => (cls < WALK ? 0 : cls);

// loner: lines with no link at either end and shorter than this (m) get nobody placed on them
const buildNet = (lines: Line[], loner = 0): PathNet => {
  const xs: number[] = [];
  const ys: number[] = [];
  const es: number[] = [];
  const first: number[] = [0];
  const kept: Line[] = [];
  for (const l of lines) {
    const from = xs.length;
    let px = Infinity;
    let py = Infinity;
    let len = 0;
    for (let i = 0; i + 1 < l.pts.length; i += 2) {
      const x = l.pts[i] / 10;
      const y = l.pts[i + 1] / 10;
      const step = Math.hypot(x - px, y - py);
      if (step < 0.05) continue;
      if (xs.length > from) len += step;
      xs.push(x);
      ys.push(y);
      es.push(l.lift ? l.lift[i / 2] : 0);
      px = x;
      py = y;
    }
    if (xs.length - from < 2 || len < 1) {
      xs.length = from;
      ys.length = from;
      es.length = from;
      continue;
    }
    first.push(xs.length);
    kept.push(l);
  }
  const n = kept.length;
  const nv = xs.length;
  const vx = new Float32Array(xs);
  const vy = new Float32Array(ys);
  const lift = new Float32Array(es);
  const mx = new Float32Array(nv);
  const my = new Float32Array(nv);
  const cum = new Float64Array(nv);
  const ux = new Float32Array(nv);
  const uy = new Float32Array(nv);
  const ang = new Float32Array(nv);
  const seg = new Float32Array(nv);
  const inv = new Float32Array(nv);
  const len = new Float32Array(n);
  const off = new Float32Array(n);
  const y = new Float32Array(n);
  const cls = new Uint8Array(n);
  const pick = new Float64Array(n);
  let total = 0;
  for (let p = 0; p < n; p++) {
    const f = first[p];
    const l = first[p + 1] - 1;
    for (let i = f; i < l; i++) {
      const dx = xs[i + 1] - xs[i];
      const dy = ys[i + 1] - ys[i];
      const s = Math.hypot(dx, dy);
      ux[i] = dx / s;
      uy[i] = dy / s;
      ang[i] = Math.atan2(dy, dx);
      seg[i] = s;
      inv[i] = 1 / s;
      cum[i + 1] = cum[i] + s;
    }
    // the last vertex repeats the last segment's direction
    ux[l] = ux[l - 1];
    uy[l] = uy[l - 1];
    ang[l] = ang[l - 1];
    // miters: offset vertices sit on both neighbouring offset lines
    for (let i = f; i <= l; i++) {
      const a = i > f ? i - 1 : i;
      const b = i < l ? i : i - 1;
      const n0x = uy[a];
      const n0y = -ux[a];
      const n1x = uy[b];
      const n1y = -ux[b];
      const k = 1 / Math.max(1 + n0x * n1x + n0y * n1y, 0.3);
      mx[i] = (n0x + n1x) * k;
      my[i] = (n0y + n1y) * k;
    }
    const k = kept[p];
    len[p] = cum[l];
    off[p] = k.off;
    y[p] = k.y;
    cls[p] = k.cls;
    total += cum[l] * k.weight;
    pick[p] = total;
  }

  // Join line ends to the other lines of the same kind that touch them.
  const grid = new Map<number, number[]>();
  const cell = (x: number, y: number) =>
    Math.floor(x / JOIN + 20000) * 40000 + Math.floor(y / JOIN + 20000);
  const owner = new Int32Array(nv);
  for (let p = 0; p < n; p++) {
    for (let i = first[p]; i < first[p + 1]; i++) {
      owner[i] = p;
      const key = cell(vx[i], vy[i]);
      const list = grid.get(key);
      if (list) list.push(i);
      else grid.set(key, [i]);
    }
  }
  const links = new Int32Array(2 * n + 1);
  const lp: number[] = [];
  const lv: number[] = [];
  const ld: number[] = [];
  const best = new Map<number, number>();
  for (let p = 0; p < n; p++) {
    for (let e = 0; e < 2; e++) {
      links[2 * p + e] = lp.length;
      const v = e ? first[p + 1] - 1 : first[p];
      const cx = Math.floor(vx[v] / JOIN + 20000);
      const cy = Math.floor(vy[v] / JOIN + 20000);
      best.clear();
      for (let ix = cx - 1; ix <= cx + 1; ix++) {
        for (let iy = cy - 1; iy <= cy + 1; iy++) {
          const list = grid.get(ix * 40000 + iy);
          if (!list) continue;
          for (const w of list) {
            const q = owner[w];
            if (q === p || group(cls[q]) !== group(cls[p])) continue;
            const dist = Math.hypot(vx[w] - vx[v], vy[w] - vy[v]);
            if (dist > JOIN || Math.abs(lift[w] - lift[v]) > LEVEL_TOL)
              continue;
            const prev = best.get(q);
            if (
              prev === undefined ||
              dist < Math.hypot(vx[prev] - vx[v], vy[prev] - vy[v])
            )
              best.set(q, w);
          }
        }
      }
      best.forEach((w, q) => {
        // enter at the start going forward, at the end going back, mid-line either way
        if (w < first[q + 1] - 1) {
          lp.push(q);
          lv.push(w);
          ld.push(1);
        }
        if (w > first[q]) {
          lp.push(q);
          lv.push(w);
          ld.push(-1);
        }
      });
    }
  }
  links[2 * n] = lp.length;

  // Short pieces joined to nothing at either end (a scrap of footway between two others, cut off
  // by a level change or the map's edge): anyone there would only pace up and down it, so nobody
  // is placed there.
  if (loner > 0) {
    let sum = 0;
    for (let p = 0; p < n; p++) {
      const alone =
        links[2 * p + 1] === links[2 * p] &&
        links[2 * p + 2] === links[2 * p + 1] &&
        len[p] < loner;
      sum += alone ? 0 : len[p] * kept[p].weight;
      pick[p] = sum;
    }
  }

  return {
    n,
    first: new Int32Array(first),
    vx,
    vy,
    lift,
    mx,
    my,
    cum,
    ux,
    uy,
    ang,
    seg,
    inv,
    len,
    off,
    y,
    cls,
    links,
    linkPath: new Int32Array(lp),
    linkVert: new Int32Array(lv),
    linkDir: new Int8Array(ld),
    pick
  };
};

const laneClass = (c: string) => {
  const i = CLASSES.indexOf(c);
  return i < 0 ? MINOR : i;
};

// Car lanes: drive on the right, about a quarter of the road width off the centerline.
export const laneNet = (data: CityData): PathNet =>
  buildNet(
    (data.lanes ?? [])
      .filter(l => l.c !== "service")
      .map(l => {
        const cls = laneClass(l.c);
        return {
          pts: l.p,
          lift: laneLifts(data.lanes ?? []).get(l),
          off: l.w / 4,
          y: 1.0,
          cls,
          weight: CAR_WEIGHT[cls]
        };
      })
  );

// Isolated footway scraps shorter than this (m) get no people (buildNet).
const LONER = 120;

// Footways at their centerline, plus sidewalks on both sides of minor and tertiary roads.
export const peopleNet = (data: CityData): PathNet =>
  buildNet(
    [
      ...(data.walks ?? []).map((pts, i) => ({
        pts,
        // over the water the walk rises onto its bridge
        lift: data.walkE?.[i]
          ? Float32Array.from(data.walkE[i], e => e / 100)
          : undefined,
        off: 0,
        y: 0.8,
        cls: WALK,
        weight: 1
      })),
      ...(data.lanes ?? [])
        .filter(l => l.c === "minor" || l.c === "tertiary")
        .map(l => ({
          pts: l.p,
          lift: laneLifts(data.lanes ?? []).get(l),
          off: l.w / 2 + 1.5,
          y: 0.9,
          cls: SIDEWALK,
          // two sides
          weight: 2
        }))
    ],
    LONER
  );

// Small seeded random so the city looks the same on every load.
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export interface MoveLook {
  // uniform size of the shape
  size: number;
  // extra length per meter moved in a frame (cars only)
  streak: number;
  // simulated seconds in one 60 fps frame of real time, so streaks look the same at any refresh rate
  blur: number;
  // length of the shape at size 1, m
  base: number;
  // the bridge height, m: lifted paths rise by their lift times this
  lift: number;
}

/*
 * Things moving along a PathNet: cars or people.
 * Each one keeps its path, segment and distance, and already knows where it goes next,
 * so the hand-over happens where the two offset lines cross (a clean corner).
 * Turnarounds and odd joins jump instead, hidden by a short position and heading blend.
 */
export class Movers {
  readonly cap: number;
  readonly cars: boolean;
  // continue onto a connected line at junctions; false turns around at every line end
  junctions = true;
  path: Int32Array;
  seg: Int32Array;
  d: Float64Array;
  dir: Int8Array;
  // +1 right of the travel direction, -1 left
  side: Int8Array;
  jit: Float32Array;
  speed: Float32Array;
  rnd: Float32Array;
  tint: Float32Array;
  stretch: Float32Array;
  // the planned hand-over
  exitD: Float64Array;
  nPath: Int32Array;
  nVert: Int32Array;
  nDir: Int8Array;
  nSide: Int8Array;
  nEntry: Float64Array;
  // blends after a jump: position (map m) and heading (rad)
  ox: Float32Array;
  oy: Float32Array;
  yo: Float32Array;
  private net: PathNet;
  private rand: () => number;
  private tauPos: number;
  private tauYaw: number;
  // scratch for link picks and positions
  private same = new Int32Array(64);
  private all = new Int32Array(64);
  private px = 0;
  private py = 0;

  constructor(net: PathNet, cap: number, cars: boolean, seed = 1) {
    this.net = net;
    this.cap = cap;
    this.cars = cars;
    this.rand = random(seed);
    this.tauPos = cars ? 0.3 : 0.6;
    this.tauYaw = cars ? 0.18 : 0.25;
    this.path = new Int32Array(cap);
    this.seg = new Int32Array(cap);
    this.d = new Float64Array(cap);
    this.dir = new Int8Array(cap);
    this.side = new Int8Array(cap);
    this.jit = new Float32Array(cap);
    this.speed = new Float32Array(cap);
    this.rnd = new Float32Array(cap);
    this.tint = new Float32Array(cap);
    this.stretch = new Float32Array(cap);
    this.exitD = new Float64Array(cap);
    this.nPath = new Int32Array(cap);
    this.nVert = new Int32Array(cap);
    this.nDir = new Int8Array(cap);
    this.nSide = new Int8Array(cap);
    this.nEntry = new Float64Array(cap);
    this.ox = new Float32Array(cap);
    this.oy = new Float32Array(cap);
    this.yo = new Float32Array(cap);
    if (net.n) for (let e = 0; e < cap; e++) this.spawn(e);
  }

  // Drops one at a random spot, weighted by path length (and class for cars).
  private spawn(e: number) {
    const net = this.net;
    const r = this.rand() * net.pick[net.n - 1];
    let lo = 0;
    let hi = net.n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (net.pick[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    const p = lo;
    const d = this.rand() * net.len[p];
    let i = net.first[p];
    const last = net.first[p + 1] - 2;
    while (i < last && net.cum[i + 1] <= d) i++;
    const cls = net.cls[p];
    this.path[e] = p;
    this.seg[e] = i;
    this.d[e] = d;
    this.dir[e] = this.rand() < 0.5 ? 1 : -1;
    this.side[e] = cls === SIDEWALK && this.rand() < 0.5 ? -1 : 1;
    // walkers keep a little to the right; sidewalk walkers spread over its width
    this.jit[e] =
      cls === WALK
        ? 0.3 + this.rand() * 0.7
        : cls === SIDEWALK
          ? (this.rand() - 0.5) * 1.8
          : 0;
    this.rnd[e] = this.rand();
    this.tint[e] = this.rand();
    this.stretch[e] = this.cars ? 0.9 + this.rand() * 0.25 : 1;
    this.speed[e] = this.cars
      ? CAR_SPEED_MIN[cls] + this.rnd[e] * CAR_SPEED_SPAN
      : WALK_SPEED * (0.8 + this.rnd[e] * 0.4);
    this.plan(e);
  }

  // Picks a link at a path end: same class first, never straight back.
  private choose(p: number, end: number, ax: number, ay: number) {
    const net = this.net;
    const lo = net.links[2 * p + end];
    const hi = net.links[2 * p + end + 1];
    const straight = net.cls[p] === SIDEWALK;
    let ns = 0;
    let na = 0;
    for (let k = lo; k < hi && na < 64; k++) {
      const q = net.linkPath[k];
      const v = net.linkVert[k];
      const dr = net.linkDir[k];
      const s = dr > 0 ? v : v - 1;
      const dot = (ax * net.ux[s] + ay * net.uy[s]) * dr;
      if (dot < -0.9 || (straight && dot < STRAIGHT)) continue;
      this.all[na++] = k;
      if (net.cls[q] === net.cls[p]) this.same[ns++] = k;
    }
    if (!na) return -1;
    if (ns && (ns === na || this.rand() < SAME_CLASS))
      return this.same[Math.floor(this.rand() * ns)];
    return this.all[Math.floor(this.rand() * na)];
  }

  // Decides what happens at the end this one is heading for.
  private plan(e: number) {
    const net = this.net;
    const p = this.path[e];
    const dr = this.dir[e];
    const f = net.first[p];
    const l = net.first[p + 1] - 1;
    const endV = dr > 0 ? l : f;
    const endD = dr > 0 ? net.cum[l] : 0;
    // the segment touching that end, and the travel direction there
    const sa = dr > 0 ? l - 1 : f;
    const ax = net.ux[sa] * dr;
    const ay = net.uy[sa] * dr;
    const s = this.side[e];
    const la = net.off[p] + this.jit[e];
    let np = -1;
    let nv = 0;
    let nd = 0;
    if (this.junctions) {
      const k = this.choose(p, dr > 0 ? 1 : 0, ax, ay);
      if (k >= 0) {
        np = net.linkPath[k];
        nv = net.linkVert[k];
        nd = net.linkDir[k];
      }
    }
    let t = 0;
    let u = 0;
    let ns = s;
    if (np < 0) {
      // turn around; sidewalk people stay on their side of the street
      np = p;
      nv = endV;
      nd = -dr;
      if (net.cls[p] === SIDEWALK) ns = -s;
    } else {
      const sb = nd > 0 ? nv : nv - 1;
      const bx = net.ux[sb] * nd;
      const by = net.uy[sb] * nd;
      const lb = net.off[np] + this.jit[e];
      const dot = ax * bx + ay * by;
      const cr = ax * by - ay * bx;
      const interior = nv !== net.first[np] && nv !== net.first[np + 1] - 1;
      if (!interior && dot > SHARP && Math.abs(cr) > 1e-4) {
        // where the two offset lines cross: t along this line's end, u along the next start
        // (the two ends may sit up to JOIN apart)
        const dx = net.vx[nv] - net.vx[endV] + s * (lb * by - la * ay);
        const dy = net.vy[nv] - net.vy[endV] + s * (la * ax - lb * bx);
        t = (dx * by - dy * bx) / cr;
        u = (dx * ay - dy * ax) / cr;
        const room = (endD - this.d[e]) * dr;
        const roomB = nd > 0 ? net.len[np] - net.cum[nv] : net.cum[nv];
        // about a right angle at most, so nobody wanders off the end of a street
        const reach = Math.max(la, lb) * 1.2 + 1;
        if (
          Math.abs(t) > reach ||
          Math.abs(u) > reach ||
          t < -0.9 * net.seg[sa] ||
          t < -0.45 * room ||
          u > 0.9 * net.seg[sb] ||
          u > 0.45 * roomB
        ) {
          t = 0;
          u = 0;
        }
      }
    }
    this.exitD[e] = endD + dr * t;
    this.nPath[e] = np;
    this.nVert[e] = nv;
    this.nDir[e] = nd;
    this.nSide[e] = ns;
    this.nEntry[e] = net.cum[nv] + nd * u;
  }

  // Position on segment i at distance d, q meters right of the forward direction (into px, py).
  private at(i: number, d: number, q: number) {
    const net = this.net;
    const along = d - net.cum[i];
    let t = along * net.inv[i];
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    this.px =
      net.vx[i] +
      net.ux[i] * along +
      q * (net.mx[i] + (net.mx[i + 1] - net.mx[i]) * t);
    this.py =
      net.vy[i] +
      net.uy[i] * along +
      q * (net.my[i] + (net.my[i + 1] - net.my[i]) * t);
  }

  // Moves onto the planned path, `over` meters past the hand-over point. Returns the new distance.
  private handOver(e: number, over: number) {
    const net = this.net;
    const p = this.path[e];
    const dr = this.dir[e];
    const np = this.nPath[e];
    const nv = this.nVert[e];
    const nd = this.nDir[e];
    const ns = this.nSide[e];
    const head = net.ang[this.seg[e]] + (dr < 0 ? Math.PI : 0) + this.yo[e];
    // where it was drawn at the hand-over point
    this.at(
      dr > 0 ? net.first[p + 1] - 2 : net.first[p],
      this.exitD[e],
      this.side[e] * dr * (net.off[p] + this.jit[e])
    );
    const x0 = this.px;
    const y0 = this.py;
    const s =
      nd > 0
        ? Math.min(nv, net.first[np + 1] - 2)
        : Math.max(nv - 1, net.first[np]);
    // blend away any gap (turnarounds, odd joins, small miter drift)
    this.at(s, this.nEntry[e], ns * nd * (net.off[np] + this.jit[e]));
    this.ox[e] += x0 - this.px;
    this.oy[e] += y0 - this.py;
    let yo = wrap(head - net.ang[s] - (nd < 0 ? Math.PI : 0));
    // cars swing round to the left
    if (this.cars && np === p && yo > 0) yo -= TAU;
    this.yo[e] = yo;
    this.path[e] = np;
    this.dir[e] = nd;
    this.side[e] = ns;
    this.seg[e] = s;
    if (this.cars)
      this.speed[e] = CAR_SPEED_MIN[net.cls[np]] + this.rnd[e] * CAR_SPEED_SPAN;
    const d = this.nEntry[e] + nd * over;
    this.d[e] = d;
    this.plan(e);
    return d;
  }

  /*
   * Steps the first `count` by dt simulated seconds and writes their instance matrices
   * (yaw, cars also pitch on bridge ramps, scale, position; the last row must already hold 0, 0, 0, 1).
   */
  update(dt: number, count: number, out: Float32Array, look: MoveLook) {
    const net = this.net;
    if (!net.n) return;
    const { first, cum, vx, vy, lift, mx, my, ux, uy, ang, inv, off } = net;
    const { path, seg, d, dir, side, jit, speed, exitD, ox, oy, yo } = this;
    const height = net.y;
    const bridge = look.lift;
    const stretch = this.stretch;
    const fp = Math.exp(-dt / this.tauPos);
    const fy = Math.exp(-dt / this.tauYaw);
    const size = look.size;
    const streak = this.cars ? look.streak : 0;
    const blur = look.blur;
    const n = Math.min(count, this.cap);
    for (let e = 0; e < n; e++) {
      const move = speed[e] * dt;
      let dd = d[e] + dir[e] * move;
      let guard = 0;
      while ((dd - exitD[e]) * dir[e] >= 0) {
        if (++guard > 12) {
          dd = exitD[e] - dir[e] * 0.001;
          break;
        }
        dd = this.handOver(e, (dd - exitD[e]) * dir[e]);
      }
      d[e] = dd;
      const p = path[e];
      const dr = dir[e];
      let i = seg[e];
      if (dr > 0) {
        const last = first[p + 1] - 2;
        while (i < last && dd > cum[i + 1]) {
          yo[e] = wrap(yo[e] + ang[i] - ang[i + 1]);
          i++;
        }
      } else {
        const f = first[p];
        while (i > f && dd < cum[i]) {
          yo[e] = wrap(yo[e] + ang[i] - ang[i - 1]);
          i--;
        }
      }
      seg[e] = i;

      // position on the offset line, plus what is left of a jump
      const along = dd - cum[i];
      let t = along * inv[i];
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const q = side[e] * dr * (off[p] + jit[e]);
      let x = vx[i] + ux[i] * along + q * (mx[i] + (mx[i + 1] - mx[i]) * t);
      let y = vy[i] + uy[i] * along + q * (my[i] + (my[i + 1] - my[i]) * t);
      if (ox[e] !== 0 || oy[e] !== 0) {
        ox[e] *= fp;
        oy[e] *= fp;
        if (Math.abs(ox[e]) + Math.abs(oy[e]) < 0.01) {
          ox[e] = 0;
          oy[e] = 0;
        }
        x += ox[e];
        y += oy[e];
      }

      // heading
      let hx = ux[i] * dr;
      let hy = uy[i] * dr;
      if (yo[e] !== 0) {
        yo[e] *= fy;
        if (Math.abs(yo[e]) < 0.003) yo[e] = 0;
        else {
          const a = ang[i] + (dr < 0 ? Math.PI : 0) + yo[e];
          hx = Math.cos(a);
          hy = Math.sin(a);
        }
      }

      // fast cars streak: longer by the distance moved in a frame, front stays put
      const body = size * stretch[e];
      let sl = body;
      let extra = 0;
      const moved = speed[e] * blur;
      if (streak > 0 && moved > 0.5) {
        extra = Math.min((moved - 0.5) * streak, 120);
        sl += extra / look.base;
      }

      // up on a lifted bridge; cars tilt with the ramp (long streaks lie flatter)
      let h = height[p] + (lift[i] + (lift[i + 1] - lift[i]) * t) * bridge;
      let pc = 1;
      let ps = 0;
      if (this.cars && lift[i] !== lift[i + 1]) {
        const rise =
          (dr * (lift[i + 1] - lift[i]) * inv[i] * bridge * body) / sl;
        pc = 1 / Math.sqrt(1 + rise * rise);
        ps = rise * pc;
      }
      if (extra > 0) {
        x -= hx * pc * extra * 0.5;
        y -= hy * pc * extra * 0.5;
        h -= ps * extra * 0.5;
      }

      const o = e * 16;
      out[o] = hx * pc * sl;
      out[o + 1] = ps * sl;
      out[o + 2] = -hy * pc * sl;
      out[o + 4] = -hx * ps * size;
      out[o + 5] = pc * size;
      out[o + 6] = hy * ps * size;
      out[o + 8] = hy * size;
      out[o + 10] = hx * size;
      out[o + 12] = x;
      out[o + 13] = h;
      out[o + 14] = -y;
    }
  }
}

// The cars' and the people's nets, once per data set; the build worker can hand them over
// ready-made (cityLoader.ts).
const nets = new WeakMap<CityData, { lanes?: PathNet; walks?: PathNet }>();
const netsOf = (data: CityData) => {
  let n = nets.get(data);
  if (!n) nets.set(data, (n = {}));
  return n;
};
export const laneNetFor = (data: CityData) =>
  (netsOf(data).lanes ??= laneNet(data));
export const peopleNetFor = (data: CityData) =>
  (netsOf(data).walks ??= peopleNet(data));
export const seedLife = (data: CityData, lanes: PathNet, walks: PathNet) =>
  nets.set(data, { lanes, walks });
