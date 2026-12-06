import * as THREE from "three";
import type { CityBridge } from "./cityGeometry";
import { setLift } from "./bridgeLift";
import { SIDEWALK_Y, sidewalkOf, StreetNet } from "./streetGeometry";

/*
 * The structure of the lifted road bridges: the deck's side faces and underside, a low parapet
 * along the deck edges, and the pillars. The deck top is the lifted asphalt and sidewalks, so
 * the deck edges follow them: the outline of every lifted lane with its sidewalks, leaving out
 * the parts covered by another road on the same level (where lanes join, and between two
 * carriageways). Map meters in (x = east, y = north), scene space out (x, height, -y).
 * Every vertex carries its lift (aLift), so the bridge height slider moves it all.
 */

// asphalt top
const DECK_Y = 1.0;
const PARAPET_H = 0.9;
const PARAPET_W = 0.25;
// the parapet reaches full height this far up the ramp (share of the bridge height)
const PARAPET_RAMP = 0.15;
const PILLAR = 1.6;
// pillar tops reach this far into the deck, so no gap shows under it
const PILLAR_IN = 0.2;
// deck edges are tested for other roads every PIECE meters
const PIECE = 1;
// another road covers an edge point inside its own edge less COVER_IN m...
const COVER_IN = 0.25;
// ...when its lift there is this close (share of the bridge height)
const COVER_LEVEL = 0.12;
// widest half road plus sidewalk, m
const MAX_EXT = 8 + 3;

/*
 * Deck edge runs, 9 numbers each: start x, y, lift, end x, y, lift, outward unit normal x, y,
 * and the surface height at the edge. Deck slabs, 10 numbers per lane segment: left and right
 * corners at its start, lift, the same at its end.
 */
export interface DeckOutline {
  runs: number[];
  slabs: number[];
}

// Left edge points at w = ext from each vertex, mitred (capped so sharp turns don't spike).
const leftEdge = (xy: Float64Array, n: number, ext: number) => {
  const out = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(i - 1, 0);
    const b = Math.min(i + 1, n - 1);
    let d0x = xy[2 * i] - xy[2 * a];
    let d0y = xy[2 * i + 1] - xy[2 * a + 1];
    let d1x = xy[2 * b] - xy[2 * i];
    let d1y = xy[2 * b + 1] - xy[2 * i + 1];
    const l0 = Math.hypot(d0x, d0y);
    const l1 = Math.hypot(d1x, d1y);
    if (l0 < 1e-3) {
      d0x = d1x;
      d0y = d1y;
    }
    if (l1 < 1e-3) {
      d1x = d0x;
      d1y = d0y;
    }
    const m0 = Math.hypot(d0x, d0y) || 1;
    const m1 = Math.hypot(d1x, d1y) || 1;
    let tx = d0x / m0 + d1x / m1;
    let ty = d0y / m0 + d1y / m1;
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-6) {
      tx = d1x / m1;
      ty = d1y / m1;
    } else {
      tx /= tl;
      ty /= tl;
    }
    const nx = -ty;
    const ny = tx;
    const cos = Math.max((nx * -d1y + ny * d1x) / m1, 0.35);
    out[2 * i] = xy[2 * i] + (nx * ext) / cos;
    out[2 * i + 1] = xy[2 * i + 1] + (ny * ext) / cos;
  }
  return out;
};

// Finds the deck edges and slabs of every lifted lane. Static: depends on the data only.
export const deckOutline = (net: StreetNet): DeckOutline => {
  const { lines, segs } = net;
  const runs: number[] = [];
  const slabs: number[] = [];
  const covered = (x: number, y: number, e: number) =>
    segs.some(x, y, MAX_EXT, k => {
      const b = lines[segs.line[k]];
      const h = segs.dist(k, x, y);
      return (
        h.d < b.half + sidewalkOf(b.c) - COVER_IN &&
        Math.abs(h.e - e) <= COVER_LEVEL
      );
    });

  lines.forEach(l => {
    if (!l.lifted || l.n < 2) return;
    const { xy, lift, n } = l;
    const ext = l.half + sidewalkOf(l.c);
    const top = sidewalkOf(l.c) ? SIDEWALK_Y : DECK_Y;
    const left = leftEdge(xy, n, ext);
    // the right edge mirrors the left one through the centerline
    const edge = (i: number, side: number, k: number) =>
      side > 0 ? left[2 * i + k] : 2 * xy[2 * i + k] - left[2 * i + k];
    for (let i = 0; i < n - 1; i++) {
      const e0 = lift[i];
      const e1 = lift[i + 1];
      if (e0 <= 0 && e1 <= 0) continue;
      slabs.push(
        edge(i, 1, 0),
        edge(i, 1, 1),
        edge(i, -1, 0),
        edge(i, -1, 1),
        e0,
        edge(i + 1, 1, 0),
        edge(i + 1, 1, 1),
        edge(i + 1, -1, 0),
        edge(i + 1, -1, 1),
        e1
      );
      for (const side of [1, -1]) {
        const ax = edge(i, side, 0);
        const ay = edge(i, side, 1);
        const dx = edge(i + 1, side, 0) - ax;
        const dy = edge(i + 1, side, 1) - ay;
        const len = Math.hypot(dx, dy);
        if (len < 0.01) continue;
        // out of the deck: left of the travel direction on the left edge, right on the right
        const nx = (-dy / len) * side;
        const ny = (dx / len) * side;
        const pieces = Math.max(1, Math.ceil(len / PIECE));
        let run = -1;
        for (let k = 0; k <= pieces; k++) {
          let keep = false;
          if (k < pieces) {
            const u = (k + 0.5) / pieces;
            const e = e0 + (e1 - e0) * u;
            keep = e > 0 && !covered(ax + dx * u, ay + dy * u, e);
          }
          if (keep && run < 0) run = k;
          if (!keep && run >= 0) {
            const u0 = run / pieces;
            const u1 = k / pieces;
            runs.push(
              ax + dx * u0,
              ay + dy * u0,
              e0 + (e1 - e0) * u0,
              ax + dx * u1,
              ay + dy * u1,
              e0 + (e1 - e0) * u1,
              nx,
              ny,
              top
            );
            run = -1;
          }
        }
      }
    }
  });
  return { runs, slabs };
};

