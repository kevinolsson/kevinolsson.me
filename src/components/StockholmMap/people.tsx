import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash } from "./cityGeometry";
import { motion, useLifeClock } from "./lifeClock";

/*
 * Small crowds for the workplaces' rooftops, in the street people's style (box legs, shirt and
 * head, size 1.4). Each person has a pose: standing (a slow sway), sitting (on a chair), dancing
 * (bob and twist on the beat, arms pumping if they have them) or playing (stepping side to side,
 * as at a ping pong table). People with a door walk out of it to their spot as they arrive.
 * They move on the life clock, so they step with the timelapse.
 * Positions are in the parent's frame; local +x is where a person faces.
 */

export type Pose = "stand" | "sit" | "dance" | "play";
export interface Person {
  x: number;
  z: number;
  // facing, radians (0 = local +x)
  yaw: number;
  pose: Pose;
  // arms up (dancers cheering)
  arms?: boolean;
  phase: number;
  // how far a player steps side to side (m)
  reach?: number;
  // a door they walk out of to get to their spot (else they are just there)
  from?: [number, number];
}

// What the build drives: how much of the crowd has arrived (0..1), in list order.
export interface CrowdRig {
  shown: number;
}

export interface CrowdColors {
  shirts: string[];
  skins: string[];
  pants: string;
}

export const FIG = 1.4; // people size, as in the street crowds
const SEAT = 0.45; // how much lower a seated person is (at size 1)
const WALK = 4.5; // walking speed (m/s), brisk: it is a timelapse

const box = (
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number
) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

