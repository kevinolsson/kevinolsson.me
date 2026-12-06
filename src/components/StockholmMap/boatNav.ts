import type { CityData } from "./cityGeometry";
import { BoatSpec, boatHash } from "./boatTypes";

/*
 * Where boats can go, and the boats themselves. Pure TypeScript (no three) so it runs headless.
 *
 * The water polygons are filled into a grid, turned into a clearance field (meters to the
 * nearest shore), and sampled into a graph of nodes along the middle of the water. Each boat
 * class (small boats, ferries) gets a set of destinations with one next-hop table each, so a
 * boat finds its way anywhere in its basin in O(1). Boats steer toward the farthest node ahead
 * they can see in a straight line, keep to the right, and turn away from the shore.
 *
 * Map space is meters, x = east, y = north (the scene's z is -y).
 */

// grid cell (m)
const CELL = 4;
// a node per BLOCK x BLOCK cells, at its most open spot
const BLOCK = 10;
// a node sits near its block center once the water is this open (m)
const OPEN_CLEAR = 24;

export interface NavClassSpec {
  // the least clearance (m) along every edge this class uses
  minClear: number;
  // about how many destinations to spread over all basins
  dests: number;
  // basins with fewer nodes than this get no boats
  minNodes: number;
}

export const NAV_CLASSES: NavClassSpec[] = [
  // small boats: channels wider than ~12 m
  { minClear: 6, dests: 40, minNodes: 40 },
  // ferries: the fjords and the wide channels of the two big basins
  { minClear: 14, dests: 14, minNodes: 600 }
];

export interface NavClass {
  minClear: number;
  // destination node ids
  dests: Int32Array;
  // next hop toward dest k from node i: next[k * nodeCount + i]; -1 if unreachable
  next: Int32Array;
  // basin (component) of each node; -1 if the class cannot use it
  comp: Int32Array;
  // destination indices per basin
  compDests: number[][];
  // nodes a boat can spawn on
  spawn: Int32Array;
}

export interface WaterNav {
  x0: number;
  y0: number;
  cell: number;
  w: number;
  h: number;
  // chamfer distance to land in fifths of a cell; 0 on land
  dist: Uint16Array;
  nodeCount: number;
  nodeX: Float32Array;
  nodeY: Float32Array;
  nodeClear: Float32Array;
  // node of each block (-1 if none), bw x bh blocks
  blockNode: Int32Array;
  bw: number;
  bh: number;
  classes: NavClass[];
}

// Clearance (m) to the nearest shore; negative on land and outside the map.
export const clearAt = (nav: WaterNav, x: number, y: number): number => {
  const i = Math.floor((x - nav.x0) / nav.cell);
  const j = Math.floor((y - nav.y0) / nav.cell);
  if (i < 0 || j < 0 || i >= nav.w || j >= nav.h) return -nav.cell;
  return (nav.dist[j * nav.w + i] * nav.cell) / 5 - nav.cell / 2;
};

// True when every point of the segment has at least `req` meters of water around it.
export const lineClear = (
  nav: WaterNav,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  req: number
): boolean => {
  const dx = bx - ax;
  const dy = by - ay;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (nav.cell * 0.75)));
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    if (clearAt(nav, ax + dx * t, ay + dy * t) < req) return false;
  }
  return true;
};

