import * as THREE from "three";

/*
 * Unit shapes for the boats, scaled per part. Local x points to the bow, y up, z to starboard.
 * Flat-shaded and closed, so they light and cast shadows like the buildings.
 */

type V3 = [number, number, number];

// Collects convex faces, each turned to face `out`, into one flat-shaded geometry.
class Solid {
  pos: number[] = [];
  face(pts: V3[], out: V3) {
    for (let i = 1; i + 1 < pts.length; i++) {
      const a = pts[0];
      let b = pts[i];
      let c = pts[i + 1];
      const ux = b[0] - a[0];
      const uy = b[1] - a[1];
      const uz = b[2] - a[2];
      const vx = c[0] - a[0];
      const vy = c[1] - a[1];
      const vz = c[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      if (nx * out[0] + ny * out[1] + nz * out[2] < 0) [b, c] = [c, b];
      this.pos.push(...a, ...b, ...c);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.computeVertexNormals();
    return g;
  }
}

// Straight-sided prism from a convex outline in the xz plane, y 0..1.
const prism = (outline: [number, number][]) => {
  const s = new Solid();
  const n = outline.length;
  const cx = outline.reduce((a, p) => a + p[0], 0) / n;
  const cz = outline.reduce((a, p) => a + p[1], 0) / n;
  for (let i = 0; i < n; i++) {
    const [px, pz] = outline[i];
    const [qx, qz] = outline[(i + 1) % n];
    const out: V3 = [(px + qx) / 2 - cx, 0, (pz + qz) / 2 - cz];
    s.face(
      [
        [px, 0, pz],
        [qx, 0, qz],
        [qx, 1, qz],
        [px, 1, pz]
      ],
      out
    );
  }
  s.face(
    outline.map(([x, z]): V3 => [x, 1, z]),
    [0, 1, 0]
  );
  s.face(
    outline.map(([x, z]): V3 => [x, 0, z]),
    [0, -1, 0]
  );
  return s.geometry();
};

// Hull: square stern, straight sides, pointed bow. 1 long, 1 wide, 1 high.
export const HULL_GEOMETRY = prism([
  [-0.5, -0.45],
  [-0.3, -0.5],
  [0.12, -0.5],
  [0.34, -0.36],
  [0.5, 0],
  [0.34, 0.36],
  [0.12, 0.5],
  [-0.3, 0.5],
  [-0.5, 0.45]
]);

// Box sitting on y = 0, centered in x and z.
export const BOX_GEOMETRY = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

// Round chimney, 1 across and 1 high.
export const CYL_GEOMETRY = new THREE.CylinderGeometry(
  0.5,
  0.5,
  1,
  10
).translate(0, 0.5, 0);

// Sail: a thin right triangle with its luff on the mast (x = 0) and its foot running aft.
export const SAIL_GEOMETRY = (() => {
  const s = new Solid();
  const tri: [number, number][] = [
    [0, 0],
    [0, 1],
    [-1, 0]
  ];
  const cx = -1 / 3;
  const cy = 1 / 3;
  s.face(
    tri.map(([x, y]): V3 => [x, y, 0.5]),
    [0, 0, 1]
  );
  s.face(
    tri.map(([x, y]): V3 => [x, y, -0.5]),
    [0, 0, -1]
  );
  for (let i = 0; i < 3; i++) {
    const [px, py] = tri[i];
    const [qx, qy] = tri[(i + 1) % 3];
    s.face(
      [
        [px, py, -0.5],
        [qx, qy, -0.5],
        [qx, qy, 0.5],
        [px, py, 0.5]
      ],
      [(px + qx) / 2 - cx, (py + qy) / 2 - cy, 0]
    );
  }
  return s.geometry();
})();

export type WakeShape = "V + trail" | "V" | "trail" | "wedge";
export const WAKE_SHAPES: WakeShape[] = ["V + trail", "V", "trail", "wedge"];

/*
 * Flat wake behind the stern (x = 0) running back to x = -1, 1 wide at its end.
 * V: two arms that start beside the hull and taper off. Trail: the prop wash down the middle.
 * Wedge: one solid chevron, the bold version for far zooms.
 */
const wake = (shape: WakeShape) => {
  const s = new Solid();
  const up: V3 = [0, 1, 0];
  // arms: start half-offset, thickness at the start and at the end
  const b = 0.14;
  const t0 = 0.15;
  const t1 = 0.04;
  if (shape === "wedge") {
    for (const side of [-1, 1])
      s.face(
        [
          [0.04, 0, 0],
          [0.04, 0, side * (b + t0 / 2)],
          [-1, 0, side * 0.5],
          [-0.6, 0, 0]
        ],
        up
      );
    return s.geometry();
  }
  if (shape !== "V") {
    const a = 0.12;
    s.face(
      [
        [0.04, 0, -a],
        [0.04, 0, a],
        [-0.55, 0, 0]
      ],
      up
    );
  }
  if (shape !== "trail") {
    for (const side of [-1, 1]) {
      const end = 0.5 - t1 / 2;
      s.face(
        [
          [0, 0, side * (b - t0 / 2)],
          [0, 0, side * (b + t0 / 2)],
          [-1, 0, side * (end + t1 / 2)],
          [-1, 0, side * (end - t1 / 2)]
        ],
        up
      );
    }
  }
  return s.geometry();
};

export const WAKE_GEOMETRY: Record<WakeShape, THREE.BufferGeometry> = {
  "V + trail": wake("V + trail"),
  V: wake("V"),
  trail: wake("trail"),
  wedge: wake("wedge")
};
