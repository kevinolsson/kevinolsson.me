import React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Placements } from "./cityGeometry";
import { dusk, duskLook, duskUniforms, stepDusk, updateGlows } from "./dusk";
import { motion } from "./lifeClock";
import { SIDEWALK_Y } from "./streetGeometry";

/*
 * Eases dusk toward `on` (dusk.ts) and updates the glowing signs. Mounted once in the map.
 * The map starts straight in the page's mode (dark mode opens at dusk, with no fade from day);
 * only a later switch of the theme eases.
 */
export const DuskDriver = ({ on }: { on: boolean }) => {
  const started = React.useRef(false);
  if (!started.current) {
    // before the first frame renders: start where the page already is
    started.current = true;
    dusk.target = dusk.k = on ? 1 : 0;
    dusk.e = dusk.k;
    duskUniforms.uDusk.value = dusk.e;
  }
  React.useEffect(() => {
    dusk.target = on ? 1 : 0;
  }, [on]);
  useFrame((_, dt) => {
    stepDusk(dt, motion.reduced);
    updateGlows();
  });
  return null;
};

/*
 * The sky light and the background: by day the Light folder's sky and ground light; at dusk a
 * lavender sky over warm ground, so the shadow sides go cool; the background turns dusky rose.
 */
export const DuskSky = ({
  sky,
  ground,
  ambient,
  background
}: {
  sky: string;
  ground: string;
  ambient: number;
  background: string;
}) => {
  const ref = React.useRef<THREE.HemisphereLight>(null);
  const scene = useThree(s => s.scene);
  const day = React.useMemo(
    () => ({
      sky: new THREE.Color(),
      ground: new THREE.Color(),
      background: new THREE.Color()
    }),
    []
  );
  React.useEffect(() => {
    day.sky.set(sky);
    day.ground.set(ground);
    day.background.set(background);
  }, [day, sky, ground, background]);
  useFrame(() => {
    const e = dusk.e;
    const h = ref.current;
    if (h) {
      h.color.copy(day.sky).lerp(duskLook.sky, e);
      h.groundColor.copy(day.ground).lerp(duskLook.ground, e);
      h.intensity = ambient + (duskLook.ambient - ambient) * e;
    }
    if (scene.background instanceof THREE.Color)
      scene.background.copy(day.background).lerp(duskLook.background, e);
  });
  return <hemisphereLight ref={ref} args={[sky, ground, ambient]} />;
};

// a soft round pool of light: white in the middle fading out, tinted by the material
const poolTexture = (() => {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (!g) return null;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.35, "rgba(255,255,255,0.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const head = new THREE.OctahedronGeometry(0.5, 0);
const pool = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/*
 * Street lamps, just switching on at dusk: a small glowing head up on a post's height and a soft
 * pool of light on the sidewalk under it. No real lights, just two instanced meshes that fade in
 * with the dusk. Spots come from the street bake (streetGeometry, buildStreetTrees at the lamp
 * spacing).
 */
export const DuskLamps = ({
  spots,
  color,
  size,
  poolSize,
  poolGlow,
  height
}: {
  spots: Placements;
  color: string;
  size: number;
  poolSize: number;
  poolGlow: number;
  height: number;
}) => {
  const heads = React.useRef<THREE.InstancedMesh>(null);
  const pools = React.useRef<THREE.InstancedMesh>(null);
  const mats = React.useMemo(
    () => ({
      head: new THREE.MeshBasicMaterial({ toneMapped: false }),
      pool: new THREE.MeshBasicMaterial({
        map: poolTexture,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      })
    }),
    []
  );
  React.useEffect(
    () => () => {
      mats.head.dispose();
      mats.pool.dispose();
    },
    [mats]
  );
  const base = React.useMemo(() => new THREE.Color(), []);
  React.useEffect(() => {
    base.set(color);
  }, [base, color]);
  React.useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const d = spots.data;
    for (const [m, y, s] of [
      [heads.current, height, size],
      [pools.current, SIDEWALK_Y + 0.08, poolSize]
    ] as [THREE.InstancedMesh | null, number, number][]) {
      if (!m) continue;
      for (let i = 0; i < spots.count; i++) {
        o.position.set(d[i * 7], y, d[i * 7 + 2]);
        o.scale.setScalar(s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [spots, size, poolSize, height]);
  let shown = -1;
  useFrame(() => {
    const e = dusk.e;
    if (e === shown) return;
    shown = e;
    const on = e > 0.01;
    if (heads.current) heads.current.visible = on;
    if (pools.current) pools.current.visible = on;
    // just switching on: soft, not full night
    mats.head.color.copy(base).multiplyScalar(0.25 + 0.45 * e);
    mats.pool.color.copy(base);
    mats.pool.opacity = poolGlow * e;
  });
  if (!spots.count) return null;
  return (
    <group>
      <instancedMesh
        key={`h${spots.count}`}
        ref={heads}
        args={[head, mats.head, spots.count]}
        visible={false}
      />
      <instancedMesh
        key={`p${spots.count}`}
        ref={pools}
        args={[pool, mats.pool, spots.count]}
        visible={false}
        renderOrder={2}
      />
    </group>
  );
};