// Even-odd scanline fill of every water polygon into a grid (1 = water).
export const rasterizeWater = (
  water: number[][][],
  x0: number,
  y0: number,
  cell: number,
  w: number,
  h: number
): Uint8Array => {
  const mask = new Uint8Array(w * h);
  const xs: number[] = [];
  for (const poly of water) {
    let edges = 0;
    for (const ring of poly) edges += ring.length >> 1;
    const ex0 = new Float64Array(edges);
    const ey0 = new Float64Array(edges);
    const ex1 = new Float64Array(edges);
    const ey1 = new Float64Array(edges);
    let e = 0;
    let vmin = Infinity;
    let vmax = -Infinity;
    for (const ring of poly) {
      const n = ring.length >> 1;
      for (let k = 0; k < n; k++) {
        const m = (k + 1) % n;
        ex0[e] = (ring[k * 2] / 10 - x0) / cell;
        ey0[e] = (ring[k * 2 + 1] / 10 - y0) / cell;
        ex1[e] = (ring[m * 2] / 10 - x0) / cell;
        ey1[e] = (ring[m * 2 + 1] / 10 - y0) / cell;
        vmin = Math.min(vmin, ey0[e]);
        vmax = Math.max(vmax, ey0[e]);
        e++;
      }
    }
    // edges sorted by their low end, so each row only looks at the ones it can cross
    const order = Array.from({ length: edges }, (_, k) => k).sort(
      (a, b) => Math.min(ey0[a], ey1[a]) - Math.min(ey0[b], ey1[b])
    );
    const active: number[] = [];
    let next = 0;
    const j0 = Math.max(0, Math.ceil(vmin - 0.5));
    const j1 = Math.min(h - 1, Math.ceil(vmax - 0.5) - 1);
    for (let j = j0; j <= j1; j++) {
      const yc = j + 0.5;
      while (next < edges && Math.min(ey0[order[next]], ey1[order[next]]) <= yc)
        active.push(order[next++]);
      xs.length = 0;
      let keep = 0;
      for (let a = 0; a < active.length; a++) {
        const k = active[a];
        if (Math.max(ey0[k], ey1[k]) < yc) continue;
        active[keep++] = k;
        if (ey0[k] > yc !== ey1[k] > yc)
          xs.push(
            ex0[k] + ((yc - ey0[k]) * (ex1[k] - ex0[k])) / (ey1[k] - ey0[k])
          );
      }
      active.length = keep;
      xs.sort((a, b) => a - b);
      const row = j * w;
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] - 0.5));
        const i1 = Math.min(w - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
        if (i1 >= i0) mask.fill(1, row + i0, row + i1 + 1);
      }
    }
  }
  return mask;
};

// Two-pass chamfer distance (5 straight, 7 diagonal) from land; the map edge counts as land.
const chamfer = (mask: Uint8Array, w: number, h: number): Uint16Array => {
  const d = new Uint16Array(w * h);
  for (let k = 0; k < d.length; k++) d[k] = mask[k] ? 65535 : 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      let v = d[k];
      if (!v) continue;
      v = Math.min(v, (i > 0 ? d[k - 1] : 0) + 5);
      if (j > 0) {
        v = Math.min(v, d[k - w] + 5);
        v = Math.min(v, (i > 0 ? d[k - w - 1] : 0) + 7);
        v = Math.min(v, (i < w - 1 ? d[k - w + 1] : 0) + 7);
      } else v = Math.min(v, 5);
      d[k] = v;
    }
  }
  for (let j = h - 1; j >= 0; j--) {
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i;
      let v = d[k];
      if (!v) continue;
      v = Math.min(v, (i < w - 1 ? d[k + 1] : 0) + 5);
      if (j < h - 1) {
        v = Math.min(v, d[k + w] + 5);
        v = Math.min(v, (i < w - 1 ? d[k + w + 1] : 0) + 7);
        v = Math.min(v, (i > 0 ? d[k + w - 1] : 0) + 7);
      } else v = Math.min(v, 5);
      d[k] = v;
    }
  }
  return d;
};

// Small binary min-heap on typed arrays (lazy deletes) for Dijkstra.
class Heap {
  cost: Float64Array;
  item: Int32Array;
  size = 0;
  // the last popped entry
  topCost = 0;
  topItem = 0;
  constructor(cap: number) {
    this.cost = new Float64Array(cap);
    this.item = new Int32Array(cap);
  }
  push(c: number, it: number) {
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cost[p] <= c) break;
      this.cost[i] = this.cost[p];
      this.item[i] = this.item[p];
      i = p;
    }
    this.cost[i] = c;
    this.item[i] = it;
  }
  pop() {
    this.topCost = this.cost[0];
    this.topItem = this.item[0];
    const c = this.cost[--this.size];
    const it = this.item[this.size];
    let i = 0;
    for (;;) {
      let m = i * 2 + 1;
      if (m >= this.size) break;
      if (m + 1 < this.size && this.cost[m + 1] < this.cost[m]) m++;
      if (this.cost[m] >= c) break;
      this.cost[i] = this.cost[m];
      this.item[i] = this.item[m];
      i = m;
    }
    this.cost[i] = c;
    this.item[i] = it;
  }
}