export const Crowd = ({
  people,
  colors,
  bpm,
  rig,
  y = 0
}: {
  people: Person[];
  colors: CrowdColors;
  bpm: number;
  rig: CrowdRig;
  // floor height in the parent's frame
  y?: number;
}) => {
  const clock = useLifeClock();
  const figure = React.useMemo(
    () => ({
      legs: box(0.24, 0.82, 0.34, 0, 0.41, 0),
      torso: box(0.3, 0.63, 0.48, 0, 1.135, 0),
      head: box(0.26, 0.26, 0.26, 0, 1.63, 0),
      arms: mergeGeometries([
        box(0.1, 0.62, 0.1, 0, 1.72, 0.29),
        box(0.1, 0.62, 0.1, 0, 1.72, -0.29)
      ])
    }),
    []
  );
  React.useEffect(
    () => () => Object.values(figure).forEach(g => g.dispose()),
    [figure]
  );
  const legsRef = React.useRef<THREE.InstancedMesh>(null);
  const torsoRef = React.useRef<THREE.InstancedMesh>(null);
  const headRef = React.useRef<THREE.InstancedMesh>(null);
  const armsRef = React.useRef<THREE.InstancedMesh>(null);
  const armIdx = React.useMemo(
    () => people.map((p, i) => (p.arms ? i : -1)).filter(i => i >= 0),
    [people]
  );

  React.useLayoutEffect(() => {
    const shirts = colors.shirts.map(h => new THREE.Color(h));
    const skins = colors.skins.map(h => new THREE.Color(h));
    const skin = (i: number) => skins[Math.floor(hash(i, 78) * skins.length)];
    people.forEach((_, i) => {
      torsoRef.current?.setColorAt(
        i,
        shirts[Math.floor(hash(i, 77) * shirts.length)]
      );
      headRef.current?.setColorAt(i, skin(i));
    });
    armIdx.forEach((p, j) => armsRef.current?.setColorAt(j, skin(p)));
    for (const m of [torsoRef.current, headRef.current, armsRef.current])
      if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, [people, armIdx, colors.shirts, colors.skins]);

  const st = React.useMemo(
    () => ({
      t: 0,
      acc: 0,
      o: new THREE.Object3D(),
      last: -1,
      walking: false,
      // when each person came out of the door (-1 not there)
      since: new Float32Array(0)
    }),
    []
  );
  if (st.since.length !== people.length)
    st.since = new Float32Array(people.length).fill(-1);
  useFrame((_, delta) => {
    // reduced motion: people stand where they belong, still
    st.acc += motion.reduced ? 0 : Math.min(delta, 0.1);
    const shown = Math.round(
      THREE.MathUtils.clamp(rig.shown, 0, 1) * people.length
    );
    // nothing to move while nobody is there
    if (shown === 0 && st.last === 0) return;
    if (!clock.tick && shown === st.last && !st.walking) return;
    st.last = shown;
    st.t += st.acc;
    st.acc = 0;
    const beat = (st.t * bpm) / 60;
    const o = st.o;
    let a = 0;
    st.walking = false;
    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      const on = i < shown;
      if (!on) st.since[i] = -1;
      else if (st.since[i] < 0) st.since[i] = st.t;
      const ph = beat * Math.PI * 2 + p.phase;
      let px = p.x;
      let pz = p.z;
      let lift = 0;
      let turn = Math.sin(ph / 8) * 0.15;
      // on the way out of the door: walk, bobbing a little with each step
      let yaw = p.yaw;
      let walking = false;
      if (on && p.from) {
        const dx = p.x - p.from[0];
        const dz = p.z - p.from[1];
        const dist = Math.hypot(dx, dz);
        const went = motion.reduced ? dist : (st.t - st.since[i]) * WALK;
        if (went < dist) {
          walking = true;
          st.walking = true;
          px = p.from[0] + (dx / dist) * went;
          pz = p.from[1] + (dz / dist) * went;
          yaw = Math.atan2(-dz, dx);
          lift = Math.abs(Math.sin(went * 2.2)) * 0.12;
          turn = 0;
        }
      }
      if (walking) {
        // already set
      } else if (p.pose === "dance") {
        lift = Math.abs(Math.sin(ph / 2)) * 0.35;
        turn = Math.sin(ph / 4) * 0.5;
      } else if (p.pose === "sit") {
        // lowered onto the seat; the legs go down out of sight under the chair
        lift = -SEAT * FIG;
        turn = Math.sin(ph / 10) * 0.1;
      } else if (p.pose === "play") {
        const side = Math.sin(st.t * 3.1 + p.phase) * (p.reach ?? 1);
        px += -Math.sin(p.yaw) * side;
        pz += -Math.cos(p.yaw) * side;
        turn = 0;
      }
      const s = on ? FIG : 0.0001;
      o.position.set(px, y + lift, pz);
      o.rotation.set(0, yaw + turn, 0);
      o.scale.set(s, s, s);
      o.updateMatrix();
      legsRef.current?.setMatrixAt(i, o.matrix);
      torsoRef.current?.setMatrixAt(i, o.matrix);
      headRef.current?.setMatrixAt(i, o.matrix);
      if (p.arms) {
        // arms pump with the beat
        const up = 0.6 + 0.4 * Math.abs(Math.sin(ph / 2));
        o.scale.set(s, s * up, s);
        o.updateMatrix();
        armsRef.current?.setMatrixAt(a, o.matrix);
        a++;
      }
    }
    for (const m of [
      legsRef.current,
      torsoRef.current,
      headRef.current,
      armsRef.current
    ])
      if (m) m.instanceMatrix.needsUpdate = true;
  });

  const n = Math.max(people.length, 1);
  return (
    <group>
      <instancedMesh
        key={`l${n}`}
        ref={legsRef}
        args={[figure.legs, undefined, n]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial color={colors.pants} />
      </instancedMesh>
      <instancedMesh
        key={`t${n}`}
        ref={torsoRef}
        args={[figure.torso, undefined, n]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh
        key={`h${n}`}
        ref={headRef}
        args={[figure.head, undefined, n]}
        frustumCulled={false}
      >
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh
        key={`a${armIdx.length}`}
        ref={armsRef}
        args={[figure.arms, undefined, Math.max(armIdx.length, 1)]}
        frustumCulled={false}
      >
        <meshLambertMaterial />
      </instancedMesh>
    </group>
  );
};