/*
 * Footbridges over the water (city.json footbridges, add_detail.py): a deck w m wide along the
 * centerline, lifted by e per point (% of the bridge height). Their deck edges and slabs join the
 * road bridges' outline (same sides, underside and parapets); their walking surface is its own
 * mesh, just above the paths, so the walkers on it (life.ts) stand on it.
 */
export const FOOT_Y = 0.85;

export const footOutline = (
  footbridges: { w: number; p: number[]; e: number[] }[]
): DeckOutline & { tops: number[] } => {
  const runs: number[] = [];
  const slabs: number[] = [];
  // per segment: left and right corners at its start, lift, the same at its end (like slabs)
  const tops: number[] = [];
  footbridges.forEach(f => {
    const n = f.p.length / 2;
    if (n < 2 || f.e.length !== n) return;
    const xy = new Float64Array(f.p.length);
    for (let i = 0; i < f.p.length; i++) xy[i] = f.p[i] / 10;
    const left = leftEdge(xy, n, f.w / 2);
    const edge = (i: number, side: number, k: number) =>
      side > 0 ? left[2 * i + k] : 2 * xy[2 * i + k] - left[2 * i + k];
    for (let i = 0; i < n - 1; i++) {
      const e0 = f.e[i] / 100;
      const e1 = f.e[i + 1] / 100;
      if (e0 <= 0 && e1 <= 0) continue;
      const seg = [
        edge(i, 1, 0),
        edge(i, 1, 1),
        edge(i, -1, 0),
        edge(i, -1, 1),
        e0,
        edge(i + 1, 1, 0),
        edge(i + 1, 1, 1),
        edge(i + 1, -1, 0),
        edge(i + 1, -1, 1),
        e1
      ];
      slabs.push(...seg);
      tops.push(...seg);
      for (const side of [1, -1]) {
        const ax = edge(i, side, 0);
        const ay = edge(i, side, 1);
        const dx = edge(i + 1, side, 0) - ax;
        const dy = edge(i + 1, side, 1) - ay;
        const len = Math.hypot(dx, dy);
        if (len < 0.01) continue;
        runs.push(
          ax,
          ay,
          e0,
          ax + dx,
          ay + dy,
          e1,
          (-dy / len) * side,
          (dx / len) * side,
          FOOT_Y
        );
      }
    }
  });
  return { runs, slabs, tops };
};

type Corner = [x: number, y: number, z: number, lift: number];

// Flat-shaded triangles with a lift per corner.
class Solid {
  pos: number[] = [];
  nrm: number[] = [];
  lift: number[] = [];

  // Adds a triangle, flipped if needed so its face points along n (scene space).
  tri(a: Corner, b: Corner, c: Corner, nx: number, ny: number, nz: number) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    if (cx * nx + cy * ny + cz * nz < 0) [b, c] = [c, b];
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nrm.push(nx, ny, nz);
      this.lift.push(p[3]);
    }
  }

  // Corners in order around the quad.
  quad(
    a: Corner,
    b: Corner,
    c: Corner,
    d: Corner,
    nx: number,
    ny: number,
    nz: number
  ) {
    this.tri(a, b, c, nx, ny, nz);
    this.tri(a, c, d, nx, ny, nz);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    setLift(g, this.lift);
    g.computeBoundingSphere();
    return g;
  }
}

// Map point at height h with lift e, in scene space.
const at = (x: number, y: number, h: number, e: number): Corner => [
  x,
  h,
  -y,
  e
];

const parapetHeight = (e: number) =>
  PARAPET_H * Math.min(1, Math.max(e, 0) / PARAPET_RAMP);