export const buildWaterNav = (
  data: Pick<CityData, "water" | "bounds">,
  specs: NavClassSpec[] = NAV_CLASSES
): WaterNav => {
  const [bx0, by0, bx1, by1] = data.bounds.map(v => v / 10);
  const cell = CELL;
  const w = Math.ceil((bx1 - bx0) / cell);
  const h = Math.ceil((by1 - by0) / cell);
  const dist = chamfer(rasterizeWater(data.water, bx0, by0, cell, w, h), w, h);
  // clearance in chamfer units: c meters = d * cell / 5 - cell / 2
  const toUnits = (m: number) => ((m + cell / 2) * 5) / cell;
  const minClear = Math.min(...specs.map(s => s.minClear));
  const minUnits = toUnits(minClear);
  const openUnits = toUnits(OPEN_CLEAR);

  // nodes: the most open cell of each block, or the most central one once it is open enough
  const bw = Math.ceil(w / BLOCK);
  const bh = Math.ceil(h / BLOCK);
  const blockNode = new Int32Array(bw * bh).fill(-1);
  const blockScore = new Float64Array(bw * bh).fill(-1);
  const blockCell = new Int32Array(bw * bh).fill(-1);
  const half = BLOCK >> 1;
  for (let j = 0; j < h; j++) {
    const dj = (j % BLOCK) - half;
    const row = Math.floor(j / BLOCK) * bw;
    for (let i = 0; i < w; i++) {
      const d = dist[j * w + i];
      if (d < minUnits) continue;
      const di = (i % BLOCK) - half;
      const score = Math.min(d, openUnits) * 256 - (di * di + dj * dj);
      const blk = row + Math.floor(i / BLOCK);
      if (score > blockScore[blk]) {
        blockScore[blk] = score;
        blockCell[blk] = j * w + i;
      }
    }
  }
  const nx: number[] = [];
  const ny: number[] = [];
  const nc: number[] = [];
  const nb: number[] = [];
  for (let blk = 0; blk < bw * bh; blk++) {
    const k = blockCell[blk];
    if (k < 0) continue;
    blockNode[blk] = nx.length;
    nx.push(bx0 + ((k % w) + 0.5) * cell);
    ny.push(by0 + (Math.floor(k / w) + 0.5) * cell);
    nc.push((dist[k] * cell) / 5 - cell / 2);
    nb.push(blk);
  }
  const N = nx.length;
  const nav: WaterNav = {
    x0: bx0,
    y0: by0,
    cell,
    w,
    h,
    dist,
    nodeCount: N,
    nodeX: Float32Array.from(nx),
    nodeY: Float32Array.from(ny),
    nodeClear: Float32Array.from(nc),
    blockNode,
    bw,
    bh,
    classes: []
  };

  // edges to the blocks around (8 neighbors and knight moves), kept when the straight line
  // stays in open enough water; the edge keeps its least clearance
  const offsets = [
    [1, 0],
    [0, 1],
    [1, 1],
    [-1, 1],
    [2, 1],
    [1, 2],
    [-1, 2],
    [-2, 1]
  ];
  const ea: number[] = [];
  const eb: number[] = [];
  const elen: number[] = [];
  const eclr: number[] = [];
  for (let a = 0; a < N; a++) {
    const bi0 = nb[a] % bw;
    const bj0 = Math.floor(nb[a] / bw);
    const ai = (nx[a] - bx0) / cell;
    const aj = (ny[a] - by0) / cell;
    for (const [oi, oj] of offsets) {
      const bi = bi0 + oi;
      const bj = bj0 + oj;
      if (bi < 0 || bj < 0 || bi >= bw || bj >= bh) continue;
      const b = blockNode[bj * bw + bi];
      if (b < 0) continue;
      // walk the segment in grid space, a cell per sample (clearance changes by at most
      // a cell per cell, far less than the class thresholds)
      const di = (nx[b] - bx0) / cell - ai;
      const dj = (ny[b] - by0) / cell - aj;
      const n = Math.max(1, Math.ceil(Math.hypot(di, dj)));
      let m = 65535;
      for (let k = 0; k <= n && m >= minUnits; k++) {
        const d =
          dist[
            Math.floor(aj + (dj * k) / n) * w + Math.floor(ai + (di * k) / n)
          ];
        if (d < m) m = d;
      }
      if (m < minUnits) continue;
      ea.push(a);
      eb.push(b);
      elen.push(Math.hypot(di, dj) * cell);
      eclr.push((m * cell) / 5 - cell / 2);
    }
  }
  // adjacency in compressed rows
  const E = ea.length;
  const start = new Int32Array(N + 1);
  for (let e = 0; e < E; e++) {
    start[ea[e] + 1]++;
    start[eb[e] + 1]++;
  }
  for (let i = 0; i < N; i++) start[i + 1] += start[i];
  const fill = start.slice(0, N);
  const adj = new Int32Array(E * 2);
  const adjCost = new Float32Array(E * 2);
  const adjClr = new Float32Array(E * 2);
  const link = (p: number, q: number, e: number) => {
    const s = fill[p]++;
    adj[s] = q;
    // narrow water costs a bit more, so routes keep to the open fjords
    adjCost[s] = elen[e] * (1 + 8 / eclr[e]);
    adjClr[s] = eclr[e];
  };
  for (let e = 0; e < E; e++) {
    link(ea[e], eb[e], e);
    link(eb[e], ea[e], e);
  }

  const heap = new Heap(E * 2 + N + 1);
  const cost = new Float64Array(N);
  const queue = new Int32Array(N);
  nav.classes = specs.map((spec, ci) => {
    // basins: nodes connected by edges wide enough for this class
    const comp = new Int32Array(N).fill(-1);
    const sizes: number[] = [];
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0) continue;
      let usable = false;
      for (let k = start[s]; k < start[s + 1]; k++)
        if (adjClr[k] >= spec.minClear) usable = true;
      if (!usable) continue;
      const id = sizes.length;
      let head = 0;
      let tail = 0;
      queue[tail++] = s;
      comp[s] = id;
      while (head < tail) {
        const u = queue[head++];
        for (let k = start[u]; k < start[u + 1]; k++) {
          const v = adj[k];
          if (adjClr[k] < spec.minClear || comp[v] >= 0) continue;
          comp[v] = id;
          queue[tail++] = v;
        }
      }
      sizes.push(tail);
    }
    // small basins get no boats
    let eligible = 0;
    sizes.forEach(s => {
      if (s >= spec.minNodes) eligible += s;
    });
    for (let i = 0; i < N; i++)
      if (comp[i] >= 0 && sizes[comp[i]] < spec.minNodes) comp[i] = -1;
    const members: number[][] = sizes.map(() => []);
    for (let i = 0; i < N; i++) if (comp[i] >= 0) members[comp[i]].push(i);

    // destinations spread out over each basin (farthest point sampling)
    const dests: number[] = [];
    const compDests: number[][] = sizes.map(() => []);
    members.forEach((list, id) => {
      if (!list.length) return;
      const k = Math.max(3, Math.round((spec.dests * list.length) / eligible));
      const minD = new Float64Array(list.length).fill(Infinity);
      let pick = list[Math.floor(boatHash(id, 40 + ci) * list.length)];
      for (let n = 0; n < k; n++) {
        compDests[id].push(dests.length);
        dests.push(pick);
        let far = -1;
        let farD = 0;
        const px = nx[pick];
        const py = ny[pick];
        for (let mi = 0; mi < list.length; mi++) {
          const m = list[mi];
          const d = (nx[m] - px) ** 2 + (ny[m] - py) ** 2;
          if (d < minD[mi]) minD[mi] = d;
          if (minD[mi] > farD) {
            farD = minD[mi];
            far = m;
          }
        }
        if (far < 0) break;
        pick = far;
      }
    });

    // one next-hop table per destination (Dijkstra out from the destination)
    const next = new Int32Array(dests.length * N).fill(-1);
    dests.forEach((d, k) => {
      const base = k * N;
      cost.fill(Infinity);
      cost[d] = 0;
      next[base + d] = d;
      heap.size = 0;
      heap.push(0, d);
      while (heap.size) {
        heap.pop();
        const u = heap.topItem;
        const cu = heap.topCost;
        if (cu > cost[u]) continue;
        for (let s = start[u]; s < start[u + 1]; s++) {
          if (adjClr[s] < spec.minClear) continue;
          const v = adj[s];
          const cv = cu + adjCost[s];
          if (cv < cost[v]) {
            cost[v] = cv;
            next[base + v] = u;
            heap.push(cv, v);
          }
        }
      }
    });

    const spawn: number[] = [];
    for (let i = 0; i < N; i++) if (comp[i] >= 0) spawn.push(i);
    return {
      minClear: spec.minClear,
      dests: Int32Array.from(dests),
      next,
      comp,
      compDests,
      spawn: Int32Array.from(spawn)
    };
  });
  return nav;
};

