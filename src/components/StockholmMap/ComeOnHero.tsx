import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { folder, useControls } from "leva";
import { Font, FontData } from "three/examples/jsm/loaders/FontLoader.js";
import fontJson from "./heroFont.json";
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

/*
 * ComeOn, exaggerated (from Kevin's sketch): a dark grey tower with a grid of windows, the
 * COMEON! logo raised in brand green on the face toward the camera, a green pennant flag on the
 * roof, and a giant roulette wheel in ComeOn colors on the ground in front of it (a drum as tall
 * as the block next door, the wheel on top). Arriving plays a construction timelapse: scaffolding
 * climbs the old building, it is swapped for the tower, which stacks its new floors, a crane
 * swings, trucks drive in and park, the drum rises ring by ring and the wheel pops on, the logo
 * letters pop out one by one, the flag goes up and the site is cleared again. Leaving plays it
 * backwards.
 * Owns the "ComeOn" Tweak folder.
 */

const BRAND = "#39F56A";
const font = new Font(fontJson as unknown as FontData);

// Steps along the build progress p (0 the plain city building, 1 done).
const SCAFFOLD_UP = 0.12;
const GROW_TO = 0.42;
const DRUM_FROM = 0.2;
const DRUM_TO = 0.5;
const WHEEL_AT = 0.52;
const LOGO_FROM = 0.58;
const LOGO_TO = 0.74;
const FLAG_AT = 0.76;
const SCAFFOLD_DOWN_FROM = 0.8;
const SCAFFOLD_DOWN_TO = 0.94;
const CRANE_UP = 0.06;
const CRANE_DOWN_FROM = 0.86;
const CRANE_DOWN_TO = 0.95;
const DRUM_STEP = 3; // the drum rises in rings this tall (m)

const LEVEL = 2; // scaffold level (m)
const SCAFFOLD_OUT = 1.6; // scaffold line out from the walls (m)
const MAST = 3; // crane mast section (m)
const MAST_W = 2.2;
const POCKETS = 37;
const ROAD_Y = 1.0;
// spring slots
const PIN = 0;
const WHEEL = 1;
const FLAG = 2;
const LETTERS = 3;

/*
 * Truck routes in map meters (x east, y north), on Hagastaden's streets around the site: up the
 * street that runs west of the slab next door (16557), parking along its east side where the
 * camera sees them, then on north and east along the street behind the tower. Each spot is
 * x, y, heading (° from east) and the route in and out of it.
 */
const IN_FROM = [
  [-824, 1725],
  [-827, 1733]
];
const OUT_TO = [
  [-882, 1851],
  [-875, 1857],
  [-863, 1862],
  [-842, 1869],
  [-775, 1880],
  [-761, 1916]
];
const SPOTS = [
  {
    at: [-879.5, 1849, 90],
    in: [...IN_FROM, [-877, 1836], [-881, 1843]],
    out: OUT_TO
  },
  {
    at: [-869.8, 1827.1, 116],
    in: IN_FROM,
    out: [[-877, 1836], [-882, 1845], ...OUT_TO]
  },
  {
    at: [-863.8, 1814.1, 116],
    in: IN_FROM,
    out: [[-877, 1836], [-882, 1845], ...OUT_TO]
  }
];
const TRUCKS = ["mixer", "dump", "flatbed"] as const;
type TruckKind = (typeof TRUCKS)[number];

