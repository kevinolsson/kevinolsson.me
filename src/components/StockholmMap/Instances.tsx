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
 * tree in the city every frame.
 */
const TILE = 400;

interface Tile {
  // indices into the placements, in their original order (colors cycle by it)
  ids: number[];
}

const tilesOf = (placements: Placements, count: number, tile: number) => {
  const d = placements.data;
  const byKey = new Map<string, Tile>();
  for (let i = 0; i < count; i++) {
    const key = `${Math.floor(d[i * 7] / tile)},${Math.floor(d[i * 7 + 2] / tile)}`;
    let t = byKey.get(key);
    if (!t) byKey.set(key, (t = { ids: [] }));
    t.ids.push(i);
  }
  return [...byKey.values()];
};

const InstanceTile = ({
  geometry,
  placements,
  ids,
  cols,
  color,
  scale,
  flatShading,
  castShadow,
  receiveShadow
}: {
  geometry: THREE.BufferGeometry;
  placements: Placements;
  ids: number[];
  cols: THREE.Color[] | null;
  color?: string;
  scale: number;
  flatShading: boolean;
  castShadow: boolean;
  receiveShadow: boolean;
}) => {
  const ref = React.useRef<THREE.InstancedMesh>(null);

  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const d = placements.data;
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
  }, [placements, ids, scale]);

  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh || !cols) return;
    ids.forEach((id, i) => mesh.setColorAt(i, cols[id % cols.length]));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [ids, cols]);

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, ids.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {/* keyed: three.js reads flatShading only when it builds the material */}
      <meshLambertMaterial
        key={String(flatShading)}
        color={cols ? "#ffffff" : color}
        flatShading={flatShading}
      />
    </instancedMesh>
  );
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
  const tiles = React.useMemo(
    () => tilesOf(placements, count, tile),
    [placements, count, tile]
  );
  // by the colors' values, not the array's identity
  const colorKey = colors?.length ? colors.join() : "";
  const cols = React.useMemo(
    () => (colorKey ? colorKey.split(",").map(c => new THREE.Color(c)) : null),
    [colorKey]
  );

  if (!count) return null;
  return (
    <group key={count}>
      {tiles.map((t, i) => (
        <InstanceTile
          key={i}
          geometry={geometry}
          placements={placements}
          ids={t.ids}
          cols={cols}
          color={color}
          scale={scale}
          flatShading={flatShading}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
        />
      ))}
    </group>
  );
};
