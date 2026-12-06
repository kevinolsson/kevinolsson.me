import React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Placements } from "./cityGeometry";
import { night, nightLook, stepNight, updateGlows } from "./night";
import { motion } from "./lifeClock";
import { SIDEWALK_Y } from "./streetGeometry";

/*
 * Eases the night toward `on` (night.ts) and updates the glowing signs. Mounted once in the map.
 */
export const NightDriver = ({ on }: { on: boolean }) => {
  React.useEffect(() => {
    night.target = on ? 1 : 0;
  }, [on]);
  useFrame((_, dt) => {
    stepNight(dt, motion.reduced);
    updateGlows();
  });
  return null;
};

/*
 * The sky light and the background: by day the Light folder's sky and ground light, at night a
 * navy sky over a dark ground, dimmer; the background turns deep navy.
 */
export const NightSky = ({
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
    const e = night.e;
    const h = ref.current;
    if (h) {
      h.color.copy(day.sky).lerp(nightLook.sky, e);
      h.groundColor.copy(day.ground).lerp(nightLook.ground, e);
      h.intensity = ambient + (nightLook.ambient - ambient) * e;
    }
    if (scene.background instanceof THREE.Color)
      scene.background.copy(day.background).lerp(nightLook.background, e);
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
 * Street lamps, at night only: a small glowing head up on a post's height and a soft pool of
 * light on the sidewalk under it. No real lights, just two instanced meshes that fade in with the
 * night. Spots come from the street bake (streetGeometry, buildStreetTrees at the lamp spacing).
 */
export const NightLamps = ({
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
    const e = night.e;
    if (e === shown) return;
    shown = e;
    const on = e > 0.01;
    if (heads.current) heads.current.visible = on;
    if (pools.current) pools.current.visible = on;
    mats.head.color.copy(base).multiplyScalar(0.4 + 0.6 * e);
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