/* ---------- boats ---------- */

// simulated seconds per physics step; bigger frames are split, up to MAX_STEPS steps
// (beyond that the boats just fall behind the clock: 6 s a frame is already ~360x at 60 fps)
const MAX_STEP = 0.5;
const MAX_STEPS = 12;
// look-ahead for string pulling (m) and how many route hops to try
const MAX_LOOK = 450;
const MAX_HOPS = 16;
// seconds between route look-aheads
const REAIM = 3;
// extra clearance (m) a straight run needs beyond the boat's half width
const LOS_MARGIN = 2;
const SHORE_MARGIN = 2.5;
// largest sideways offset (m) when keeping to the right
const LANE_MAX = 45;
// heading P-gain and how fast the rudder answers (s)
const TURN_GAIN = 1.4;
const YAW_LAG = 0.7;
// longest a boat backs off the shore before it plans again (s)
const ESCAPE = 12;
// a boat that travels less than STUCK_DIST in WATCH seconds, or keeps the same aim for
// AIM_MAX seconds (circling), starts over somewhere else
const WATCH = 30;
const STUCK_DIST = 15;
const AIM_MAX = 200;
// seconds a new boat takes to grow in
const GROW = 2;

export interface Fleet {
  cap: number;
  type: Uint8Array;
  alive: Uint8Array;
  x: Float32Array;
  y: Float32Array;
  // heading, map angle (counter-clockwise from east)
  h: Float32Array;
  v: Float32Array;
  yawRate: Float32Array;
  vmax: Float32Array;
  lane: Float32Array;
  dest: Int32Array;
  aim: Int32Array;
  ax: Float32Array;
  ay: Float32Array;
  reaim: Float32Array;
  // which way the boat is turning away from the shore (0 none, 1 left, -1 right)
  side: Int8Array;
  // seconds left backing off the shore
  escape: Float32Array;
  watch: Float32Array;
  // meters traveled since the last watch, seconds on the current aim
  odo: Float32Array;
  aimAge: Float32Array;
  // 0..1 while a new boat grows in
  grow: Float32Array;
  // meters moved during the last stepFleet call
  moved: Float32Array;
  seed: number;
  respawns: number;
}

