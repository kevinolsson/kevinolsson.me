import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { hash } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import { Crowd, CrowdRig, Person } from "./people";
import { BRUNKEBERGSTORG as SQ } from "./brunkebergstorg";

/*
 * Brunkebergstorg dialed in (data in brunkebergstorg.ts): two-tone stone paving with a fine grid
 * instead of the plain plaza color, the two round sunken fountains with stone rims and jets, the
 * round raised flower planter and trees in round planters at the north end, café terraces with
 * white umbrellas along Hotel At Six and Hobo, bike racks full of bikes, zebra crossings over the
 * street, and people sitting at the cafés and on the fountain rims and standing about (people
 * walking across come from the street crowds). Owns the "Brunkebergstorg" Tweak folder.
 */

// the paving: above the road paving (0.95), under the asphalt (1.0)
const Y = 0.97;
// zebra stripes, on the asphalt
const MARK_Y = 1.03;

type XY = [number, number];
const rad = THREE.MathUtils.degToRad;
// map (x east, y north) to the scene (x, z = -y)
const sx = ([x, y]: XY, h = Y): [number, number, number] => [x, h, -y];

// The paving: light stone with darker bands on a wide grid and fine joints, from world position.
const pavingMaterial = () => {
  const uniforms = {
    uLight: { value: new THREE.Color() },
    uDark: { value: new THREE.Color() },
    uBand: { value: 8 },
    uBandW: { value: 1.2 },
    uTile: { value: 1.6 },
    uJoint: { value: 0.08 },
    uTurn: { value: 0 }
  };
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vMap;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vec4 wp = modelMatrix * vec4(position, 1.0);
vMap = vec2(wp.x, -wp.z);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uLight;
uniform vec3 uDark;
uniform float uBand;
uniform float uBandW;
uniform float uTile;
uniform float uJoint;
uniform float uTurn;
varying vec2 vMap;`
      )
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        `float c = cos(uTurn);
float s = sin(uTurn);
vec2 p = vec2(dot(vMap, vec2(c, s)), dot(vMap, vec2(-s, c)));
float fw = max(fwidth(p.x), fwidth(p.y));
// the darker bands on the wide grid
vec2 bd = abs(fract(p / uBand + 0.5) - 0.5) * uBand;
float band = 1.0 - smoothstep(uBandW * 0.5 - fw, uBandW * 0.5 + fw, min(bd.x, bd.y));
// the fine joints between the stones, fading out far away so they don't shimmer
vec2 td = abs(fract(p / uTile + 0.5) - 0.5) * uTile;
float joint = 1.0 - smoothstep(0.05 - fw, 0.05 + fw, min(td.x, td.y));
joint *= 1.0 - smoothstep(0.08 * uTile, 0.3 * uTile, fw);
vec3 col = mix(uLight, uDark, band) * (1.0 - joint * uJoint);
vec4 diffuseColor = vec4( diffuse * col, opacity );`
      );
  };
  m.userData.uniforms = uniforms;
  return m;
};

// Boxes, cylinders and the like, many of one kind: one instanced mesh. Each item is a position, a
// scale, a turn about y and (if the mesh has colors) a color.
interface Item {
  p: [number, number, number];
  s: [number, number, number];
  r?: number;
  c?: string;
}
const Many = ({
  items,
  geometry,
  material,
  shadow = true
}: {
  items: Item[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadow?: boolean;
}) => {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.rotation.set(0, it.r ?? 0, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (it.c) m.setColorAt(i, col.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={shadow}
      receiveShadow
      frustumCulled={false}
    />
  );
};

const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  disc: new THREE.CylinderGeometry(1, 1, 1, 32).translate(0, 0.5, 0),
  post: new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0),
  ring: new THREE.TorusGeometry(1, 0.12, 6, 16),
  // a square umbrella: a flat four-sided cone
  umbrella: new THREE.ConeGeometry(1, 1, 4, 1)
    .rotateY(Math.PI / 4)
    .translate(0, 0.5, 0),
  jet: new THREE.ConeGeometry(0.5, 1, 6, 1, true).translate(0, 0.5, 0),
  canopy: new THREE.IcosahedronGeometry(1, 1),
  bloom: new THREE.IcosahedronGeometry(1, 0)
};

const FLOWERS = [
  "#F28DB2",
  "#E8505B",
  "#F7D154",
  "#FFFFFF",
  "#B07CE8",
  "#F59A4A"
];
const BIKES = [
  "#2F3540",
  "#E8505B",
  "#3A7BD5",
  "#F2F2EE",
  "#4FA36B",
  "#E9C46A"
];
const SHIRTS = [
  "#FFFFFF",
  "#BFD7EA",
  "#1D3557",
  "#E9C46A",
  "#E76F51",
  "#2A9D8F",
  "#F4A3B4",
  "#3A3D42"
];
const SKINS = ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"];

export const Brunkebergstorg = () => {
  const clock = useLifeClock();
  const c = useControls(
    "Brunkebergstorg",
    {
      square: { value: true, label: "dialed in" },
      stone: { value: "#D3CFC7", label: "paving" },
      bands: { value: "#B5B0A8", label: "paving bands" },
      band: {
        value: 8,
        min: 2,
        max: 20,
        step: 0.5,
        label: "band grid (m)"
      },
      tile: {
        value: 1.6,
        min: 0.5,
        max: 4,
        step: 0.1,
        label: "stones (m)"
      },
      joints: { value: 0.08, min: 0, max: 0.3, step: 0.01, label: "joints" },
      rim: { value: "#E2DED6", label: "fountain rims" },
      water: { value: "#5AB4E6", label: "water" },
      jets: { value: true, label: "fountain jets" },
      flowers: { value: true, label: "flowers" },
      umbrellas: { value: "#FAFAF7", label: "umbrellas" },
      bikes: { value: true, label: "bikes" },
      people: { value: 90, min: 0, max: 140, step: 1 }
    },
    { collapsed: true }
  );

  // ---- the paving
  const paving = React.useMemo(() => {
    const shape = new THREE.Shape(
      SQ.square.map(([x, y]) => new THREE.Vector2(x, y))
    );
    return new THREE.ShapeGeometry(shape)
      .rotateX(-Math.PI / 2)
      .translate(0, Y, 0);
  }, []);
  React.useEffect(() => () => paving.dispose(), [paving]);
  const pmat = React.useMemo(pavingMaterial, []);
  React.useEffect(() => () => pmat.dispose(), [pmat]);
  React.useEffect(() => {
    const u = pmat.userData.uniforms;
    u.uLight.value.set(c.stone);
    u.uDark.value.set(c.bands);
    u.uBand.value = c.band;
    u.uTile.value = c.tile;
    u.uJoint.value = c.joints;
    u.uTurn.value = rad(SQ.turn);
  }, [pmat, c.stone, c.bands, c.band, c.tile, c.joints]);

  const mats = React.useMemo(
    () => ({
      rim: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
      step: new THREE.MeshLambertMaterial({ color: "#8E979E" }),
      water: new THREE.MeshLambertMaterial(),
      jet: new THREE.MeshLambertMaterial({
        color: "#FFFFFF",
        flatShading: true
      }),
      soil: new THREE.MeshLambertMaterial({ color: "#6B4A2F" }),
      leaf: new THREE.MeshLambertMaterial({ flatShading: true }),
      bloom: new THREE.MeshLambertMaterial({ flatShading: true }),
      trunk: new THREE.MeshLambertMaterial({ color: "#7A5A43" }),
      wood: new THREE.MeshLambertMaterial({ color: "#B98A5E" }),
      dark: new THREE.MeshLambertMaterial({ color: "#2F3237" }),
      steel: new THREE.MeshLambertMaterial({ color: "#9AA0A7" }),
      umbrella: new THREE.MeshLambertMaterial({ flatShading: true }),
      paint: new THREE.MeshLambertMaterial(),
      zebra: new THREE.MeshLambertMaterial({ color: "#FFFFFF" })
    }),
    []
  );
  React.useEffect(() => {
    mats.rim.color.set(c.rim);
    mats.water.color.set(c.water);
    mats.umbrella.color.set(c.umbrellas);
  }, [mats, c.rim, c.water, c.umbrellas]);
  React.useEffect(
    () => () => Object.values(mats).forEach(m => m.dispose()),
    [mats]
  );

  // ---- the fountains, sunk: a stone rim round a darker step down to the water, jets in a ring and
  // one in the middle
  const fountains = React.useMemo(() => {
    const parts = SQ.fountains.map(([x, y, r]) => {
      const at = (g: THREE.BufferGeometry, h: number) =>
        g.translate(x, Y + h, -y);
      return {
        rim: at(
          new THREE.LatheGeometry(
            [
              [r - 0.8, 0.15],
              [r - 0.8, 0.5],
              [r, 0.5],
              [r, 0]
            ].map(([a, b]) => new THREE.Vector2(a, b)),
            48
          ),
          0
        ),
        step: at(
          new THREE.RingGeometry(r - 1.6, r - 0.8, 48).rotateX(-Math.PI / 2),
          0.15
        ),
        water: at(
          new THREE.CircleGeometry(r - 1.6, 48).rotateX(-Math.PI / 2),
          0.08
        )
      };
    });
    const jets: { x: number; z: number; s: number }[] = [];
    for (const [x, y, r] of SQ.fountains) {
      jets.push({ x, z: -y, s: 1.6 });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        jets.push({
          x: x + Math.cos(a) * (r - 2.8),
          z: -y + Math.sin(a) * (r - 2.8),
          s: 0.8
        });
      }
    }
    return { parts, jets };
  }, []);
  React.useEffect(
    () => () =>
      fountains.parts.forEach(f =>
        [f.rim, f.step, f.water].forEach(g => g.dispose())
      ),
    [fountains]
  );
  const jetRef = React.useRef<THREE.InstancedMesh>(null);
  const m4 = React.useMemo(() => new THREE.Matrix4(), []);
  const q = React.useMemo(() => new THREE.Quaternion(), []);
  const v = React.useMemo(() => new THREE.Vector3(), []);
  const sc = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const mesh = jetRef.current;
    if (!mesh) return;
    const t = clock.time;
    fountains.jets.forEach(({ x, z, s }, i) => {
      const h = (s > 1 ? 2.4 : 1.1) * (0.75 + 0.25 * Math.sin(t * 1.9 + i));
      v.set(x, Y + 0.08, z);
      sc.set(0.6 * s, h, 0.6 * s);
      mesh.setMatrixAt(i, m4.compose(v, q, sc));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  // ---- planters: the big round one full of flowers with a small tree, trees in round planters
  const green = React.useMemo(() => {
    const pots: Item[] = [];
    const soil: Item[] = [];
    const blooms: Item[] = [];
    const trunks: Item[] = [];
    const canopies: Item[] = [];
    let n = 0;
    const tree = (x: number, y: number, h: number, size: number) => {
      trunks.push({ p: sx([x, y], h), s: [0.25, 2.4 * size, 0.25] });
      canopies.push({
        p: sx([x, y], h + 2.4 * size + 1.6 * size),
        s: [2.3 * size, 2.1 * size, 2.3 * size],
        c: hash(n++, 31) > 0.5 ? "#5FB040" : "#4FA83A"
      });
    };
    for (const [x, y, r] of SQ.flowers) {
      pots.push({ p: sx([x, y]), s: [r, 0.9, r] });
      soil.push({ p: sx([x, y], Y + 0.9), s: [r - 0.3, 0.08, r - 0.3] });
      // flowers in rings, all colors
      for (let ring = 1; ring <= 4; ring++) {
        const rr = ((r - 0.6) * ring) / 4;
        const count = Math.round(ring * 7);
        for (let k = 0; k < count; k++) {
          const a = (k / count) * Math.PI * 2 + ring;
          blooms.push({
            p: sx(
              [x + Math.cos(a) * rr, y + Math.sin(a) * rr],
              Y + 1.15 + hash(n, 7) * 0.2
            ),
            s: [0.38, 0.3, 0.38],
            c: FLOWERS[Math.floor(hash(n++, 11) * FLOWERS.length)]
          });
        }
      }
      tree(x, y, Y + 0.9, 0.8);
    }
    for (const [x, y, r] of SQ.trees) {
      pots.push({ p: sx([x, y]), s: [r, 0.7, r] });
      soil.push({ p: sx([x, y], Y + 0.7), s: [r - 0.25, 0.08, r - 0.25] });
      tree(x, y, Y + 0.7, 1.05);
    }
    return { pots, soil, blooms, trunks, canopies };
  }, []);

  // ---- the café terraces along the Gallerian's front: tables, chairs, umbrellas, a low fence
  const cafes = React.useMemo(() => {
    const [[ax, ay], [bx, by]] = SQ.front;
    const len = Math.hypot(bx - ax, by - ay);
    const along: XY = [(bx - ax) / len, (by - ay) / len];
    // into the square, away from the front
    const inward: XY = [along[1], -along[0]];
    const yaw = Math.atan2(along[1], along[0]);
    const frontAt = (y: number): XY => {
      const t = (y - ay) / (by - ay);
      return [ax + (bx - ax) * t, y];
    };
    const tables: Item[] = [];
    const chairs: Item[] = [];
    const umbrellas: Item[] = [];
    const poles: Item[] = [];
    const fences: Item[] = [];
    const seats: { x: number; y: number; face: number }[] = [];
    for (const cafe of SQ.cafes) {
      const [fx, fy] = frontAt(cafe.from);
      const span = Math.abs(cafe.to - cafe.from) / Math.abs(along[1]);
      const pt = (s: number, d: number): XY => [
        fx + along[0] * s + inward[0] * d,
        fy + along[1] * s + inward[1] * d
      ];
      // the fence along the square side, and its two ends
      const mid = pt(span / 2, cafe.depth);
      fences.push({ p: sx(mid), s: [span, 0.8, 0.12], r: yaw });
      for (const s of [0, span]) {
        const e = pt(s, cafe.depth / 2);
        fences.push({ p: sx(e), s: [0.12, 0.8, cafe.depth], r: yaw });
      }
      // a row of tables down the middle, a chair either side, an umbrella over every other one
      let k = 0;
      for (let s = 1.6; s < span - 1; s += 2.4, k++) {
        const [tx, ty] = pt(s, cafe.depth / 2);
        tables.push({ p: sx([tx, ty]), s: [0.5, 0.75, 0.5] });
        for (const side of [-1, 1]) {
          const [cx, cy] = pt(s + side * 0.85, cafe.depth / 2);
          chairs.push({ p: sx([cx, cy]), s: [0.45, 0.45, 0.45], r: yaw });
          if (hash(k * 5 + side, 41) > 0.3)
            seats.push({ x: cx, y: cy, face: Math.atan2(ty - cy, tx - cx) });
        }
        if (k % 2 === 0) {
          poles.push({ p: sx([tx, ty]), s: [0.06, 2.4, 0.06] });
          umbrellas.push({
            p: sx([tx, ty], Y + 2.2),
            s: [1.55, 0.5, 1.55],
            r: yaw
          });
        }
      }
    }
    return { tables, chairs, umbrellas, poles, fences, seats };
  }, []);

  // ---- bike racks: a low steel bar, bikes standing across it (people size, like the crowds)
  const bikes = React.useMemo(() => {
    const bars: Item[] = [];
    const wheels: Item[] = [];
    const frames: Item[] = [];
    let n = 0;
    for (const rack of SQ.bikes) {
      const a = rad(rack.dir);
      const d: XY = [Math.cos(a), Math.sin(a)];
      const len = rack.n * 1.1;
      bars.push({ p: sx(rack.at), s: [len + 0.4, 0.7, 0.12], r: a });
      for (let k = 0; k < rack.n; k++) {
        if (hash(k + rack.n, 53) < 0.15) continue; // a gap now and then
        const o = (k - (rack.n - 1) / 2) * 1.1;
        const [x, y] = [rack.at[0] + d[0] * o, rack.at[1] + d[1] * o];
        // the bike stands across the bar: its wheels along the normal
        const nx = -d[1];
        const ny = d[0];
        const color = BIKES[Math.floor(hash(n++, 59) * BIKES.length)];
        for (const w of [-0.75, 0.75])
          wheels.push({
            p: sx([x + nx * w, y + ny * w], Y + 0.5),
            s: [0.48, 0.48, 0.48],
            r: a
          });
        frames.push({
          p: sx([x, y], Y + 0.58),
          s: [0.1, 0.48, 1.5],
          r: a,
          c: color
        });
      }
    }
    return { bars, wheels, frames };
  }, []);

  // ---- zebra crossings over the street
  const zebras = React.useMemo(() => {
    const out: Item[] = [];
    for (const cr of SQ.crossings) {
      const a = rad(cr.dir);
      const d: XY = [Math.cos(a), Math.sin(a)];
      const nrm: XY = [-d[1], d[0]];
      for (let o = -cr.w / 2 + 0.45; o < cr.w / 2 - 0.2; o += 1)
        out.push({
          p: sx([cr.at[0] + nrm[0] * o, cr.at[1] + nrm[1] * o], MARK_Y),
          s: [3, 0.02, 0.5],
          r: a
        });
    }
    return out;
  }, []);

  // ---- people: at the café tables, on the fountain rims, standing about in twos and threes
  const people = React.useMemo(() => {
    const out: Person[] = [];
    let k = 0;
    const add = (x: number, y: number, face: number, pose: Person["pose"]) =>
      out.push({
        x,
        z: -y,
        yaw: face,
        pose,
        phase: (k++ * 2.399) % (Math.PI * 2)
      });
    for (const [x, y, r] of SQ.fountains)
      for (let j = 0; j < 7; j++) {
        if (hash(j + x, 61) < 0.3) continue;
        const a = (j / 7) * Math.PI * 2 + 0.4;
        // on the rim, facing out
        add(x + Math.cos(a) * (r + 0.3), y + Math.sin(a) * (r + 0.3), a, "sit");
      }
    // groups standing about the open paving
    const spots: XY[] = [
      [358, -178],
      [370, -180],
      [352, -190],
      [378, -204],
      [362, -207],
      [368, -238],
      [384, -186],
      [366, -168],
      [374, -256],
      [358, -200]
    ];
    spots.forEach(([x, y], i) => {
      const n = 2 + Math.floor(hash(i, 67) * 2);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 + i;
        const px = x + Math.cos(a) * 0.7;
        const py = y + Math.sin(a) * 0.7;
        add(px, py, Math.atan2(y - py, x - px), "stand");
      }
    });
    for (const s of cafes.seats) add(s.x, s.y, s.face, "sit");
    return out;
  }, [cafes]);
  const shownPeople = React.useMemo(
    () => people.slice(0, c.people),
    [people, c.people]
  );
  const rig = React.useMemo<CrowdRig>(() => ({ shown: 1 }), []);

  if (!c.square) return null;
  return (
    <group>
      <mesh geometry={paving} material={pmat} receiveShadow />

      {/* the fountains */}
      {fountains.parts.map((f, i) => (
        <group key={i}>
          <mesh geometry={f.rim} material={mats.rim} castShadow receiveShadow />
          <mesh geometry={f.step} material={mats.step} receiveShadow />
          <mesh geometry={f.water} material={mats.water} receiveShadow />
        </group>
      ))}
      {c.jets && (
        <instancedMesh
          ref={jetRef}
          args={[GEO.jet, mats.jet, fountains.jets.length]}
          frustumCulled={false}
        />
      )}

      {/* the planters, flowers and trees */}
      <Many items={green.pots} geometry={GEO.disc} material={mats.rim} />
      <Many
        items={green.soil}
        geometry={GEO.disc}
        material={mats.soil}
        shadow={false}
      />
      {c.flowers && (
        <Many items={green.blooms} geometry={GEO.bloom} material={mats.bloom} />
      )}
      <Many items={green.trunks} geometry={GEO.post} material={mats.trunk} />
      <Many items={green.canopies} geometry={GEO.canopy} material={mats.leaf} />

      {/* the café terraces */}
      <Many items={cafes.fences} geometry={GEO.box} material={mats.dark} />
      <Many items={cafes.tables} geometry={GEO.post} material={mats.dark} />
      <Many items={cafes.chairs} geometry={GEO.box} material={mats.wood} />
      <Many items={cafes.poles} geometry={GEO.post} material={mats.steel} />
      <Many
        items={cafes.umbrellas}
        geometry={GEO.umbrella}
        material={mats.umbrella}
      />

      {/* the bikes */}
      {c.bikes && (
        <group>
          <Many items={bikes.bars} geometry={GEO.box} material={mats.steel} />
          <Many items={bikes.wheels} geometry={GEO.ring} material={mats.dark} />
          <Many items={bikes.frames} geometry={GEO.box} material={mats.paint} />
        </group>
      )}

      {/* the zebra crossings */}
      <Many
        items={zebras}
        geometry={GEO.box}
        material={mats.zebra}
        shadow={false}
      />

      <Crowd
        people={shownPeople}
        colors={{ shirts: SHIRTS, skins: SKINS, pants: "#2F3540" }}
        bpm={80}
        rig={rig}
        y={Y}
      />
    </group>
  );
};
