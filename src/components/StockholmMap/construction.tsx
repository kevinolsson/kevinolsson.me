import React from "react";
import * as THREE from "three";

/*
 * Construction site pieces the exaggerated workplaces share: one scaffold that wraps a building
 * made of several parts, tower cranes and trucks. Everything is placed in scene meters
 * (x east, z south); instance lists are ordered level by level so a build can show the first
 * k levels by setting the instance count.
 */

export type XZ = [number, number];

// Instance list: a matrix and a color index per instance; cum[k] = instances in the first k levels.
export interface Instances {
  matrices: Float32Array;
  colors: Uint8Array;
  cum: number[];
}
export class InstanceList {
  private m: number[] = [];
  private c: number[] = [];
  private cum: number[] = [0];
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private mat = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private scl = new THREE.Vector3();
  // a unit box at x, y, z sized sx, sy, sz, turned ry about y after tilting rz about z
  add(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    ry = 0,
    rz = 0
  ) {
    this.e.set(0, ry, rz, "YXZ");
    this.q.setFromEuler(this.e);
    this.mat.compose(this.pos.set(x, y, z), this.q, this.scl.set(sx, sy, sz));
    for (const v of this.mat.elements) this.m.push(v);
    this.c.push(color);
  }
  level() {
    this.cum.push(this.c.length);
  }
  done(): Instances {
    return {
      matrices: new Float32Array(this.m),
      colors: new Uint8Array(this.c),
      cum: this.cum
    };
  }
}

// Copy an instance list into a mesh (the build sets how many show).
export const fillInstances = (
  mesh: THREE.InstancedMesh | null,
  list: Instances,
  colors: THREE.Color[]
) => {
  if (!mesh) return;
  mesh.instanceMatrix.array.set(list.matrices);
  mesh.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < list.colors.length; i++)
    mesh.setColorAt(i, colors[list.colors[i]]);
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
};

export const ringArea = (r: XZ[]) => {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, z0] = r[i];
    const [x1, z1] = r[(i + 1) % r.length];
    a += x0 * z1 - x1 * z0;
  }
  return a / 2;
};

// Outward unit normal of the edge a -> b of a ring with the given winding sign.
const outward = (a: XZ, b: XZ, sign: number): XZ => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  return [(sign * dz) / len, (-sign * dx) / len];
};

// The ring pushed out by d (mitred corners, limited on sharp ones).
export const offsetRing = (ring: XZ[], d: number): XZ[] => {
  const n = ring.length;
  const sign = Math.sign(ringArea(ring)) || 1;
  return ring.map((p, i) => {
    const prev = ring[(i - 1 + n) % n];
    const next = ring[(i + 1) % n];
    const n1 = outward(prev, p, sign);
    const n2 = outward(p, next, sign);
    let bx = n1[0] + n2[0];
    let bz = n1[1] + n2[1];
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl;
    bz /= bl;
    const m = d / Math.max(0.35, bx * n1[0] + bz * n1[1]);
    return [p[0] + bx * m, p[1] + bz * m];
  });
};

export const inRing = (x: number, z: number, ring: XZ[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i];
    const [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi)
      inside = !inside;
  }
  return inside;
};

// A building part the scaffold wraps: its footprint ring, its final roof height and where it
// stands (0 the ground; a part on a roof stands on that roof).
export interface ScaffoldPart {
  ring: XZ[];
  top: number;
  base?: number;
  // takes up room (others' scaffold gives way to it) but gets none of its own
  bare?: boolean;
}

/*
 * One scaffold around a building made of parts: a line of poles `out` meters off the walls,
 * leaving out the stretches that run into another part (at the heights that part has), so the
 * parts read as one building. Each lift (`lift` m, two per floor) has its poles, ledgers, walk
 * boards every `boardsEvery` lifts, and braces on every third bay. Every part's scaffold runs
 * from its base to a lift above its own roof. Lifts are counted from the ground for all parts,
 * so a build shows the first k lifts of everything by one instance count.
 * Color 0 is steel, color 1 is boards.
 */