const rand = (f: Fleet) => {
  f.seed = (f.seed + 0x6d2b79f5) | 0;
  let t = f.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const wrap = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// The nearest node of a basin the boat can reach in a straight line, or -1.
const nearestVisible = (
  nav: WaterNav,
  nc: NavClass,
  comp: number,
  x: number,
  y: number,
  req: number
) => {
  const size = nav.cell * BLOCK;
  const bi = Math.floor((x - nav.x0) / size);
  const bj = Math.floor((y - nav.y0) / size);
  let best = -1;
  let bestD = Infinity;
  for (let j = Math.max(0, bj - 2); j <= Math.min(nav.bh - 1, bj + 2); j++) {
    for (let i = Math.max(0, bi - 2); i <= Math.min(nav.bw - 1, bi + 2); i++) {
      const n = nav.blockNode[j * nav.bw + i];
      if (n < 0 || nc.comp[n] !== comp) continue;
      const d = (nav.nodeX[n] - x) ** 2 + (nav.nodeY[n] - y) ** 2;
      if (d >= bestD) continue;
      if (!lineClear(nav, x, y, nav.nodeX[n], nav.nodeY[n], req)) continue;
      best = n;
      bestD = d;
    }
  }
  return best;
};

// Aims at the farthest node ahead on the route that the boat can reach in a straight line.
const chooseAim = (
  nav: WaterNav,
  f: Fleet,
  specs: BoatSpec[],
  b: number,
  size: number,
  arrived: boolean
) => {
  const sp = specs[f.type[b]];
  const nc = nav.classes[sp.cls];
  const N = nav.nodeCount;
  const x = f.x[b];
  const y = f.y[b];
  const half = sp.width * size * 0.5;
  const req = half + LOS_MARGIN;
  const cur = f.aim[b];
  if (arrived && cur === nc.dests[f.dest[b]]) {
    // there: pick another destination in the same basin
    const list = nc.compDests[nc.comp[cur]];
    if (list.length > 1) {
      let r = Math.floor(rand(f) * list.length);
      if (list[r] === f.dest[b]) r = (r + 1) % list.length;
      f.dest[b] = list[r];
    }
  }
  const base = f.dest[b] * N;
  let best = cur;
  let seen = false;
  if (arrived && nc.next[base + cur] >= 0) best = nc.next[base + cur];
  let k = best;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const nx = nc.next[base + k];
    if (nx < 0 || nx === k) break;
    const px = nav.nodeX[nx];
    const py = nav.nodeY[nx];
    if ((px - x) ** 2 + (py - y) ** 2 > MAX_LOOK * MAX_LOOK) break;
    if (!lineClear(nav, x, y, px, py, req)) break;
    best = nx;
    seen = true;
    k = nx;
  }
  // lost the route (pushed off it): head for the nearest node we can see
  if (!seen && !lineClear(nav, x, y, nav.nodeX[best], nav.nodeY[best], half)) {
    const r = nearestVisible(nav, nc, nc.comp[best], x, y, half);
    if (r >= 0) best = r;
  }
  if (best !== f.aim[b]) f.aimAge[b] = 0;
  f.aim[b] = best;

  // keep to the right of the route, by a share of the room there is; at the destination
  // (no route past it) use a fixed spot per boat instead, so arrivals spread out
  const px = nav.nodeX[best];
  const py = nav.nodeY[best];
  f.ax[b] = px;
  f.ay[b] = py;
  const after = nc.next[base + best];
  let ox = 0;
  let oy = 0;
  if (after >= 0 && after !== best) {
    const tx = nav.nodeX[after] - px;
    const ty = nav.nodeY[after] - py;
    const tl = Math.hypot(tx, ty);
    if (tl > 0) {
      ox = ty / tl;
      oy = -tx / tl;
    }
  } else {
    const a = boatHash(b, 5) * Math.PI * 2;
    ox = Math.cos(a);
    oy = Math.sin(a);
  }
  let off = f.lane[b] * Math.min(LANE_MAX, nav.nodeClear[best] - req - 2);
  for (let tries = 0; tries < 2 && off > 1; tries++, off *= 0.4) {
    const qx = px + ox * off;
    const qy = py + oy * off;
    if (clearAt(nav, qx, qy) >= req && lineClear(nav, x, y, qx, qy, req)) {
      f.ax[b] = qx;
      f.ay[b] = qy;
      break;
    }
  }
  f.reaim[b] = REAIM * (0.7 + 0.6 * rand(f));
};

