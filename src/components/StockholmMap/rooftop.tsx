import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { hash } from "./cityGeometry";
import { Crowd, CrowdRig, Person } from "./people";
import { XZ } from "./construction";

/*
 * A rooftop deck with a party: wood floor, glass railing, planters and trees, a bar at one end,
 * a DJ booth at the other with the dancers in front of it, sofas under parasols, string lights, and a
 * crowd in the city's people style: dancers bob to the beat (some with their arms up), people
 * hang at the bar and along the railing. Local x runs along the deck toward the bar end.
 */

// The longest stretch of a roof (a footprint ring, scene meters) clear of a circle, as a
// rectangle: center, turn (local x toward the circle) and size.
export interface DeckSpot {
  x: number;
  z: number;
  yaw: number;
  length: number;
  width: number;
}
export const deckSpot = (
  ring: XZ[],
  avoid: { x: number; z: number; r: number } | null,
  margin = 2.5
): DeckSpot | null => {
  let a = 0;
  let best = 0;
  for (let i = 0; i < ring.length; i++) {
    const [px, pz] = ring[i];
    const [qx, qz] = ring[(i + 1) % ring.length];
    const len = Math.hypot(qx - px, qz - pz);
    if (len > best) {
      best = len;
      a = Math.atan2(qz - pz, qx - px);
    }
  }
  let ux = Math.cos(a);
  let uz = Math.sin(a);
  const span = (dx: number, dz: number) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const [x, z] of ring) {
      const t = x * dx + z * dz;
      lo = Math.min(lo, t);
      hi = Math.max(hi, t);
    }
    return [lo, hi];
  };
  // local x points toward the circle, so the bar end sits against it
  if (avoid) {
    const [u0, u1] = span(ux, uz);
    const mid = (u0 + u1) / 2;
    if (avoid.x * ux + avoid.z * uz < mid) {
      ux = -ux;
      uz = -uz;
    }
  }
  const vx = -uz;
  const vz = ux;
  const [u0, u1] = span(ux, uz);
  const [v0, v1] = span(vx, vz);
  const half = (v1 - v0) / 2 - margin;
  const vm = (v0 + v1) / 2;
  if (half < 2) return null;
  const clear = (u: number) =>
    !avoid ||
    [-half, half].every(v => {
      const x = u * ux + (vm + v) * vx;
      const z = u * uz + (vm + v) * vz;
      return Math.hypot(x - avoid.x, z - avoid.z) > avoid.r + margin;
    });
  let runA = 0;
  let runB = 0;
  let start: number | null = null;
  for (let u = u0 + margin; u <= u1 - margin + 1e-6; u += 0.5) {
    if (clear(u)) {
      if (start === null) start = u;
      if (u - start > runB - runA) {
        runA = start;
        runB = u;
      }
    } else start = null;
  }
  if (runB - runA < 8) return null;
  const um = (runA + runB) / 2;
  return {
    x: um * ux + vm * vx,
    z: um * uz + vm * vz,
    yaw: Math.atan2(-uz, ux),
    length: runB - runA,
    width: half * 2
  };
};

export interface DeckColors {
  wood: string;
  brand: string;
  planter: string;
  glass: string;
  bulbs: string;
  shirts: string[];
  skins: string[];
  pants: string;
}

// What the build drives: the deck pops in (k), the crowd arrives (crowd 0..1).
export interface DeckRig {
  k: number;
  crowd: number;
}

// the crowd: bar first, then the dancers by the DJ, then the lounge and the railing; they walk in
// from the door (deck local x, z), by default the stair hut's beside the bar
const crowdOf = (
  L: number,
  W: number,
  count: number,
  door: [number, number] = [L / 2 - 3.4, W / 2 - 1.8]
): Person[] => {
  const out: Person[] = [];
  let salt = 0;
  const near = (x: number, z: number, d: number) =>
    out.some(p => Math.hypot(p.x - x, p.z - z) < d);
  const place = (
    n: number,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    face: (x: number, z: number) => number,
    dancer: boolean
  ) => {
    for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
      const x = x0 + (x1 - x0) * hash(salt++, 41);
      const z = z0 + (z1 - z0) * hash(salt++, 41);
      if (near(x, z, 0.95)) continue;
      out.push({
        x,
        z,
        yaw: face(x, z) + (hash(salt++, 41) - 0.5) * 0.8,
        pose: dancer ? "dance" : "stand",
        arms: dancer && hash(salt++, 41) < 0.45,
        phase: hash(salt++, 41) * Math.PI * 2,
        // everyone comes up through the door beside the bar
        from: door
      });
      i++;
    }
  };
  const hw = W / 2 - 1.6;
  const dj = -L / 2 + 2.5;
  const n = Math.max(0, count);
  // at the bar, facing it
  place(
    Math.round(n * 0.2),
    L / 2 - 6.5,
    L / 2 - 3.3,
    -hw + 1,
    hw - 1,
    () => 0,
    false
  );
  // dancing in front of the DJ, facing it
  place(
    Math.round(n * 0.55),
    dj + 2.5,
    dj + 2.5 + L * 0.36,
    -hw + 0.6,
    hw - 0.6,
    () => Math.PI,
    true
  );
  // around the lounge and along the railing, looking out
  place(
    n - out.length,
    -L / 2 + 5 + L * 0.36,
    L / 2 - 8,
    -hw,
    hw,
    (_, z) => (z > 0 ? -Math.PI / 2 : Math.PI / 2),
    false
  );
  return out;
};