export const scaffoldAround = (
  parts: ScaffoldPart[],
  lift: number,
  out: number,
  spacing = 3,
  boardsEvery = 2
) => {
  const keepOut = parts.map(p => offsetRing(p.ring, out - 0.15));
  // the other parts a point is inside of
  const within = (x: number, z: number, pi: number) =>
    keepOut.flatMap((r, oi) => (oi !== pi && inRing(x, z, r) ? [oi] : []));
  // is a point blocked at height y by another part standing there?
  const blocked = (ins: number[], y: number) =>
    ins.some(oi => y >= (parts[oi].base ?? 0) - 0.01 && y < parts[oi].top);
  interface Pole {
    x: number;
    z: number;
    part: number;
    ins: number[];
  }
  interface Bay {
    a: XZ;
    b: XZ;
    n: XZ;
    part: number;
    brace: boolean;
    ins: number[];
  }
  const poles: Pole[] = [];
  const bays: Bay[] = [];
  parts.forEach((part, pi) => {
    if (part.bare) return;
    const line = offsetRing(part.ring, out);
    const sign = Math.sign(ringArea(line)) || 1;
    const pts: XZ[] = [];
    for (let i = 0; i < line.length; i++) {
      const a = line[i];
      const b = line[(i + 1) % line.length];
      const k = Math.max(
        1,
        Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing)
      );
      for (let j = 0; j < k; j++)
        pts.push([
          a[0] + ((b[0] - a[0]) * j) / k,
          a[1] + ((b[1] - a[1]) * j) / k
        ]);
    }
    const ins = pts.map(([x, z]) => within(x, z, pi));
    pts.forEach(([x, z], i) => poles.push({ x, z, part: pi, ins: ins[i] }));
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      bays.push({
        a: pts[i],
        b: pts[j],
        n: outward(pts[i], pts[j], sign),
        part: pi,
        brace: i % 3 === 0,
        ins: [...new Set([...ins[i], ...ins[j]])]
      });
    }
  });
  const from = parts.map(p => Math.floor((p.base ?? 0) / lift + 1e-6));
  const to = parts.map(p => Math.ceil((p.top + 1) / lift));
  const list = new InstanceList();
  const most = Math.max(0, ...to);
  for (let k = 0; k < most; k++) {
    const y0 = k * lift;
    const on = (part: number) => k >= from[part] && k < to[part];
    for (const p of poles)
      if (on(p.part) && !blocked(p.ins, y0 + lift / 2))
        list.add(p.x, y0 + lift / 2, p.z, 0.18, lift, 0.18, 0);
    for (const bay of bays) {
      if (!on(bay.part) || blocked(bay.ins, y0 + lift / 2)) continue;
      const [ax, az] = bay.a;
      const [bx, bz] = bay.b;
      const len = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(-(bz - az), bx - ax);
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const j = k - from[bay.part];
      list.add(mx, y0 + lift - 0.1, mz, len, 0.12, 0.12, 0, yaw);
      if (j % boardsEvery === 0)
        list.add(
          mx - (bay.n[0] * out) / 2,
          y0 + 0.06,
          mz - (bay.n[1] * out) / 2,
          len,
          0.1,
          out - 0.25,
          1,
          yaw
        );
      if (bay.brace && j % 2 === 1)
        list.add(
          mx + bay.n[0] * 0.1,
          y0 + lift / 2,
          mz + bay.n[1] * 0.1,
          Math.hypot(len, lift),
          0.1,
          0.1,
          0,
          yaw,
          Math.atan2(lift, len)
        );
    }
    list.level();
  }
  return { ...list.done(), levels: most };
};

// Tower crane mast, section by section: four corner posts and a diagonal on each face.
const MAST = 3;
const MAST_W = 2.2;
export const craneMast = (height: number) => {
  const list = new InstanceList();
  const sections = Math.ceil(height / MAST);
  const h = MAST_W / 2;
  const a = Math.atan2(MAST, MAST_W);
  const len = Math.hypot(MAST, MAST_W);
  for (let k = 0; k < sections; k++) {
    const yc = k * MAST + MAST / 2;
    for (const [x, z] of [
      [h, h],
      [-h, h],
      [h, -h],
      [-h, -h]
    ])
      list.add(x, yc, z, 0.24, MAST, 0.24, 0);
    const s = k % 2 ? 1 : -1;
    list.add(0, yc, h, len, 0.14, 0.14, 0, 0, s * a);
    list.add(0, yc, -h, len, 0.14, 0.14, 0, 0, -s * a);
    list.add(h, yc, 0, len, 0.14, 0.14, 0, Math.PI / 2, s * a);
    list.add(-h, yc, 0, len, 0.14, 0.14, 0, Math.PI / 2, -s * a);
    list.level();
  }
  return { ...list.done(), height: sections * MAST };
};

