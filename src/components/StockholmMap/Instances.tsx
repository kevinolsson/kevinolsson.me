import React from "react";
import * as THREE from "three";
import { Placements } from "./cityGeometry";

/*
 * Draws one geometry many times from a Placements list (x, y, z, sizeX, sizeY, sizeZ, rotation).
 * The geometry should sit on y = 0 and be 1 unit in size; placements scale it.
 * Optional colors are cycled per instance.
 *
 * The instances are split into square tiles (`tile` m), one instanced mesh each with its own bounds,
 * so three skips the tiles off screen (and outside the sun's shadow box) instead of drawing every
 * tree in the city every frame. The meshes are made here directly, sharing one material.
 */
const TILE = 400;

const tilesOf = (placements: Placements, count: number, tile: number) => {
  const d = placements.data;
  const byKey = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const key =
      (Math.floor(d[i * 7] / tile) + 32768) * 65536 +
      (Math.floor(d[i * 7 + 2] / tile) + 32768);
    const ids = byKey.get(key);
    if (ids) ids.push(i);
    else byKey.set(key, [i]);
  }
  return [...byKey.values()];
};

export const Instances = ({
  geometry,
  placements,
  color,
  colors,
  scale = 1,
  amount = 1,
  flatShading = false,
  castShadow = true,
  receiveShadow = false,
  tile = TILE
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
  tile?: number;
}) => {
  const count = Math.floor(placements.count * amount);
  const material = React.useMemo(() => new THREE.MeshLambertMaterial(), []);
  React.useEffect(() => () => material.dispose(), [material]);

  // the tiles' meshes, each with the indices of its instances (in their original order)
  const tiles = React.useMemo(
    () =>
      tilesOf(placements, count, tile).map(ids => ({
        ids,
        mesh: new THREE.InstancedMesh(geometry, material, ids.length)
      })),
    [placements, count, tile, geometry, material]
  );
  React.useEffect(() => () => tiles.forEach(t => t.mesh.dispose()), [tiles]);
  React.useLayoutEffect(() => {
    tiles.forEach(({ mesh }) => {
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
    });
  }, [tiles, castShadow, receiveShadow]);

  React.useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const d = placements.data;
    tiles.forEach(({ ids, mesh }) => {
      ids.forEach((id, i) => {
        const o = id * 7;
        p.set(d[o], d[o + 1], d[o + 2]);
        s.set(d[o + 3] * scale, d[o + 4] * scale, d[o + 5] * scale);
        // a map-space angle (counter-clockwise from east) is the same turn around +y in scene space
        q.setFromAxisAngle(up, d[o + 6]);
        m.compose(p, q, s);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      // the tile's own bounds, so it's culled when off screen
      mesh.computeBoundingSphere();
    });
  }, [tiles, placements, scale]);

  // by the colors' values, not the array's identity
  const colorKey = colors?.length ? colors.join() : "";
  React.useLayoutEffect(() => {
    material.color.set(colorKey ? "#ffffff" : (color ?? "#ffffff"));
    if (!colorKey) return;
    const cols = colorKey.split(",").map(c => new THREE.Color(c));
    tiles.forEach(({ ids, mesh }) => {
      ids.forEach((id, i) => mesh.setColorAt(i, cols[id % cols.length]));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [tiles, material, colorKey, color]);

  // three reads flatShading only when it builds the shader
  React.useLayoutEffect(() => {
    if (material.flatShading === flatShading) return;
    material.flatShading = flatShading;
    material.needsUpdate = true;
  }, [material, flatShading]);

  if (!count) return null;
  return (
    <group>
      {tiles.map(({ mesh }, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
};
