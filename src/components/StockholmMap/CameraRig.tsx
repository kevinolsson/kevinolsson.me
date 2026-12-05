import React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Hero } from "./cityGeometry";

export type Look = Record<string, any>;
export interface Keyframe {
  x: number;
  z: number;
  h: number;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

// Camera position along the timeline: overview first, then each stop in career order.
const sampleCamera = (keys: Keyframe[], t: number, arc: number): Keyframe => {
  if (!keys.length) return { x: 0, z: 0, h: 1000 };
  const i = Math.min(Math.floor(t), keys.length - 2);
  const u = smooth(Math.min(Math.max(t - i, 0), 1));
  const a = keys[i];
  const b = keys[i + 1] ?? keys[i];
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  return {
    x: a.x + (b.x - a.x) * u,
    z: a.z + (b.z - a.z) * u,
    // pull back while traveling, more for longer trips
    h: a.h + (b.h - a.h) * u + Math.sin(Math.PI * u) * dist * arc
  };
};

/*
 * Orthographic camera at a fixed turn and tilt that follows the timeline.
 * The sun moves with the view so shadows stay sharp at every zoom.
 */
export const CameraRig = ({
  keys,
  tRef,
  look
}: {
  keys: Keyframe[];
  tRef: React.RefObject<number>;
  look: Look;
}) => {
  const { camera, size } = useThree();
  const cur = React.useRef<Keyframe | null>(null);
  const sun = React.useRef<THREE.DirectionalLight>(null);
  useFrame((_, dt) => {
    const target = sampleCamera(keys, tRef.current ?? 0, look.flightArc);
    if (!cur.current) cur.current = { ...target };
    // gentle follow so scrubbing never feels jumpy
    const k = 1 - Math.exp(-dt * 10);
    cur.current.x += (target.x - cur.current.x) * k;
    cur.current.z += (target.z - cur.current.z) * k;
    cur.current.h += (target.h - cur.current.h) * k;
    const { x, z, h } = cur.current;
    const az = THREE.MathUtils.degToRad(look.azimuth);
    const el = THREE.MathUtils.degToRad(look.elevation);
    const cam = camera as THREE.OrthographicCamera;
    cam.position.set(
      x + Math.sin(az) * Math.cos(el) * 4000,
      Math.sin(el) * 4000,
      z + Math.cos(az) * Math.cos(el) * 4000
    );
    cam.lookAt(x, 0, z);
    const aspect = size.width / size.height;
    cam.top = h / 2;
    cam.bottom = -h / 2;
    cam.left = (-h * aspect) / 2;
    cam.right = (h * aspect) / 2;
    cam.near = 10;
    cam.far = 12000;
    cam.zoom = 1;
    cam.updateProjectionMatrix();

    const light = sun.current;
    if (light) {
      const saz = THREE.MathUtils.degToRad(look.sunAzimuth);
      const sel = THREE.MathUtils.degToRad(look.sunElevation);
      light.position.set(
        x + Math.sin(saz) * Math.cos(sel) * 3000,
        Math.sin(sel) * 3000,
        z + Math.cos(saz) * Math.cos(sel) * 3000
      );
      light.target.position.set(x, 0, z);
      light.target.updateMatrixWorld();
      const reach = h * Math.max(aspect, 1) * 0.85 + 150;
      const sc = light.shadow.camera;
      sc.left = -reach;
      sc.right = reach;
      sc.top = reach;
      sc.bottom = -reach;
      sc.near = 10;
      sc.far = 7000;
      sc.updateProjectionMatrix();
      light.castShadow = look.shadows;
    }
  });
  return (
    <directionalLight
      ref={sun}
      intensity={look.sun}
      shadow-mapSize={[4096, 4096]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.6}
    />
  );
};

// Moves plain HTML labels to the top of each pin.
export const LabelProjector = ({
  heroes,
  labelRefs,
  enabled
}: {
  heroes: Hero[];
  labelRefs: React.RefObject<(HTMLDivElement | null)[]>;
  enabled: boolean;
}) => {
  const { camera, size } = useThree();
  const v = React.useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    heroes.forEach((h, i) => {
      const el = labelRefs.current?.[i];
      if (!el) return;
      if (!enabled) {
        el.style.display = "none";
        return;
      }
      v.set(h.center[0], h.height + 82, h.center[1]).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const inside =
        x > -100 && x < size.width + 100 && y > -40 && y < size.height + 40;
      el.style.display = inside ? "block" : "none";
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    });
  });
  return null;
};
