import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { hash } from "./cityGeometry";
import { useLifeClock } from "./lifeClock";
import { Crowd, CrowdRig, FIG, Person } from "./people";
import { GEO, SHIRTS, SKINS, useWalkers, XY } from "./squareKit";

/*
 * Hamngatan, the busy shopping street from Sergels torg to Norrmalmstorg (NK, Gallerian): many more
 * people on its sidewalks than the street crowds bring, walking both ways (some carrying shopping
 * bags) and standing about in twos and threes. The sidewalks run along its two carriageways, set
 * out from their middles. Owns the "Hamngatan" Tweak folder.
 */

// the carriageways, each in its direction of travel, and how far out the sidewalk's middle is
const EASTBOUND: XY[] = [
  [316, -64],
  [329, -58],
  [335, -57],
  [459, -47],
  [638, -33],
  [659, -27]
];
const WESTBOUND: XY[] = [
  [654, -14],
  [472, -33],
  [458, -39],
  [345, -48],
  [335, -46],
  [322, -36]
];
const OUT = 6.6;
const Y = 0.97;
const BAGS = ["#FFFFFF", "#C49A6C", "#E04B3F", "#2F3237", "#E9C46A"];

// A polyline moved out to its right (in its direction of travel) by d.
const offset = (pts: XY[], d: number): XY[] =>
  pts.map((p, i) => {
    const a = pts[Math.max(i - 1, 0)];
    const b = pts[Math.min(i + 1, pts.length - 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + ((b[1] - a[1]) / l) * d, p[1] - ((b[0] - a[0]) / l) * d];
  });

const SIDEWALKS = [offset(EASTBOUND, OUT), offset(WESTBOUND, OUT)];

export const Hamngatan = () => {
  const clock = useLifeClock();
  const c = useControls(
    "Hamngatan",
    {
      walkers: {
        value: 220,
        min: 0,
        max: 400,
        step: 2,
        label: "people walking"
      },
      groups: {
        value: 30,
        min: 0,
        max: 80,
        step: 1,
        label: "groups standing"
      },
      bags: {
        value: 0.45,
        min: 0,
        max: 1,
        step: 0.05,
        label: "with shopping bags"
      }
    },
    { collapsed: true }
  );

  const walkers = useWalkers(SIDEWALKS, c.walkers, 2.2, 5);

  // groups standing along both sidewalks, by the shop fronts
  const groups = React.useMemo(() => {
    const out: Person[] = [];
    for (let g = 0; g < c.groups; g++) {
      const side = SIDEWALKS[g % 2];
      const k = Math.floor(hash(g, 3) * (side.length - 1));
      const t = hash(g, 5);
      const [x0, y0] = side[k];
      const [x1, y1] = side[k + 1];
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const n = 2 + Math.floor(hash(g, 7) * 2);
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2 + g;
        const px = x + Math.cos(a) * 0.65;
        const py = y + Math.sin(a) * 0.65;
        out.push({
          x: px,
          z: -py,
          yaw: Math.atan2(y - py, x - px),
          pose: "stand",
          phase: g + j * 1.3
        });
      }
    }
    return out;
  }, [c.groups]);

  // shopping bags in the right hand of some of the walkers, moved with them on each tick
  const carriers = React.useMemo(
    () => walkers.map((_, i) => i).filter(i => hash(i, 11) < c.bags),
    [walkers, c.bags]
  );
  const bagRef = React.useRef<THREE.InstancedMesh>(null);
  const o = React.useMemo(() => new THREE.Object3D(), []);
  const col = React.useMemo(() => new THREE.Color(), []);
  React.useLayoutEffect(() => {
    const m = bagRef.current;
    if (!m) return;
    carriers.forEach((i, k) =>
      m.setColorAt(k, col.set(BAGS[Math.floor(hash(i, 13) * BAGS.length)]))
    );
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [carriers, col]);
  const placeBags = React.useCallback(() => {
    const m = bagRef.current;
    if (!m) return;
    carriers.forEach((i, k) => {
      const w = walkers[i];
      // a person's local +x is where they face; their right hand is out at local +z
      const side = 0.42 * FIG;
      o.position.set(
        w.x + Math.sin(w.yaw) * side,
        Y + 0.35 * FIG,
        w.z + Math.cos(w.yaw) * side
      );
      o.rotation.set(0, w.yaw, 0);
      o.scale.set(0.42, 0.5, 0.16);
      o.updateMatrix();
      m.setMatrixAt(k, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [carriers, walkers, o]);
  React.useLayoutEffect(() => placeBags(), [placeBags]);
  useFrame(() => {
    if (clock.tick) placeBags();
  });

  const rig = React.useMemo<CrowdRig>(() => ({ shown: 1 }), []);
  const colors = { shirts: SHIRTS, skins: SKINS, pants: "#2F3540" };
  return (
    <group>
      <Crowd people={walkers} colors={colors} bpm={96} rig={rig} y={Y} />
      <Crowd people={groups} colors={colors} bpm={80} rig={rig} y={Y} />
      {carriers.length > 0 && (
        <instancedMesh
          key={carriers.length}
          ref={bagRef}
          args={[GEO.box, undefined, carriers.length]}
          frustumCulled={false}
        >
          <meshLambertMaterial />
        </instancedMesh>
      )}
    </group>
  );
};