// What a build moves on a crane each step.
export interface CraneRig {
  mast: THREE.InstancedMesh | null;
  top: THREE.Group | null;
  trolley: THREE.Group | null;
  cable: THREE.Mesh | null;
  sections: number[];
  height: number;
}
export const craneRig = (): CraneRig => ({
  mast: null,
  top: null,
  trolley: null,
  cable: null,
  sections: [0],
  height: 0
});

/*
 * Show a crane: `up` 0..1 of its mast built (the jib only on a full mast), the jib turned to yaw
 * (local +x points along it), the trolley `reach` out and the hook hanging down to hookY.
 */
export const setCrane = (
  rig: CraneRig,
  up: number,
  yaw: number,
  reach: number,
  hookY: number
) => {
  const n = rig.sections.length - 1;
  const on = Math.max(0, Math.min(n, Math.ceil(up * n)));
  if (rig.mast) rig.mast.count = rig.sections[on];
  if (!rig.top) return;
  rig.top.visible = n > 0 && on >= n;
  rig.top.rotation.y = yaw;
  if (rig.trolley) rig.trolley.position.x = reach;
  if (rig.cable) {
    const len = Math.max(0.5, rig.height - hookY);
    rig.cable.scale.y = len;
    rig.cable.position.y = -len / 2;
  }
};

export const Crane = ({
  position,
  height,
  jib,
  color,
  rig,
  unitBox
}: {
  position: [number, number, number];
  height: number;
  jib: number;
  color: string;
  rig: CraneRig;
  unitBox: THREE.BufferGeometry;
}) => {
  const mast = React.useMemo(() => craneMast(height), [height]);
  const mastRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    fillInstances(mastRef.current, mast, [new THREE.Color(color)]);
    rig.mast = mastRef.current;
    rig.sections = mast.cum;
    rig.height = mast.height;
  }, [mast, color, rig]);
  const H = mast.height;
  return (
    <group position={position}>
      <instancedMesh
        key={mast.colors.length}
        ref={mastRef}
        args={[unitBox, undefined, Math.max(mast.colors.length, 1)]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial />
      </instancedMesh>
      <group
        ref={g => {
          rig.top = g;
        }}
        position={[0, H, 0]}
        visible={false}
      >
        <mesh
          position={[jib / 2 - 1, 0.6, 0]}
          scale={[jib, 1.1, 1.1]}
          geometry={unitBox}
          castShadow
        >
          <meshLambertMaterial color={color} />
        </mesh>
        <mesh
          position={[-5.5, 0.6, 0]}
          scale={[11, 1.1, 1.6]}
          geometry={unitBox}
          castShadow
        >
          <meshLambertMaterial color={color} />
        </mesh>
        <mesh
          position={[-9.5, -0.6, 0]}
          scale={[3, 2.6, 2.4]}
          geometry={unitBox}
          castShadow
        >
          <meshLambertMaterial color="#9EA2A6" />
        </mesh>
        <mesh position={[1.6, -1, 1.5]} scale={[2, 2, 2]} geometry={unitBox}>
          <meshLambertMaterial color={color} />
        </mesh>
        <mesh position={[0, 4, 0]}>
          <coneGeometry args={[1.2, 7, 4]} />
          <meshLambertMaterial color={color} />
        </mesh>
        <group
          ref={g => {
            rig.trolley = g;
          }}
          position={[jib * 0.6, 0, 0]}
        >
          <mesh
            position={[0, -0.3, 0]}
            scale={[1.6, 0.6, 1.6]}
            geometry={unitBox}
          >
            <meshLambertMaterial color="#2B2D31" />
          </mesh>
          <mesh
            ref={m => {
              rig.cable = m;
            }}
            geometry={unitBox}
            scale={[0.1, 10, 0.1]}
          >
            <meshBasicMaterial color="#2B2D31" />
          </mesh>
        </group>
      </group>
    </group>
  );
};