const useComeOnControls = () =>
  useControls("ComeOn", {
    Tower: folder(
      {
        height: { value: 50, min: 20, max: 100, step: 1, label: "height (m)" },
        floor: { value: 4.2, min: 3, max: 8, step: 0.1, label: "floor (m)" },
        bay: {
          value: 4.4,
          min: 2,
          max: 10,
          step: 0.1,
          label: "window bay (m)"
        },
        body: { value: "#33363B", label: "walls" },
        trim: { value: "#4A4E55", label: "roof edge" },
        glass: { value: "#8FA9BA", label: "windows" },
        lit: { value: "#FFE3A3", label: "lit windows" },
        litShare: {
          value: 0.18,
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
        text: "COMEON!",
        logoColor: { value: BRAND, label: "color" },
        logoWidth: {
          value: 34,
          min: 8,
          max: 60,
          step: 0.5,
          label: "width (m)"
        },
        logoDepth: {
          value: 1.4,
          min: 0.2,
          max: 5,
          step: 0.1,
          label: "raised (m)"
        },
        logoGlow: { value: 0.35, min: 0, max: 1, step: 0.01, label: "glow" },
        logoSlant: {
          value: 6,
          min: -10,
          max: 30,
          step: 0.5,
          label: "extra slant (°)"
        },
        logoTilt: {
          value: 3,
          min: -15,
          max: 15,
          step: 0.5,
          label: "tilt (°)"
        },
        logoTop: {
          value: 3.5,
          min: 0,
          max: 30,
          step: 0.5,
          label: "below roof (m)"
        },
        spacing: {
          value: -0.02,
          min: -0.2,
          max: 0.3,
          step: 0.01,
          label: "letter spacing"
        }
      },
      { collapsed: true }
    ),
    Roulette: folder(
      {
        wheel: { value: true, label: "giant roulette" },
        radius: { value: 30, min: 6, max: 70, step: 0.5, label: "radius (m)" },
        drum: { value: 24, min: 2, max: 70, step: 0.5, label: "height (m)" },
        gap: {
          value: 0,
          min: -30,
          max: 80,
          step: 0.5,
          label: "out from tower (m)"
        },
        shift: {
          value: 3,
          min: -80,
          max: 80,
          step: 0.5,
          label: "along tower (m)"
        },
        drumColor: { value: "#1E2024", label: "drum" },
        rim: { value: BRAND, label: "rim and band" },
        pocketA: { value: BRAND, label: "pockets" },
        pocketB: { value: "#16181B", label: "pockets 2" },
        zero: { value: "#FFFFFF", label: "zero pocket" },
        cone: { value: "#E4E7EA", label: "cone" },
        rpm: { value: 2.5, min: 0, max: 30, step: 0.5, label: "spin (rpm)" },
        ball: true
      },
      { collapsed: true }
    ),
    Flag: folder(
      {
        flag: true,
        flagColor: { value: BRAND, label: "color" },
        pole: { value: 11, min: 2, max: 30, step: 0.5, label: "pole (m)" },
        flagSize: { value: 6, min: 1, max: 20, step: 0.5, label: "flag (m)" }
      },
      { collapsed: true }
    ),
    Construction: folder(
      {
        buildTime: {
          value: 2.5,
          min: 0.5,
          max: 15,
          step: 0.1,
          label: "build (s)"
        },
        downTime: {
          value: 1.5,
          min: 0.3,
          max: 15,
          step: 0.1,
          label: "take down (s)"
        },
        steps: {
          value: 10,
          min: 0,
          max: 30,
          step: 1,
          label: "steps per second (0 smooth)"
        },
        bounce: { value: 0.6, min: 0, max: 1, step: 0.05, label: "pop bounce" },
        popSpeed: {
          value: 2.5,
          min: 0.5,
          max: 8,
          step: 0.1,
          label: "pop speed (Hz)"
        },
        scaffold: true,
        steel: { value: "#C9CED3", label: "scaffold" },
        boards: { value: "#D99A4E", label: "boards" },
        crane: true,
        craneColor: { value: "#F2B705", label: "crane" },
        trucks: true,
        truckColor: { value: "#F2B705", label: "trucks" }
      },
      { collapsed: true }
    )
  });
type ComeOnConfig = ReturnType<typeof useComeOnControls>;

// The tower's own frame: centered on the footprint, local x along its long side, local z out of
// the long side that faces the camera.
interface Frame {
  cx: number;
  cz: number;
  rot: number;
  L: number;
  D: number;
}
const frameOf = (b: CityBuilding, azimuth: number): Frame => {
  const { outer } = normalizePolygon(b.r);
  let a = 0;
  let longest = 0;
  for (let i = 0; i < outer.length; i++) {
    const p = outer[i];
    const q = outer[(i + 1) % outer.length];
    const len = p.distanceTo(q);
    if (len > longest) {
      longest = len;
      a = Math.atan2(q.y - p.y, q.x - p.x);
    }
  }
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const p of outer) {
    const u = p.x * ux + p.y * uy;
    const v = -p.x * uy + p.y * ux;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  const um = (u0 + u1) / 2;
  const vm = (v0 + v1) / 2;
  const mx = um * ux - vm * uy;
  const my = um * uy + vm * ux;
  // rotation.y = rot turns local x to map (cos rot, sin rot) and local z to scene (sin rot, cos rot)
  let rot = a;
  if (Math.cos(rot - azimuth) < 0) rot += Math.PI;
  return { cx: mx, cz: -my, rot, L: u1 - u0, D: v1 - v0 };
};

// Instance list: per instance a matrix and a color index; cum[k] = instances in the first k levels.
interface Instances {
  matrices: Float32Array;
  colors: Uint8Array;
  cum: number[];
}
class InstanceList {
  private m: number[] = [];
  private c: number[] = [];
  cum: number[] = [0];
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private mat = new THREE.Matrix4();
  private pos = new THREE.Vector3();
  private scl = new THREE.Vector3();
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
    this.m.push(...this.mat.elements);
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

// Windows on all four faces, floor by floor, leaving the logo's band on the front face clear.
const towerWindows = (
  f: Frame,
  floors: number,
  fh: number,
  bay: number,
  litShare: number,
  logo: { x0: number; x1: number; y0: number; y1: number }
) => {
  const list = new InstanceList();
  const faces = [
    { len: f.L, out: f.D / 2, ry: 0, along: "x", sign: 1 },
    { len: f.L, out: f.D / 2, ry: 0, along: "x", sign: -1 },
    { len: f.D, out: f.L / 2, ry: Math.PI / 2, along: "z", sign: 1 },
    { len: f.D, out: f.L / 2, ry: Math.PI / 2, along: "z", sign: -1 }
  ];
  let n = 0;
  for (let k = 0; k < floors; k++) {
    const y = (k + 0.55) * fh;
    for (let fi = 0; fi < faces.length; fi++) {
      const face = faces[fi];
      const cols = Math.max(1, Math.round(face.len / bay));
      const step = face.len / cols;
      for (let j = 0; j < cols; j++) {
        const t = -face.len / 2 + (j + 0.5) * step;
        if (
          fi === 0 &&
          t > logo.x0 &&
          t < logo.x1 &&
          y > logo.y0 &&
          y < logo.y1
        )
          continue;
        const w = step * 0.62;
        const h = fh * 0.55;
        const lit = hash(n++, 91) < litShare ? 1 : 0;
        if (face.along === "x")
          list.add(t, y, face.sign * (face.out + 0.05), w, h, 0.4, lit);
        else
          list.add(
            face.sign * (face.out + 0.05),
            y,
            t,
            w,
            h,
            0.4,
            lit,
            face.ry
          );
      }
    }
    list.level();
  }
  return list.done();
};

// Scaffolding around the tower, level by level: poles, ledgers, boards and braces.
const scaffolding = (f: Frame, height: number) => {
  const list = new InstanceList();
  const hx = f.L / 2 + SCAFFOLD_OUT;
  const hz = f.D / 2 + SCAFFOLD_OUT;
  const levels = Math.ceil(height / LEVEL);
  // pole positions around the outline, about 3 m apart
  const poles: [number, number][] = [];
  const nx = Math.max(1, Math.round((2 * hx) / 3));
  const nz = Math.max(1, Math.round((2 * hz) / 3));
  for (let i = 0; i <= nx; i++) {
    const x = -hx + (2 * hx * i) / nx;
    poles.push([x, hz], [x, -hz]);
  }
  for (let i = 1; i < nz; i++) {
    const z = -hz + (2 * hz * i) / nz;
    poles.push([hx, z], [-hx, z]);
  }
  const brace = Math.atan2(LEVEL, (2 * hx) / nx);
  const braceLen = Math.hypot(LEVEL, (2 * hx) / nx);
  for (let k = 0; k < levels; k++) {
    const y0 = k * LEVEL;
    for (const [x, z] of poles)
      list.add(x, y0 + LEVEL / 2, z, 0.18, LEVEL, 0.18, 0);
    const top = y0 + LEVEL - 0.1;
    list.add(0, top, hz, 2 * hx, 0.12, 0.12, 0);
    list.add(0, top, -hz, 2 * hx, 0.12, 0.12, 0);
    list.add(hx, top, 0, 0.12, 0.12, 2 * hz, 0);
    list.add(-hx, top, 0, 0.12, 0.12, 2 * hz, 0);
    // walk boards between the wall and the poles, every other level
    const bw = SCAFFOLD_OUT - 0.2;
    if (k % 2 === 0) {
      const by = y0 + 0.06;
      list.add(0, by, f.D / 2 + SCAFFOLD_OUT / 2, 2 * hx, 0.1, bw, 1);
      list.add(0, by, -f.D / 2 - SCAFFOLD_OUT / 2, 2 * hx, 0.1, bw, 1);
      list.add(f.L / 2 + SCAFFOLD_OUT / 2, by, 0, bw, 0.1, 2 * hz, 1);
      list.add(-f.L / 2 - SCAFFOLD_OUT / 2, by, 0, bw, 0.1, 2 * hz, 1);
    }
    // a diagonal brace every third bay on the long faces
    for (let i = k % 3; i < nx; i += 3) {
      const x = -hx + (2 * hx * (i + 0.5)) / nx;
      const s = i % 2 ? 1 : -1;
      list.add(
        x,
        y0 + LEVEL / 2,
        hz + 0.1,
        braceLen,
        0.1,
        0.1,
        0,
        0,
        s * brace
      );
      list.add(
        x,
        y0 + LEVEL / 2,
        -hz - 0.1,
        braceLen,
        0.1,
        0.1,
        0,
        0,
        s * brace
      );
    }
    list.level();
  }
  return list.done();
};

// The crane mast, section by section: four corner posts and a diagonal on each face.
const craneMast = (height: number) => {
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
  return list.done();
};

// The logo as one extruded mesh per letter, slanted and tilted like the real one. Each letter is
// centered on its own middle (so it pops in place); offsets place it in the word, 1 unit = 1 em.
interface Letter {
  geometry: THREE.ExtrudeGeometry;
  x: number;
  y: number;
}
const logoLetters = (
  text: string,
  slant: number,
  tilt: number,
  spacing: number
) => {
  const data = font.data;
  const shear = new THREE.Matrix4().set(
    1,
    Math.tan(slant),
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1
  );
  const m = new THREE.Matrix4().makeRotationZ(tilt).multiply(shear);
  const letters: Letter[] = [];
  const all = new THREE.Box3();
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  let x = 0;
  for (const ch of text) {
    const glyph = data.glyphs[ch] ?? data.glyphs["?"];
    if (!glyph) continue;
    const shapes = font.generateShapes(ch, 1);
    if (shapes.length) {
      const g = new THREE.ExtrudeGeometry(shapes, {
        depth: 1,
        bevelEnabled: false,
        curveSegments: 5
      });
      g.translate(x, 0, 0);
      g.applyMatrix4(m);
      g.computeBoundingBox();
      box.copy(g.boundingBox!);
      all.union(box);
      box.getCenter(c);
      g.translate(-c.x, -c.y, 0);
      letters.push({ geometry: g, x: c.x, y: c.y });
    }
    x += glyph.ha / data.resolution + spacing;
  }
  const mid = all.getCenter(new THREE.Vector3());
  for (const l of letters) {
    l.x -= mid.x;
    l.y -= mid.y;
  }
  return {
    letters,
    width: all.max.x - all.min.x,
    height: all.max.y - all.min.y
  };
};

// Flat ring of roulette pockets with per-vertex colors: zero, then alternating.
const pocketRing = (
  r0: number,
  r1: number,
  a: string,
  b: string,
  zero: string
) => {
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  const cz = new THREE.Color(zero);
  const pos: number[] = [];
  const col: number[] = [];
  const at = (r: number, t: number) => [Math.cos(t) * r, 0, -Math.sin(t) * r];
  for (let j = 0; j < POCKETS; j++) {
    const c = j === 0 ? cz : j % 2 ? ca : cb;
    const t0 = (j / POCKETS) * Math.PI * 2;
    const t1 = ((j + 1) / POCKETS) * Math.PI * 2;
    const q = [at(r0, t0), at(r1, t0), at(r1, t1), at(r0, t1)];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(...q[k]);
      col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
};

const lathe = (pts: [number, number][], segments = 64) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    segments
  );

// A pennant along +x from the pole, waving: a strip of quads narrowing to the tip.
const FLAG_SEGMENTS = 8;
const pennant = () => {
  const g = new THREE.BufferGeometry();
  const n = FLAG_SEGMENTS;
  g.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3)
  );
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  g.setIndex(idx);
  return g;
};
const wave = (g: THREE.BufferGeometry, len: number, h: number, t: number) => {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const n = FLAG_SEGMENTS;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = u * len;
    const half = (h / 2) * (1 - u * 0.92);
    const z = Math.sin(t * 5 - i * 0.9) * 0.45 * u * (len / 6);
    p.setXYZ(i * 2, x, half, z);
    p.setXYZ(i * 2 + 1, x, -half, z);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
};