export const RooftopDeck = ({
  spot,
  y,
  colors,
  people,
  bpm,
  rig,
  door
}: {
  spot: DeckSpot;
  y: number;
  colors: DeckColors;
  people: number;
  bpm: number;
  rig: DeckRig;
  // a door in a building's wall at the bar end (+x), in deck local x, z: people walk out of it,
  // and there's no stair hut and no railing on that end
  door?: [number, number];
}) => {
  const L = spot.length;
  const W = spot.width;
  const crowd = React.useMemo(
    () => crowdOf(L, W, people, door),
    [L, W, people, door]
  );
  // string lights zigzagging over the deck: cable segments and bulbs
  const lights = React.useMemo(() => {
    const cables: { x: number; z: number; len: number; yaw: number }[] = [];
    const bulbs: [number, number][] = [];
    const hw = W / 2 - 0.8;
    const step = 6;
    let side = -1;
    for (let x = -L / 2 + 2; x + step <= L / 2 - 2; x += step) {
      const a: XZ = [x, side * hw];
      const b: XZ = [x + step, -side * hw];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      cables.push({
        x: (a[0] + b[0]) / 2,
        z: (a[1] + b[1]) / 2,
        len,
        yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0])
      });
      const n = Math.floor(len / 1.3);
      for (let i = 1; i < n; i++)
        bulbs.push([
          a[0] + ((b[0] - a[0]) * i) / n,
          a[1] + ((b[1] - a[1]) * i) / n
        ]);
      side = -side;
    }
    return { cables, bulbs };
  }, [L, W]);
  const bulbsRef = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = bulbsRef.current;
    if (!m) return;
    const o = new THREE.Object3D();
    lights.bulbs.forEach(([x, z], i) => {
      o.position.set(x, 3.35, z);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [lights]);

  const groupRef = React.useRef<THREE.Group>(null);
  const crowdRig = React.useMemo<CrowdRig>(() => ({ shown: 0 }), []);
  useFrame(() => {
    const g = groupRef.current;
    if (!g) return;
    const k = Math.max(rig.k, 0);
    g.visible = k > 0.001;
    g.scale.setScalar(Math.max(k, 0.001));
    crowdRig.shown = g.visible ? rig.crowd : 0;
  });

  const hw = W / 2;
  const glass = (
    <meshLambertMaterial color={colors.glass} transparent opacity={0.4} />
  );
  const dark = <meshLambertMaterial color="#1E2024" />;
  const planters: number[] = [];
  for (let x = -L / 2 + 3; x + 4 <= L / 2 - 8; x += 5) planters.push(x + 2);
  const lounge = [L * 0.12, L * 0.26].map(x => Math.min(x, L / 2 - 9));
  return (
    <group position={[spot.x, y, spot.z]} rotation-y={spot.yaw}>
      <group ref={groupRef} visible={false}>
        {/* floor and railing */}
        <mesh position={[0, 0.12, 0]} receiveShadow>
          <boxGeometry args={[L, 0.24, W]} />
          <meshLambertMaterial color={colors.wood} />
        </mesh>
        {[
          [0, hw, L, 0],
          [0, -hw, L, 0],
          ...(door ? [] : [[L / 2, 0, W, Math.PI / 2]]),
          [-L / 2, 0, W, Math.PI / 2]
        ].map(([x, z, len, r], i) => (
          <group key={i} position={[x, 0, z]} rotation-y={r}>
            <mesh position={[0, 0.8, 0]}>
              <boxGeometry args={[len, 1.1, 0.08]} />
              {glass}
            </mesh>
            <mesh position={[0, 1.38, 0]}>
              <boxGeometry args={[len, 0.08, 0.14]} />
              <meshLambertMaterial color="#D8DBDE" />
            </mesh>
          </group>
        ))}
        {/* planters with bushes along both long sides */}
        {planters.map(x =>
          [-1, 1].map(s => (
            <group key={`${x}${s}`} position={[x, 0, s * (hw - 0.75)]}>
              <mesh position={[0, 0.55, 0]} castShadow>
                <boxGeometry args={[4, 0.7, 0.9]} />
                <meshLambertMaterial color={colors.planter} />
              </mesh>
              {[-1.3, 0, 1.3].map(dx => (
                <mesh key={dx} position={[dx, 1.15, 0]} castShadow>
                  <icosahedronGeometry args={[0.62, 0]} />
                  <meshLambertMaterial color="#4FA83A" flatShading />
                </mesh>
              ))}
            </group>
          ))
        )}
        {/* the stair hut people come up through (unless they come out of a wall), a tree by the bar */}
        <group position={[L / 2 - 1.5, 0, hw - 1.8]} visible={!door}>
          <mesh position={[0, 1.6, 0]} castShadow>
            <boxGeometry args={[2.6, 3.2, 2.6]} />
            <meshLambertMaterial color="#2C2F34" />
          </mesh>
          <mesh position={[-1.32, 1.2, 0]}>
            <boxGeometry args={[0.05, 2.2, 1.3]} />
            <meshLambertMaterial
              color={colors.brand}
              emissive={colors.brand}
              emissiveIntensity={0.45}
            />
          </mesh>
        </group>
        {[-1].map(s => (
          <group key={s} position={[L / 2 - 1.6, 0, s * (hw - 1.6)]}>
            <mesh position={[0, 0.6, 0]} castShadow>
              <boxGeometry args={[1.8, 0.9, 1.8]} />
              <meshLambertMaterial color={colors.planter} />
            </mesh>
            <mesh position={[0, 2.1, 0]}>
              <cylinderGeometry args={[0.15, 0.2, 2.4, 6]} />
              <meshLambertMaterial color="#6B4A2F" />
            </mesh>
            <mesh position={[0, 4, 0]} castShadow>
              <icosahedronGeometry args={[1.7, 0]} />
              <meshLambertMaterial color="#3E9A36" flatShading />
            </mesh>
          </group>
        ))}
        {/* the bar against the drum */}
        <group position={[L / 2 - 2.4, 0, 0]}>
          <mesh position={[0, 0.8, 0]} castShadow>
            <boxGeometry args={[1.2, 1.1, Math.min(10, W - 6)]} />
            {dark}
          </mesh>
          <mesh position={[-0.62, 0.8, 0]}>
            <boxGeometry args={[0.04, 0.7, Math.min(10, W - 6) * 0.94]} />
            <meshLambertMaterial
              color={colors.brand}
              emissive={colors.brand}
              emissiveIntensity={0.5}
            />
          </mesh>
          <mesh position={[1.4, 1.4, 0]} castShadow>
            <boxGeometry args={[0.6, 2.4, Math.min(10, W - 6)]} />
            {dark}
          </mesh>
        </group>
        {/* DJ booth and speakers */}
        <group position={[-L / 2 + 2.5, 0, 0]}>
          <mesh position={[0, 0.85, 0]} castShadow>
            <boxGeometry args={[1.4, 1.1, 3.4]} />
            {dark}
          </mesh>
          <mesh position={[0.72, 0.85, 0]}>
            <boxGeometry args={[0.04, 0.7, 3.2]} />
            <meshLambertMaterial
              color={colors.brand}
              emissive={colors.brand}
              emissiveIntensity={0.6}
            />
          </mesh>
          {[-1, 1].map(s => (
            <mesh key={s} position={[0, 1.5, s * 3.2]} castShadow>
              <boxGeometry args={[1.3, 2.6, 1.3]} />
              <meshLambertMaterial color="#0F1012" />
            </mesh>
          ))}
        </group>
        {/* sofas under parasols */}
        {lounge.map((x, i) => (
          <group key={i} position={[x, 0, (i % 2 ? 1 : -1) * (hw - 3.6)]}>
            <mesh position={[0, 0.55, -0.9]} castShadow>
              <boxGeometry args={[3.2, 0.6, 0.9]} />
              <meshLambertMaterial color="#F2F1EC" />
            </mesh>
            <mesh position={[-1.4, 0.55, 0.2]} castShadow>
              <boxGeometry args={[0.9, 0.6, 2.4]} />
              <meshLambertMaterial color="#F2F1EC" />
            </mesh>
            <mesh position={[0.3, 0.45, 0.4]}>
              <boxGeometry args={[1.2, 0.4, 1]} />
              <meshLambertMaterial color={colors.wood} />
            </mesh>
            <mesh position={[0, 1.6, 0]}>
              <cylinderGeometry args={[0.06, 0.06, 2.8, 6]} />
              <meshLambertMaterial color="#D8DBDE" />
            </mesh>
            <mesh position={[0, 3.1, 0]} castShadow>
              <coneGeometry args={[2.4, 0.8, 8]} />
              <meshLambertMaterial
                color={i % 2 ? "#FFFFFF" : colors.brand}
                flatShading
              />
            </mesh>
          </group>
        ))}
        {/* string lights */}
        {lights.cables.map((cb, i) => (
          <mesh
            key={i}
            position={[cb.x, 3.45, cb.z]}
            rotation-y={cb.yaw}
            scale={[cb.len, 0.04, 0.04]}
          >
            <boxGeometry />
            <meshBasicMaterial color="#2B2D31" />
          </mesh>
        ))}
        <instancedMesh
          key={`b${lights.bulbs.length}`}
          ref={bulbsRef}
          args={[undefined, undefined, Math.max(lights.bulbs.length, 1)]}
          frustumCulled={false}
        >
          <sphereGeometry args={[0.16, 6, 4]} />
          <meshBasicMaterial color={colors.bulbs} toneMapped={false} />
        </instancedMesh>
        {/* the crowd */}
        <Crowd
          people={crowd}
          colors={colors}
          bpm={bpm}
          rig={crowdRig}
          y={0.3}
        />
      </group>
    </group>
  );
};
