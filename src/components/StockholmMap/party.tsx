import React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { hash } from "./cityGeometry";
import { motion, useLifeClock } from "./lifeClock";

/*
 * Party dressing for a finished workplace: balloon bunches tied to anchor points (they sway in
 * the wind on their strings), balloons let go that float up and away, and confetti tumbling
 * down over the site. Everything grows in with rig.k (0 none, 1 full party) and moves on the
 * life clock. All positions are scene meters.
 */

export type XYZ = [number, number, number];
export interface PartyRig {
  k: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const BALLOON = 1.1; // balloon radius (m), exaggerated so they read from the map's height
const STRING = 5;
const CONFETTI = 900;

interface Balloon {
  ax: number;
  ay: number;
  az: number;
  dx: number;
  dz: number;
  len: number;
  phase: number;
  color: number;
}

export const Party = ({
  anchors,
  release,
  area,
  colors,
  confetti,
  floaters: count = 12,
  rig
}: {
  // where bunches are tied
  anchors: XYZ[];
  // where let-go balloons start
  release: XYZ[];
  // where confetti falls: a circle and the heights it falls between
  area: { x: number; z: number; r: number; top: number; bottom: number };
  colors: string[];
  confetti: boolean;
  // how many let-go balloons are in the air at a time
  floaters?: number;
  rig: PartyRig;
}) => {
  const clock = useLifeClock();
  const tied = React.useMemo(() => {
    const out: Balloon[] = [];
    let n = 0;
    anchors.forEach(([ax, ay, az], i) => {
      const count = 3 + Math.floor(hash(i, 3) * 3);
      for (let j = 0; j < count; j++) {
        const a = (j / count) * Math.PI * 2 + hash(i, j) * 0.6;
        const spread = 0.9 + hash(n, 4) * 0.6;
        out.push({
          ax,
          ay,
          az,
          dx: Math.cos(a) * spread,
          dz: Math.sin(a) * spread,
          len: STRING + hash(n, 5) * 2,
          phase: hash(n, 6) * Math.PI * 2,
          color: Math.floor(hash(n, 7) * colors.length)
        });
        n++;
      }
    });
    return out;
  }, [anchors, colors.length]);
  // no let-go balloons without places to let them go from
  const floaters = release.length ? count : 0;
  const balloons = Math.max(tied.length + floaters, 1);

  const geo = React.useMemo(
    () => ({
      balloon: new THREE.SphereGeometry(BALLOON, 12, 10).scale(
        0.85,
        1.05,
        0.85
      ),
      string: new THREE.BoxGeometry(0.05, 1, 0.05).translate(0, 0.5, 0),
      confetti: new THREE.PlaneGeometry(0.7, 0.4)
    }),
    []
  );
  React.useEffect(
    () => () => Object.values(geo).forEach(g => g.dispose()),
    [geo]
  );
  const ballRef = React.useRef<THREE.InstancedMesh>(null);
  const stringRef = React.useRef<THREE.InstancedMesh>(null);
  const confRef = React.useRef<THREE.InstancedMesh>(null);
  const groupRef = React.useRef<THREE.Group>(null);

  React.useLayoutEffect(() => {
    const cols = colors.map(h => new THREE.Color(h));
    const b = ballRef.current;
    if (b) {
      tied.forEach((t, i) => b.setColorAt(i, cols[t.color]));
      for (let i = 0; i < floaters; i++)
        b.setColorAt(
          tied.length + i,
          cols[Math.floor(hash(i, 21) * cols.length)]
        );
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
    const c = confRef.current;
    if (c) {
      for (let i = 0; i < CONFETTI; i++)
        c.setColorAt(i, cols[Math.floor(hash(i, 31) * cols.length)]);
      if (c.instanceColor) c.instanceColor.needsUpdate = true;
    }
  }, [tied, colors, floaters]);

  const st = React.useMemo(
    () => ({
      t: 0,
      acc: 0,
      o: new THREE.Object3D(),
      top: new THREE.Vector3()
    }),
    []
  );
  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const k = THREE.MathUtils.clamp(rig.k, 0, 1);
    g.visible = k > 0.001;
    if (!g.visible) return;
    st.acc += motion.reduced ? 0 : Math.min(delta, 0.1);
    if (!clock.tick) return;
    st.t += st.acc;
    st.acc = 0;
    const t = st.t;
    const o = st.o;
    const b = ballRef.current;
    const s = stringRef.current;
    // tied bunches sway on their strings
    tied.forEach((p, i) => {
      const wind = Math.sin(t * 0.9 + p.phase) * 0.18;
      const lean = Math.cos(t * 0.7 + p.phase * 1.3) * 0.12;
      const len = p.len * k;
      const tx = p.ax + p.dx + Math.sin(wind) * len;
      const ty = p.ay + Math.cos(wind) * Math.cos(lean) * len;
      const tz = p.az + p.dz + Math.sin(lean) * len;
      o.position.set(tx, ty + BALLOON * 0.9, tz);
      o.rotation.set(lean, 0, -wind);
      o.scale.setScalar(Math.max(k, 0.001));
      o.updateMatrix();
      b?.setMatrixAt(i, o.matrix);
      // string from the anchor to the balloon
      const dx = tx - p.ax;
      const dy = ty - p.ay;
      const dz = tz - p.az;
      const l = Math.hypot(dx, dy, dz) || 1;
      o.position.set(p.ax, p.ay, p.az);
      o.quaternion.setFromUnitVectors(UP, st.top.set(dx / l, dy / l, dz / l));
      o.scale.set(1, l, 1);
      o.updateMatrix();
      s?.setMatrixAt(i, o.matrix);
    });
    // let-go balloons float up, drift, and start again from the roofs
    for (let i = 0; i < floaters; i++) {
      const life = 22;
      const u = ((t + hash(i, 11) * life) % life) / life;
      const [rx, ry, rz] = release[i % release.length];
      const rise = u * 95;
      o.position.set(
        rx + Math.sin(t * 0.6 + i) * 3 + u * 18 * (hash(i, 12) - 0.5),
        ry + rise + BALLOON,
        rz + Math.cos(t * 0.5 + i) * 3 + u * 18 * (hash(i, 13) - 0.5)
      );
      o.rotation.set(0, 0, Math.sin(t + i) * 0.15);
      // grow in at the start of a flight, shrink away at the end
      const size = Math.min(1, u * 12, (1 - u) * 6) * k;
      o.scale.setScalar(Math.max(size, 0.001));
      o.updateMatrix();
      b?.setMatrixAt(tied.length + i, o.matrix);
    }
    if (b) b.instanceMatrix.needsUpdate = true;
    if (s) s.instanceMatrix.needsUpdate = true;
    // confetti tumbles down through the air over the site, again and again
    const c = confRef.current;
    if (c) {
      c.visible = confetti;
      const span = area.top - area.bottom;
      for (let i = 0; c.visible && i < CONFETTI; i++) {
        const a = hash(i, 41) * Math.PI * 2;
        const r = Math.sqrt(hash(i, 42)) * area.r;
        const fall = 3 + hash(i, 43) * 2.5;
        const y = area.top - ((t * fall + hash(i, 44) * span) % span);
        o.position.set(
          area.x + Math.cos(a) * r + Math.sin(t * 1.3 + i) * 1.2,
          y,
          area.z + Math.sin(a) * r + Math.cos(t * 1.1 + i * 0.7) * 1.2
        );
        o.rotation.set(t * 3 + i, t * 2.3 + i * 0.5, t * 1.7);
        o.scale.setScalar(k);
        o.updateMatrix();
        c.setMatrixAt(i, o.matrix);
      }
      c.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <instancedMesh
        key={`b${balloons}`}
        ref={ballRef}
        args={[geo.balloon, undefined, balloons]}
        frustumCulled={false}
        castShadow
      >
        <meshLambertMaterial emissive="#ffffff" emissiveIntensity={0.08} />
      </instancedMesh>
      <instancedMesh
        key={`s${tied.length}`}
        ref={stringRef}
        args={[geo.string, undefined, Math.max(tied.length, 1)]}
        frustumCulled={false}
      >
        <meshBasicMaterial color="#E8E8E8" />
      </instancedMesh>
      <instancedMesh
        ref={confRef}
        args={[geo.confetti, undefined, CONFETTI]}
        frustumCulled={false}
      >
        <meshBasicMaterial side={THREE.DoubleSide} toneMapped={false} />
      </instancedMesh>
    </group>
  );
};