// Paths for the trucks: cumulative lengths for sampling by distance.
interface Path {
  pts: [number, number][];
  cum: number[];
}
const pathOf = (pts: number[][]): Path => {
  const p = pts.map(([x, y]) => [x, y] as [number, number]);
  const cum = [0];
  for (let i = 1; i < p.length; i++)
    cum.push(
      cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])
    );
  return { pts: p, cum };
};
// position (map x, y) and heading at fraction s along the path
const along = (path: Path, s: number, out: number[]) => {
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
const smooth = (a: number, b: number, x: number) =>
  THREE.MathUtils.smoothstep(x, a, b);

// Instance matrices and colors, set once per layout (build sets how many show).
const fill = (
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

// One truck, front along +x, standing on y = 0.
const Truck = React.forwardRef<
  THREE.Group,
  { kind: TruckKind; color: string; drumRef?: React.Ref<THREE.Group> }
>(function Truck({ kind, color, drumRef }, ref) {
  const dark = "#2B2D31";
  return (
    <group ref={ref} visible={false}>
      {/* chassis and wheels */}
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
      {/* cab */}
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
});

export const ComeOnHero = ({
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
  const c: ComeOnConfig = useComeOnControls();
  const clock = useLifeClock();
  // the plain city building, shown until the swap
  const oldMat = useBuildingMaterial(palette, windowLook(look), hero.color);
  React.useEffect(() => {
    oldMat.userData.uniforms.uUseOverride.value = 0;
  }, [oldMat]);

  const az = THREE.MathUtils.degToRad(look.azimuth);
  const f = React.useMemo(() => frameOf(building, az), [building, az]);
  const h0 = Math.max(building.h, 3);
  const fh = c.floor;
  const floors = Math.max(2, Math.round(c.height / fh));
  const H = floors * fh;
  const oldFloors = Math.min(floors, Math.max(1, Math.round(h0 / fh)));
  const wheelOn = c.wheel;
  const R = c.radius;

  // logo: letters, size and where it sits on the front face
  const logo = React.useMemo(
    () =>
      logoLetters(
        c.text,
        THREE.MathUtils.degToRad(c.logoSlant),
        THREE.MathUtils.degToRad(c.logoTilt),
        c.spacing
      ),
    [c.text, c.logoSlant, c.logoTilt, c.spacing]
  );
  React.useEffect(
    () => () => logo.letters.forEach(l => l.geometry.dispose()),
    [logo]
  );
  const logoScale =
    Math.min(c.logoWidth, f.L * 0.94) / Math.max(logo.width, 1e-3);
  const logoH = logo.height * logoScale;
  const logoY = H - c.logoTop - logoH / 2;
  const logoRect = React.useMemo(
    () => ({
      x0: -(logo.width * logoScale) / 2 - 1,
      x1: (logo.width * logoScale) / 2 + 1,
      y0: logoY - logoH / 2 - 0.6,
      y1: logoY + logoH / 2 + 0.6
    }),
    [logo.width, logoScale, logoY, logoH]
  );

  const windows = React.useMemo(
    () => towerWindows(f, floors, fh, c.bay, c.litShare, logoRect),
    [f, floors, fh, c.bay, c.litShare, logoRect]
  );
  const scaffold = React.useMemo(() => scaffolding(f, H + 2), [f, H]);
  const craneH = H + 10;
  const mast = React.useMemo(() => craneMast(craneH), [craneH]);
  const masts = mast.cum.length - 1;
  // crane behind the tower, near its west end (the giant wheel takes the front)
  const craneAt: [number, number, number] = [-f.L / 2 + 8, 0, -f.D / 2 - 4];
  const wheelAt: [number, number, number] = [c.shift, 0, f.D / 2 + c.gap + R];

  const pockets = React.useMemo(
    () => pocketRing(0.42 * R, 0.66 * R, c.pocketA, c.pocketB, c.zero),
    [R, c.pocketA, c.pocketB, c.zero]
  );
  // the top of the drum: a raised lip round the edge, the flat ball track inside it
  const bowl = React.useMemo(
    () =>
      lathe([
        [R, 0],
        [R, 0.02 * R],
        [0.93 * R, 0.02 * R],
        [0.93 * R, 0.006 * R],
        [0.66 * R, 0.006 * R]
      ]),
    [R]
  );
  // the drum, a unit cylinder standing on y = 0, scaled as it rises
  const drumGeo = React.useMemo(
    () => new THREE.CylinderGeometry(1, 1, 1, 96).translate(0, 0.5, 0),
    []
  );
  React.useEffect(() => () => drumGeo.dispose(), [drumGeo]);
  const cone = React.useMemo(
    () =>
      lathe([
        [0.42 * R, 0],
        [0.36 * R, 0.05 * R],
        [0.2 * R, 0.12 * R],
        [0.08 * R, 0.15 * R],
        [0, 0.155 * R]
      ]),
    [R]
  );
  const flagGeo = React.useMemo(() => pennant(), []);
  React.useEffect(
    () => () => {
      pockets.dispose();
      bowl.dispose();
      cone.dispose();
    },
    [pockets, bowl, cone]
  );
  React.useEffect(() => () => flagGeo.dispose(), [flagGeo]);

  const paths = React.useMemo(
    () =>
      SPOTS.map(({ at: [x, y], in: a, out }) => ({
        in: pathOf([...a, [x, y]]),
        out: pathOf([[x, y], ...out])
      })),
    []
  );

  const unitBox = React.useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  React.useEffect(() => () => unitBox.dispose(), [unitBox]);

  const oldRef = React.useRef<THREE.Mesh>(null);
  const towerRef = React.useRef<THREE.Group>(null);
  const bodyRef = React.useRef<THREE.Mesh>(null);
  const capRef = React.useRef<THREE.Mesh>(null);
  const winRef = React.useRef<THREE.InstancedMesh>(null);
  const scafRef = React.useRef<THREE.InstancedMesh>(null);
  const mastRef = React.useRef<THREE.InstancedMesh>(null);
  const craneTopRef = React.useRef<THREE.Group>(null);
  const trolleyRef = React.useRef<THREE.Group>(null);
  const cableRef = React.useRef<THREE.Mesh>(null);
  const wheelRef = React.useRef<THREE.Group>(null);
  const drumRef = React.useRef<THREE.Mesh>(null);
  const bandsRef = React.useRef<THREE.Group>(null);
  const wheelTopRef = React.useRef<THREE.Group>(null);
  const rotorRef = React.useRef<THREE.Group>(null);
  const ballRef = React.useRef<THREE.Mesh>(null);
  const flagRef = React.useRef<THREE.Group>(null);
  const letterRefs = React.useRef<(THREE.Mesh | null)[]>([]);
  const pinRef = React.useRef<THREE.Group>(null);
  const truckRefs = React.useRef<(THREE.Group | null)[]>([]);
  const drumRefs = React.useRef<(THREE.Group | null)[]>([]);

  React.useLayoutEffect(
    () =>
      fill(winRef.current, windows, [
        new THREE.Color(c.glass),
        new THREE.Color(c.lit)
      ]),
    [windows, c.glass, c.lit]
  );
  React.useLayoutEffect(
    () =>
      fill(scafRef.current, scaffold, [
        new THREE.Color(c.steel),
        new THREE.Color(c.boards)
      ]),
    [scaffold, c.steel, c.boards]
  );
  React.useLayoutEffect(
    () => fill(mastRef.current, mast, [new THREE.Color(c.craneColor)]),
    [mast, c.craneColor]
  );
  const frets = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = frets.current;
    if (!m) return;
    const o = new THREE.Object3D();
    for (let j = 0; j < POCKETS; j++) {
      const t = (j / POCKETS) * Math.PI * 2;
      const r = 0.54 * R;
      o.position.set(Math.cos(t) * r, 0.0075 * R, -Math.sin(t) * r);
      o.rotation.set(0, t, 0);
      o.scale.set(0.24 * R, 0.015 * R, 0.1 + 0.003 * R);
      o.updateMatrix();
      m.setMatrixAt(j, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [R]);

  const anim = React.useMemo<HeroAnim>(() => {
    const x = new Float32Array(LETTERS + 32);
    x[PIN] = 1;
    return { p: 0, x, v: new Float32Array(LETTERS + 32), top: h0, pin: 1 };
  }, [h0]);
  React.useEffect(() => {
    anims.set(hero, anim);
    return () => {
      anims.delete(hero);
    };
  }, [hero, anim]);

  // construction moves in steps (a timelapse); the wheel, ball and flag live on the life clock
  const st = React.useMemo(
    () => ({
      acc: 0,
      life: 0,
      lifeAcc: 0,
      spin: 0,
      ball: 0,
      tmp: [0, 0, 0]
    }),
    []
  );

  const build = (p: number, dt: number) => {
    const x = anim.x;
    const v = anim.v;
    const w = Math.PI * 2 * c.popSpeed;
    const zeta = 1 - c.bounce * 0.8;

    // the old building until the swap, then the tower stacking floors
    const swapped = p >= SCAFFOLD_UP;
    let on = oldFloors;
    if (p >= GROW_TO) on = floors;
    else if (swapped) {
      const g = (p - SCAFFOLD_UP) / (GROW_TO - SCAFFOLD_UP);
      on = Math.min(
        floors,
        oldFloors + Math.floor(g * (floors - oldFloors + 1))
      );
    }
    const top = on * fh;
    if (oldRef.current) oldRef.current.visible = !swapped;
    if (towerRef.current) towerRef.current.visible = swapped;
    if (bodyRef.current) bodyRef.current.scale.set(f.L, top, f.D);
    if (bodyRef.current) bodyRef.current.position.y = top / 2;
    if (capRef.current) capRef.current.position.y = top + 0.4;
    if (winRef.current) winRef.current.count = windows.cum[on];

    // scaffolding climbs the old building, rides one level over the new roof, comes off top-down
    let s = 0;
    if (p <= 0) s = 0;
    else if (!swapped) s = (p / SCAFFOLD_UP) * (h0 + 2);
    else if (p < SCAFFOLD_DOWN_FROM) s = top + 2;
    else if (p < SCAFFOLD_DOWN_TO)
      s =
        (1 -
          (p - SCAFFOLD_DOWN_FROM) / (SCAFFOLD_DOWN_TO - SCAFFOLD_DOWN_FROM)) *
        (H + 2);
    const levels = c.scaffold
      ? Math.min(scaffold.cum.length - 1, Math.ceil(s / LEVEL))
      : 0;
    if (scafRef.current) scafRef.current.count = scaffold.cum[levels];

    // crane: mast up first, swings over the site while it builds, comes down last
    let sections = 0;
    if (c.crane && p > 0) {
      if (p < CRANE_UP) sections = Math.ceil((p / CRANE_UP) * masts);
      else if (p < CRANE_DOWN_FROM) sections = masts;
      else if (p < CRANE_DOWN_TO)
        sections = Math.ceil(
          (1 - (p - CRANE_DOWN_FROM) / (CRANE_DOWN_TO - CRANE_DOWN_FROM)) *
            masts
        );
    }
    if (mastRef.current) mastRef.current.count = mast.cum[sections];
    const ct = craneTopRef.current;
    if (ct) {
      ct.visible = sections >= masts && masts > 0;
      ct.rotation.y = 0.15 + 0.55 * Math.sin(p * 17);
      const r = 14 + 9 * (0.5 + 0.5 * Math.sin(p * 11));
      if (trolleyRef.current) trolleyRef.current.position.x = r;
      const hookY = Math.min(top + 6, craneH - 3);
      if (cableRef.current) {
        const len = craneH - hookY;
        cableRef.current.scale.y = len;
        cableRef.current.position.y = -len / 2;
      }
    }

    // trucks drive in, park, and drive out
    for (let i = 0; i < TRUCKS.length; i++) {
      const g = truckRefs.current[i];
      if (!g) continue;
      const a0 = 0.01 + 0.05 * i;
      const a1 = a0 + 0.12;
      const l0 = 0.8 + 0.04 * i;
      const l1 = l0 + 0.1;
      const show = c.trucks && p > a0 && p < l1;
      g.visible = show;
      if (!show) continue;
      const o = st.tmp;
      if (p < l0) {
        const u = smooth(a0, a1, p);
        along(paths[i].in, u, o);
        if (u >= 1) o[2] = THREE.MathUtils.degToRad(SPOTS[i].at[2]);
      } else along(paths[i].out, smooth(l0, l1, p), o);
      g.position.set(o[0], ROAD_Y, -o[1]);
      g.rotation.y = o[2];
    }

    // the giant drum rises ring by ring, then the wheel drops onto it
    const d = THREE.MathUtils.clamp(
      (p - DRUM_FROM) / (DRUM_TO - DRUM_FROM),
      0,
      1
    );
    const rise = wheelOn
      ? Math.min(c.drum, Math.ceil((d * c.drum) / DRUM_STEP) * DRUM_STEP)
      : 0;
    if (wheelRef.current) wheelRef.current.visible = rise > 0;
    if (drumRef.current) drumRef.current.scale.set(R, Math.max(rise, 0.001), R);
    if (bandsRef.current) bandsRef.current.visible = rise >= c.drum;
    spring(x, v, WHEEL, wheelOn && p >= WHEEL_AT ? 1 : 0, dt, w, zeta);
    const wt = wheelTopRef.current;
    if (wt) {
      const k = Math.max(x[WHEEL], 0);
      wt.visible = k > 0.001;
      wt.scale.setScalar(Math.max(k, 0.001));
      wt.position.y = c.drum + (1 - Math.min(k, 1)) * 0.5 * R;
    }

    // the letters pop out, the flag goes up, the pin drops away
    const n = logo.letters.length;
    for (let i = 0; i < n; i++) {
      const at = LOGO_FROM + ((LOGO_TO - LOGO_FROM) * i) / Math.max(n - 1, 1);
      spring(x, v, LETTERS + i, p >= at ? 1 : 0, dt, w, zeta);
      const m = letterRefs.current[i];
      if (!m) continue;
      const k = Math.max(x[LETTERS + i], 0);
      m.visible = k > 0.001;
      m.scale.set(
        logoScale * k,
        logoScale * k,
        c.logoDepth * Math.max(k, 0.001)
      );
    }
    spring(x, v, FLAG, c.flag && p >= FLAG_AT ? 1 : 0, dt, w, zeta);
    const fg = flagRef.current;
    if (fg) {
      const k = Math.max(x[FLAG], 0);
      fg.visible = k > 0.001;
      fg.scale.setScalar(Math.max(k, 0.001));
      fg.position.y = top;
    }
    spring(x, v, PIN, p >= LOGO_FROM ? 0 : 1, dt, w, zeta);
    anim.pin = Math.max(x[PIN], 0);
    anim.top = swapped ? top : h0;
    const pg = pinRef.current;
    if (pg) {
      pg.visible = anim.pin > 0.001;
      pg.scale.setScalar(Math.max(anim.pin, 0.001));
      pg.position.y = anim.top + 4;
    }
  };

  // the wheel spins, the ball runs its laps and drops into a pocket, the flag waves
  const live = (dt: number) => {
    st.life += dt;
    const omega = (c.rpm * Math.PI * 2) / 60;
    st.spin += omega * dt;
    const rotor = rotorRef.current;
    if (rotor) rotor.rotation.y = st.spin;
    const ball = ballRef.current;
    if (ball && wheelTopRef.current?.visible) {
      // one game every 12 s: laps against the wheel, spirals in, rides in a pocket
      const PERIOD = 12;
      const ph = (st.life % PERIOD) / PERIOD;
      let wb: number;
      let r: number;
      let y: number;
      const track = 0.8 * R;
      const pocket = 0.54 * R;
      const onTrack = 0.006 * R;
      const inPocket = 0.004 * R;
      if (ph < 0.55) {
        wb = -(1.6 - 1.1 * (ph / 0.55));
        r = track;
        y = onTrack;
      } else if (ph < 0.68) {
        const u = (ph - 0.55) / 0.13;
        wb = -0.5 + (omega + 0.5) * u;
        r = track + (pocket - track) * u;
        y = onTrack + (inPocket - onTrack) * u;
      } else {
        wb = omega;
        r = pocket;
        y = inPocket;
      }
      st.ball += wb * dt;
      const br = Math.max(0.35, 0.035 * R);
      ball.visible = c.ball;
      ball.position.set(Math.cos(st.ball) * r, y + br, -Math.sin(st.ball) * r);
    }
    const fg = flagRef.current;
    if (fg?.visible) wave(flagGeo, c.flagSize, c.flagSize * 0.6, st.life);
    for (const d of drumRefs.current) if (d) d.rotation.x += dt * 2.5;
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
    // life on the finished roof
    st.lifeAcc += dt;
    if (clock.tick) {
      live(st.lifeAcc);
      st.lifeAcc = 0;
    }
  }, -1);

  const flagX = f.L / 2 - 2.5;
  const flagZ = -f.D / 2 + 2.5;
  return (
    <group>
      <mesh
        ref={oldRef}
        geometry={hero.geometry}
        material={oldMat}
        castShadow
        receiveShadow
      />
      <group position={[f.cx, 0, f.cz]} rotation-y={f.rot}>
        <group ref={towerRef} visible={false}>
          <mesh ref={bodyRef} geometry={unitBox} castShadow receiveShadow>
            <meshLambertMaterial color={c.body} />
          </mesh>
          <mesh
            ref={capRef}
            geometry={unitBox}
            scale={[f.L + 0.6, 0.8, f.D + 0.6]}
            castShadow
          >
            <meshLambertMaterial color={c.trim} />
          </mesh>
          <instancedMesh
            key={`w${windows.colors.length}`}
            ref={winRef}
            args={[unitBox, undefined, Math.max(windows.colors.length, 1)]}
            frustumCulled={false}
          >
            <meshLambertMaterial />
          </instancedMesh>
          {logo.letters.map((l, i) => (
            <mesh
              key={`${c.text}${i}`}
              ref={m => {
                letterRefs.current[i] = m;
              }}
              geometry={l.geometry}
              position={[l.x * logoScale, logoY + l.y * logoScale, f.D / 2]}
              visible={false}
              castShadow
            >
              <meshLambertMaterial
                color={c.logoColor}
                emissive={c.logoColor}
                emissiveIntensity={c.logoGlow}
              />
            </mesh>
          ))}
          <group ref={flagRef} position={[flagX, H, flagZ]} visible={false}>
            <mesh position={[0, c.pole / 2, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.22, c.pole, 8]} />
              <meshLambertMaterial color="#D8DBDE" />
            </mesh>
            <mesh
              geometry={flagGeo}
              position={[0.2, c.pole - c.flagSize * 0.32, 0]}
              castShadow
            >
              <meshLambertMaterial
                color={c.flagColor}
                emissive={c.flagColor}
                emissiveIntensity={0.2}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>

        {/* the giant roulette wheel on the ground in front */}
        <group ref={wheelRef} position={wheelAt} visible={false}>
          <mesh ref={drumRef} geometry={drumGeo} castShadow receiveShadow>
            <meshLambertMaterial color={c.drumColor} />
          </mesh>
          <group ref={bandsRef} visible={false}>
            {[0.22, 0.82].map(t => (
              <mesh key={t} position={[0, c.drum * t, 0]}>
                <cylinderGeometry
                  args={[
                    R * 1.004,
                    R * 1.004,
                    Math.max(0.7, 0.04 * c.drum),
                    96,
                    1,
                    true
                  ]}
                />
                <meshLambertMaterial
                  color={c.rim}
                  emissive={c.rim}
                  emissiveIntensity={0.25}
                />
              </mesh>
            ))}
          </group>
          <group ref={wheelTopRef} position={[0, c.drum, 0]} visible={false}>
            <mesh geometry={bowl} receiveShadow>
              <meshLambertMaterial
                color={c.drumColor}
                side={THREE.DoubleSide}
              />
            </mesh>
            <mesh position={[0, 0.02 * R, 0]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.965 * R, 0.012 * R, 6, 96]} />
              <meshLambertMaterial
                color={c.rim}
                emissive={c.rim}
                emissiveIntensity={0.25}
              />
            </mesh>
            <group ref={rotorRef} position={[0, 0.004 * R, 0]}>
              <mesh geometry={pockets} receiveShadow>
                <meshLambertMaterial vertexColors />
              </mesh>
              <instancedMesh
                ref={frets}
                args={[unitBox, undefined, POCKETS]}
                frustumCulled={false}
              >
                <meshLambertMaterial color="#D8DBDE" />
              </instancedMesh>
              <mesh geometry={cone} castShadow receiveShadow>
                <meshLambertMaterial color={c.cone} side={THREE.DoubleSide} />
              </mesh>
              <group position={[0, 0.155 * R, 0]}>
                <mesh position={[0, 0.06 * R, 0]} castShadow>
                  <cylinderGeometry args={[0.03 * R, 0.04 * R, 0.12 * R, 10]} />
                  <meshLambertMaterial color="#C9CED3" />
                </mesh>
                {[0, Math.PI / 2].map(t => (
                  <mesh
                    key={t}
                    position={[0, 0.12 * R, 0]}
                    rotation-y={t}
                    scale={[0.32 * R, 0.03 * R, 0.03 * R]}
                    geometry={unitBox}
                    castShadow
                  >
                    <meshLambertMaterial color="#C9CED3" />
                  </mesh>
                ))}
              </group>
            </group>
            <mesh ref={ballRef} castShadow>
              <sphereGeometry args={[Math.max(0.35, 0.035 * R), 14, 10]} />
              <meshLambertMaterial
                color="#FFFFFF"
                emissive="#FFFFFF"
                emissiveIntensity={0.3}
              />
            </mesh>
          </group>
        </group>

        {/* scaffolding */}
        <instancedMesh
          key={`s${scaffold.colors.length}`}
          ref={scafRef}
          args={[unitBox, undefined, Math.max(scaffold.colors.length, 1)]}
          frustumCulled={false}
          castShadow
        >
          <meshLambertMaterial />
        </instancedMesh>

        {/* tower crane */}
        <group position={craneAt}>
          <instancedMesh
            key={`m${mast.colors.length}`}
            ref={mastRef}
            args={[unitBox, undefined, Math.max(mast.colors.length, 1)]}
            frustumCulled={false}
            castShadow
          >
            <meshLambertMaterial />
          </instancedMesh>
          <group ref={craneTopRef} position={[0, craneH, 0]} visible={false}>
            <mesh
              position={[14, 0.6, 0]}
              scale={[30, 1.1, 1.1]}
              geometry={unitBox}
              castShadow
            >
              <meshLambertMaterial color={c.craneColor} />
            </mesh>
            <mesh
              position={[-5.5, 0.6, 0]}
              scale={[11, 1.1, 1.6]}
              geometry={unitBox}
              castShadow
            >
              <meshLambertMaterial color={c.craneColor} />
            </mesh>
            <mesh
              position={[-9.5, -0.6, 0]}
              scale={[3, 2.6, 2.4]}
              geometry={unitBox}
              castShadow
            >
              <meshLambertMaterial color="#9EA2A6" />
            </mesh>
            <mesh
              position={[1.6, -1, 1.5]}
              scale={[2, 2, 2]}
              geometry={unitBox}
            >
              <meshLambertMaterial color={c.craneColor} />
            </mesh>
            <mesh position={[0, 4, 0]}>
              <coneGeometry args={[1.2, 7, 4]} />
              <meshLambertMaterial color={c.craneColor} />
            </mesh>
            <group ref={trolleyRef} position={[20, 0, 0]}>
              <mesh
                position={[0, -0.3, 0]}
                scale={[1.6, 0.6, 1.6]}
                geometry={unitBox}
              >
                <meshLambertMaterial color="#2B2D31" />
              </mesh>
              <mesh ref={cableRef} geometry={unitBox} scale={[0.08, 10, 0.08]}>
                <meshBasicMaterial color="#2B2D31" />
              </mesh>
            </group>
          </group>
        </group>

        {look.pins && (
          <HeroPin ref={pinRef} color={hero.color} position={[0, h0 + 4, 0]} />
        )}
      </group>

      {TRUCKS.map((kind, i) => (
        <Truck
          key={kind}
          kind={kind}
          color={c.truckColor}
          ref={g => {
            truckRefs.current[i] = g;
          }}
          drumRef={g => {
            drumRefs.current[i] = g;
          }}
        />
      ))}
    </group>
  );
};
