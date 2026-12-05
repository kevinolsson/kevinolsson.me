import React from "react";
import * as THREE from "three";
import { Placements } from "./cityGeometry";

/*
 * Draws one geometry many times from a Placements list (x, y, z, sizeX, sizeY, sizeZ, rotation).
 * The geometry should sit on y = 0 and be 1 unit in size; placements scale it.
 * Optional colors are cycled per instance.
 */
export const Instances = ({
  geometry,
  placements,
  color,
  colors,
  scale = 1,
  amount = 1,
  flatShading = false,
  castShadow = true,
  receiveShadow = false
}: {
  geometry: THREE.BufferGeometry;
  placements: Placements;
  color?: string;
  colors?: string[];
  scale?: number;
  amount?: number;
  flatShading?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) => {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const count = Math.floor(placements.count * amount);

  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const d = placements.data;
    for (let i = 0; i < count; i++) {
      const o = i * 7;
      p.set(d[o], d[o + 1], d[o + 2]);
      s.set(d[o + 3] * scale, d[o + 4] * scale, d[o + 5] * scale);
      // a map-space angle (counter-clockwise from east) is the same turn around +y in scene space
      q.setFromAxisAngle(up, d[o + 6]);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [placements, count, scale]);

  const colorKey = colors?.join();
  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !colors?.length) return;
    const cols = colors.map(c => new THREE.Color(c));
    for (let i = 0; i < count; i++) mesh.setColorAt(i, cols[i % cols.length]);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [count, colorKey]);

  if (!count) return null;
  return (
    <instancedMesh
      key={count}
      ref={ref}
      args={[geometry, undefined, count]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {/* keyed: three.js reads flatShading only when it builds the material */}
      <meshLambertMaterial
        key={String(flatShading)}
        color={colors?.length ? "#ffffff" : color}
        flatShading={flatShading}
      />
    </instancedMesh>
  );
};