// Puts boat b somewhere new in a basin its class can use.
export const spawnBoat = (
  nav: WaterNav,
  f: Fleet,
  specs: BoatSpec[],
  b: number,
  size: number,
  grown: boolean
) => {
  const sp = specs[f.type[b]];
  const nc = nav.classes[sp.cls];
  if (!nc || !nc.spawn.length) {
    f.alive[b] = 0;
    return;
  }
  f.alive[b] = 1;
  const N = nav.nodeCount;
  const node = nc.spawn[Math.floor(rand(f) * nc.spawn.length)];
  const list = nc.compDests[nc.comp[node]];
  let r = Math.floor(rand(f) * list.length);
  if (nc.dests[list[r]] === node) r = (r + 1) % list.length;
  f.dest[b] = list[r];
  // a little off the node so boats on the same node do not stack
  const half = sp.width * size * 0.5;
  const room = Math.max(0, nav.nodeClear[node] - half - 3);
  const a = rand(f) * Math.PI * 2;
  const d = rand(f) * Math.min(room, 25);
  f.x[b] = nav.nodeX[node] + Math.cos(a) * d;
  f.y[b] = nav.nodeY[node] + Math.sin(a) * d;
  const nx = nc.next[f.dest[b] * N + node];
  f.h[b] =
    nx >= 0 && nx !== node
      ? Math.atan2(nav.nodeY[nx] - f.y[b], nav.nodeX[nx] - f.x[b])
      : rand(f) * Math.PI * 2;
  f.vmax[b] = sp.vmin + (sp.vmax - sp.vmin) * rand(f);
  f.v[b] = f.vmax[b] * (grown ? 0.8 : 0.3);
  f.yawRate[b] = 0;
  f.lane[b] = sp.laneMin + (sp.laneMax - sp.laneMin) * rand(f);
  f.aim[b] = node;
  f.side[b] = 0;
  f.escape[b] = 0;
  f.watch[b] = WATCH * (0.5 + rand(f));
  f.odo[b] = 0;
  f.aimAge[b] = 0;
  f.grow[b] = grown ? 1 : 0;
  f.moved[b] = 0;
  chooseAim(nav, f, specs, b, size, false);
};