// Unit direction of the bridge line nearest to (x, y), in map space.
const bridgeDirection = (bridges: CityBridge[], x: number, y: number) => {
  let best = Infinity;
  let ux = 1;
  let uy = 0;
  bridges.forEach(b => {
    for (let i = 0; i + 3 < b.p.length; i += 2) {
      const ax = b.p[i] / 10;
      const ay = b.p[i + 1] / 10;
      const dx = b.p[i + 2] / 10 - ax;
      const dy = b.p[i + 3] / 10 - ay;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      const t = Math.min(
        Math.max(((x - ax) * dx + (y - ay) * dy) / len2, 0),
        1
      );
      const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
      if (d < best) {
        best = d;
        const len = Math.sqrt(len2);
        ux = dx / len;
        uy = dy / len;
      }
    }
  });
  return [ux, uy];
};

/*
 * The bridge meshes for a side depth (m below the deck surface): deck sides plus the
 * underside (it casts the deck's shadow), parapets, and pillars from the ground up into the
 * deck. Pillars come as [x, y, lift %, ...] in decimeters, standing square to the nearest bridge.
 */
export const buildBridges = (
  outline: DeckOutline,
  pillars: number[],
  bridges: CityBridge[],
  depth: number
) => {
  const sides = new Solid();
  const parapets = new Solid();
  const posts = new Solid();
  const r = outline.runs;
  for (let o = 0; o < r.length; o += 9) {
    const [ax, ay, ea, bx, by, eb, nx, ny, top] = r.slice(o, o + 9);
    const sx = nx;
    const sz = -ny;
    sides.quad(
      at(ax, ay, top, ea),
      at(bx, by, top, eb),
      at(bx, by, top - depth, eb),
      at(ax, ay, top - depth, ea),
      sx,
      0,
      sz
    );
    // parapet: outer face over the deck side, inner face, top
    const ha = top + parapetHeight(ea);
    const hb = top + parapetHeight(eb);
    const ix = -nx * PARAPET_W;
    const iy = -ny * PARAPET_W;
    parapets.quad(
      at(ax, ay, top, ea),
      at(bx, by, top, eb),
      at(bx, by, hb, eb),
      at(ax, ay, ha, ea),
      sx,
      0,
      sz
    );
    parapets.quad(
      at(ax + ix, ay + iy, top, ea),
      at(bx + ix, by + iy, top, eb),
      at(bx + ix, by + iy, hb, eb),
      at(ax + ix, ay + iy, ha, ea),
      -sx,
      0,
      -sz
    );
    parapets.quad(
      at(ax, ay, ha, ea),
      at(bx, by, hb, eb),
      at(bx + ix, by + iy, hb, eb),
      at(ax + ix, ay + iy, ha, ea),
      0,
      1,
      0
    );
  }

  // underside, facing down
  const s = outline.slabs;
  const bottom = DECK_Y - depth;
  for (let o = 0; o < s.length; o += 10) {
    sides.quad(
      at(s[o], s[o + 1], bottom, s[o + 4]),
      at(s[o + 2], s[o + 3], bottom, s[o + 4]),
      at(s[o + 7], s[o + 8], bottom, s[o + 9]),
      at(s[o + 5], s[o + 6], bottom, s[o + 9]),
      0,
      -1,
      0
    );
  }

  // pillars: four faces from the ground (no lift) up into the deck (full lift)
  const h = bottom + PILLAR_IN;
  const half = PILLAR / 2;
  for (let o = 0; o + 2 < pillars.length; o += 3) {
    const x = pillars[o] / 10;
    const y = pillars[o + 1] / 10;
    const e = pillars[o + 2] / 100;
    const [ux, uy] = bridgeDirection(bridges, x, y);
    // corners counter-clockwise: front right, front left, back left, back right
    const cx = [
      x + (ux + uy) * half,
      x + (ux - uy) * half,
      x + (-ux - uy) * half,
      x + (-ux + uy) * half
    ];
    const cy = [
      y + (uy - ux) * half,
      y + (uy + ux) * half,
      y + (-uy + ux) * half,
      y + (-uy - ux) * half
    ];
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4;
      // outward normal of the face from corner k to m
      const fx = (cx[k] + cx[m]) / 2 - x;
      const fy = (cy[k] + cy[m]) / 2 - y;
      const fl = Math.hypot(fx, fy);
      posts.quad(
        at(cx[k], cy[k], 0, 0),
        at(cx[m], cy[m], 0, 0),
        at(cx[m], cy[m], h, e),
        at(cx[k], cy[k], h, e),
        fx / fl,
        0,
        -fy / fl
      );
    }
  }

  return {
    sides: sides.geometry(),
    parapets: parapets.geometry(),
    pillars: posts.geometry()
  };
};

// The footbridges' walking surface, facing up, with a lift per corner.
export const footTops = (tops: number[]) => {
  const top = new Solid();
  for (let o = 0; o < tops.length; o += 10) {
    top.quad(
      at(tops[o], tops[o + 1], FOOT_Y, tops[o + 4]),
      at(tops[o + 2], tops[o + 3], FOOT_Y, tops[o + 4]),
      at(tops[o + 7], tops[o + 8], FOOT_Y, tops[o + 9]),
      at(tops[o + 5], tops[o + 6], FOOT_Y, tops[o + 9]),
      0,
      1,
      0
    );
  }
  return top.geometry();
};
