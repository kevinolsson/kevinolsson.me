import * as THREE from "three";

/*
 * public/stockholm/city.json stores coordinates in decimeters: x = east, y = north.
 * Scene space is meters: x = east, y = up, z = south (so north is -z).
 */

type Ring = number[];
type PolygonRings = Ring[];

export interface CityBuilding {
  h: number;
  mh: number;
  r: PolygonRings;
}

export interface CityStop {
  id: string;
  name: string;
  years: string;
  color: string;
  x: number;
  y: number;
  building: number;
}

export interface CityData {
  bounds: [number, number, number, number];
  stops: CityStop[];
  buildings: CityBuilding[];
  water: PolygonRings[];
  green: PolygonRings[];
  roads: PolygonRings[];
  paths: PolygonRings[];
}

export interface Hero extends CityStop {
  geometry: THREE.BufferGeometry;
  center: [number, number];
  height: number;
}

export interface CityScene {
  buildings: THREE.BufferGeometry;
  water: THREE.BufferGeometry;
  green: THREE.BufferGeometry;
  paths: THREE.BufferGeometry;
  roads: THREE.BufferGeometry;
  heroes: Hero[];
  bounds: { cx: number; cz: number; w: number; d: number };
}

type Vec3 = [number, number, number];

const ringToVec2 = (flat: Ring): THREE.Vector2[] => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    pts.push(new THREE.Vector2(flat[i] / 10, flat[i + 1] / 10));
  }
  return pts;
};

const signedArea = (pts: THREE.Vector2[]): number => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
};

// Outer ring counter-clockwise, holes clockwise.
const normalizePolygon = (rings: PolygonRings) => {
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

class Builder {
  pos: number[] = [];
  nrm: number[] = [];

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
    this.pos.push(...a, ...b, ...c);
    this.nrm.push(...n, ...n, ...n);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const addFlat = (builder: Builder, rings: PolygonRings, y: number) => {
  const { outer, holes } = normalizePolygon(rings);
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

const addBuilding = (builder: Builder, b: CityBuilding) => {
  const { outer, holes } = normalizePolygon(b.r);
  if (outer.length < 3) return;
  const top = Math.max(b.mh + 0.5, b.h);
  const bot = b.mh;
  addFlat(builder, b.r, top);
  // Outer ring is CCW, so the outward normal of edge p->q is (dy, -dx) in map space.
  const walls = (ring: THREE.Vector2[]) => {
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      const q = ring[(i + 1) % ring.length];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy);
      if (len < 0.05) continue;
      const n: Vec3 = [dy / len, 0, dx / len];
      const pb: Vec3 = [p.x, bot, -p.y];
      const qb: Vec3 = [q.x, bot, -q.y];
      const qt: Vec3 = [q.x, top, -q.y];
      const pt: Vec3 = [p.x, top, -p.y];
      builder.tri(pb, qb, qt, n);
      builder.tri(pb, qt, pt, n);
    }
  };
  walls(outer);
  holes.forEach(walls);
};

export const buildCity = (city: CityData): CityScene => {
  const heroIdx = new Set(city.stops.map(s => s.building));
  const bld = new Builder();
  city.buildings.forEach((b, i) => {
    if (!heroIdx.has(i)) addBuilding(bld, b);
  });

  const layer = (list: PolygonRings[], y: number) => {
    const g = new Builder();
    list.forEach(rings => addFlat(g, rings, y));
    return g.geometry();
  };

  const heroes: Hero[] = city.stops.map(s => {
    const g = new Builder();
    const b = city.buildings[s.building];
    addBuilding(g, b);
    const pts = ringToVec2(b.r[0]);
    const c = pts
      .reduce((acc, p) => acc.add(p), new THREE.Vector2())
      .divideScalar(pts.length);
    return { ...s, geometry: g.geometry(), center: [c.x, -c.y], height: b.h };
  });

  const [x0, y0, x1, y1] = city.bounds.map(v => v / 10);
  return {
    buildings: bld.geometry(),
    water: layer(city.water, 0.3),
    green: layer(city.green, 0.6),
    paths: layer(city.paths, 0.8),
    roads: layer(city.roads, 1.0),
    heroes,
    bounds: {
      cx: (x0 + x1) / 2,
      cz: -(y0 + y1) / 2,
      w: x1 - x0,
      d: y1 - y0
    }
  };
};