export const createFleet = (
  nav: WaterNav,
  specs: BoatSpec[],
  types: Uint8Array,
  size: number,
  seed = 7
): Fleet => {
  const cap = types.length;
  const fl = () => new Float32Array(cap);
  const f: Fleet = {
    cap,
    type: types.slice(),
    alive: new Uint8Array(cap),
    x: fl(),
    y: fl(),
    h: fl(),
    v: fl(),
    yawRate: fl(),
    vmax: fl(),
    lane: fl(),
    dest: new Int32Array(cap),
    aim: new Int32Array(cap),
    ax: fl(),
    ay: fl(),
    reaim: fl(),
    side: new Int8Array(cap),
    escape: fl(),
    watch: fl(),
    odo: fl(),
    aimAge: fl(),
    grow: fl(),
    moved: fl(),
    seed,
    respawns: 0
  };
  for (let b = 0; b < cap; b++) spawnBoat(nav, f, specs, b, size, true);
  return f;
};

const stepBoat = (
  nav: WaterNav,
  f: Fleet,
  specs: BoatSpec[],
  b: number,
  dt: number,
  speed: number,
  size: number
) => {
  const sp = specs[f.type[b]];
  const half = sp.width * size * 0.5;
  let x = f.x[b];
  let y = f.y[b];
  let h = f.h[b];
  let v = f.v[b];
  if (f.grow[b] < 1) f.grow[b] = Math.min(1, f.grow[b] + dt / GROW);

  // stuck anyway: start over somewhere else (judged against the speed setting, so a
  // slowed-down or stopped fleet is not "stuck")
  const pace = Math.min(1, speed);
  f.watch[b] -= dt;
  f.aimAge[b] += dt * pace;
  if (f.watch[b] <= 0 || f.aimAge[b] > AIM_MAX) {
    if (f.odo[b] < STUCK_DIST * pace || f.aimAge[b] > AIM_MAX) {
      f.respawns++;
      spawnBoat(nav, f, specs, b, size, false);
      return;
    }
    f.odo[b] = 0;
    f.watch[b] = WATCH;
  }

  let want = 0;
  let slow = 1;
  let dx = f.ax[b] - x;
  let dy = f.ay[b] - y;
  if (f.escape[b] > 0) {
    // backing off the shore: head up the clearance slope, slowly
    const e = nav.cell * 2;
    const gx = clearAt(nav, x + e, y) - clearAt(nav, x - e, y);
    const gy = clearAt(nav, x, y + e) - clearAt(nav, x, y - e);
    want = gx || gy ? Math.atan2(gy, gx) : h + Math.PI;
    slow = 0.3;
    f.escape[b] -= dt;
    if (
      clearAt(nav, x, y) > half + SHORE_MARGIN + 2 &&
      Math.abs(wrap(want - h)) < 0.4
    )
      f.escape[b] = 0;
    if (f.escape[b] <= 0) {
      // plan again from here
      chooseAim(nav, f, specs, b, size, false);
      f.side[b] = 0;
    }
  } else {
    const aim = f.aim[b];
    const arrive = Math.min(
      60,
      nav.nodeClear[aim] + 4,
      Math.max(8, (1.6 * v) / sp.turn)
    );
    f.reaim[b] -= dt;
    const arrived = dx * dx + dy * dy < arrive * arrive;
    if (arrived || f.reaim[b] <= 0) {
      chooseAim(nav, f, specs, b, size, arrived);
      dx = f.ax[b] - x;
      dy = f.ay[b] - y;
    }
    want = Math.atan2(dy, dx);

    // shore ahead: turn toward the more open side, and stick to that side until clear
    const probe = Math.max(sp.len * size * 0.75, v * 1.5);
    if (
      clearAt(nav, x + Math.cos(h) * probe, y + Math.sin(h) * probe) <
      half + SHORE_MARGIN
    ) {
      if (!f.side[b]) {
        const l = clearAt(
          nav,
          x + Math.cos(h + 0.6) * probe,
          y + Math.sin(h + 0.6) * probe
        );
        const r = clearAt(
          nav,
          x + Math.cos(h - 0.6) * probe,
          y + Math.sin(h - 0.6) * probe
        );
        f.side[b] = l > r ? 1 : l < r ? -1 : wrap(want - h) >= 0 ? 1 : -1;
      }
      want = h + f.side[b] * 1.2;
      slow = 0.5;
    } else f.side[b] = 0;
  }

  const dh = wrap(want - h);
  const rate = Math.max(-sp.turn, Math.min(sp.turn, dh * TURN_GAIN));
  f.yawRate[b] += (rate - f.yawRate[b]) * (1 - Math.exp(-dt / YAW_LAG));
  h = wrap(h + f.yawRate[b] * dt);

  // slow down for sharp turns and when closing in on the destination
  let target =
    f.vmax[b] *
    speed *
    slow *
    (1 - 0.6 * Math.min(Math.abs(dh) / (Math.PI / 2), 1));
  if (f.aim[b] === nav.classes[sp.cls].dests[f.dest[b]])
    target *= Math.min(1, Math.max(0.4, Math.sqrt(dx * dx + dy * dy) / 60));
  v += Math.max(-2 * sp.accel * dt, Math.min(sp.accel * dt, target - v));

  // rounded like the stored position, so a boat creeping along the shore never ends up in it
  const nx = Math.fround(x + Math.cos(h) * v * dt);
  const ny = Math.fround(y + Math.sin(h) * v * dt);
  const minClear = half * 0.6;
  if (
    clearAt(nav, nx, ny) < minClear ||
    // long steps (big time boosts) check the whole way, so they cannot hop a thin spit
    (v * dt > nav.cell && !lineClear(nav, x, y, nx, ny, minClear))
  ) {
    // would touch the shore: stop and back off it
    v *= 0.5;
    if (f.escape[b] <= 0) f.escape[b] = ESCAPE;
  } else {
    const step = Math.hypot(nx - x, ny - y);
    f.moved[b] += step;
    f.odo[b] += step;
    x = nx;
    y = ny;
  }
  f.x[b] = x;
  f.y[b] = y;
  f.h[b] = h;
  f.v[b] = v;
};

// Advances the first `active` boats by dt simulated seconds.
export const stepFleet = (
  nav: WaterNav,
  f: Fleet,
  specs: BoatSpec[],
  active: number,
  dt: number,
  speed: number,
  size: number
) => {
  const n = Math.min(active, f.cap);
  const steps = Math.min(MAX_STEPS, Math.ceil(dt / MAX_STEP));
  const sdt = steps > 0 ? Math.min(dt / steps, MAX_STEP) : 0;
  for (let b = 0; b < n; b++) {
    f.moved[b] = 0;
    if (!f.alive[b]) continue;
    for (let s = 0; s < steps; s++)
      stepBoat(nav, f, specs, b, sdt, speed, size);
  }
};

// One water graph per data set; the build worker can hand one over ready-made (cityLoader.ts).
const navCache = new WeakMap<CityData, WaterNav>();
export const cachedNav = (data: CityData) => navCache.get(data) ?? null;
export const navFor = (data: CityData) => {
  let nav = navCache.get(data);
  if (!nav) {
    nav = buildWaterNav(data);
    navCache.set(data, nav);
  }
  return nav;
};
export const seedNav = (data: CityData, nav: WaterNav) =>
  navCache.set(data, nav);