// Paths in map meters (x east, y north), sampled by distance.
export interface Path {
  pts: XZ[];
  cum: number[];
}
export const pathOf = (pts: number[][]): Path => {
  const p = pts.map(([x, y]) => [x, y] as XZ);
  const cum = [0];
  for (let i = 1; i < p.length; i++)
    cum.push(
      cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
    );
  return { pts: p, cum };
};
// map x, y and heading (radians from east) at fraction s along the path
export const along = (path: Path, s: number, out: number[]) => {
  const total = path.cum[path.cum.length - 1];
  const d = THREE.MathUtils.clamp(s, 0, 1) * total;
  let i = 1;
  while (i < path.cum.length - 1 && path.cum[i] < d) i++;
  const [ax, ay] = path.pts[i - 1];
  const [bx, by] = path.pts[i];
  const seg = path.cum[i] - path.cum[i - 1] || 1;
  const t = (d - path.cum[i - 1]) / seg;
  out[0] = ax + (bx - ax) * t;
  out[1] = ay + (by - ay) * t;
  out[2] = Math.atan2(by - ay, bx - ax);
};

export type TruckKind = "mixer" | "dump" | "flatbed";

// One truck, front along +x, standing on y = 0. The mixer drum turns (drumRef).
export const Truck = ({
  kind,
  color,
  groupRef,
  drumRef
}: {
  kind: TruckKind;
  color: string;
  groupRef: React.Ref<THREE.Group>;
  drumRef?: React.Ref<THREE.Group>;
}) => {
  const dark = "#2B2D31";
  return (
    <group ref={groupRef} visible={false}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <boxGeometry args={[9, 0.6, 2.4]} />
        <meshLambertMaterial color={dark} />
      </mesh>
      {[-3, -1.6, 3].map(x => (
        <mesh key={x} position={[x, 0.55, 0]}>
          <boxGeometry args={[1.1, 1.1, 2.6]} />
          <meshLambertMaterial color="#17181A" />
        </mesh>
      ))}
      <mesh position={[3.4, 2.4, 0]} castShadow>
        <boxGeometry args={[2.2, 2.4, 2.5]} />
        <meshLambertMaterial color={color} />
      </mesh>
      <mesh position={[4.52, 2.8, 0]}>
        <boxGeometry args={[0.05, 1, 2.2]} />
        <meshLambertMaterial color="#2E4757" />
      </mesh>
      {kind === "mixer" && (
        <group position={[-1.2, 2.7, 0]} rotation-z={0.22}>
          <group ref={drumRef}>
            <mesh rotation-z={Math.PI / 2} castShadow>
              <cylinderGeometry args={[1.1, 1.35, 5.2, 12]} />
              <meshLambertMaterial color="#EDEDEA" />
            </mesh>
            <mesh rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[1.38, 1.38, 0.6, 12]} />
              <meshLambertMaterial color={color} />
            </mesh>
          </group>
        </group>
      )}
      {kind === "dump" && (
        <group position={[-1.1, 2.3, 0]}>
          <mesh castShadow>
            <boxGeometry args={[5.4, 1.8, 2.5]} />
            <meshLambertMaterial color={color} />
          </mesh>
          <mesh position={[0, 0.95, 0]}>
            <boxGeometry args={[5, 0.2, 2.1]} />
            <meshLambertMaterial color="#8A7458" />
          </mesh>
        </group>
      )}
      {kind === "flatbed" && (
        <group position={[-1.1, 1.4, 0]}>
          {[0, 1, 2].map(i => (
            <mesh
              key={i}
              position={[0, 0.35 + i * 0.5, (i - 1) * 0.6]}
              castShadow
            >
              <boxGeometry args={[5.6, 0.45, 0.45]} />
              <meshLambertMaterial color="#9C4A2F" />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
};
