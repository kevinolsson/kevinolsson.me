import React from "react";
import * as THREE from "three";

/*
 * Shared pieces for the squares that are dialed in by hand (Brunkebergstorg, Hötorget,
 * Centralplan): the stone paving drawn from world position, instanced props, unit geometries and
 * the palettes for flowers, bikes and people. Map coordinates are meters, x east, y north.
 */

// the paving: above the road paving (0.95), under the asphalt (1.0)
export const Y = 0.97;
// zebra stripes, on the asphalt
export const MARK_Y = 1.03;

export type XY = [number, number];
export const rad = THREE.MathUtils.degToRad;
// map (x east, y north) to the scene (x, z = -y)
export const sx = ([x, y]: XY, h = Y): [number, number, number] => [x, h, -y];

// The paving: light stone with darker bands on a wide grid and fine joints, from world position.
export const pavingMaterial = () => {
  const uniforms = {
    uLight: { value: new THREE.Color() },
    uDark: { value: new THREE.Color() },
    uBand: { value: 8 },
    uBandW: { value: 1.2 },
    uTile: { value: 1.6 },
    uJoint: { value: 0.08 },
    uTurn: { value: 0 }
  };
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vMap;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vec4 wp = modelMatrix * vec4(position, 1.0);
vMap = vec2(wp.x, -wp.z);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uLight;
uniform vec3 uDark;
uniform float uBand;
uniform float uBandW;
uniform float uTile;
uniform float uJoint;
uniform float uTurn;
varying vec2 vMap;`
      )
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        `float c = cos(uTurn);
float s = sin(uTurn);
vec2 p = vec2(dot(vMap, vec2(c, s)), dot(vMap, vec2(-s, c)));
float fw = max(fwidth(p.x), fwidth(p.y));
// the darker bands on the wide grid
vec2 bd = abs(fract(p / uBand + 0.5) - 0.5) * uBand;
float band = 1.0 - smoothstep(uBandW * 0.5 - fw, uBandW * 0.5 + fw, min(bd.x, bd.y));
// the fine joints between the stones, fading out far away so they don't shimmer
vec2 td = abs(fract(p / uTile + 0.5) - 0.5) * uTile;
float joint = 1.0 - smoothstep(0.05 - fw, 0.05 + fw, min(td.x, td.y));
joint *= 1.0 - smoothstep(0.08 * uTile, 0.3 * uTile, fw);
vec3 col = mix(uLight, uDark, band) * (1.0 - joint * uJoint);
vec4 diffuseColor = vec4( diffuse * col, opacity );`
      );
  };
  m.userData.uniforms = uniforms;
  return m;
};

// Boxes, cylinders and the like, many of one kind: one instanced mesh. Each item is a position, a
// scale, a turn about y, a tilt and (if the mesh has colors) a color.
export interface Item {
  p: [number, number, number];
  s: [number, number, number];
  r?: number;
  // a tilt about the item's own x axis, after the turn
  t?: number;
  c?: string;
}
export const Many = ({
  items,
  geometry,
  material,
  shadow = true
}: {
  items: Item[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadow?: boolean;
}) => {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.scale.set(...it.s);
      o.rotation.set(it.t ?? 0, it.r ?? 0, 0, "YXZ");
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (it.c) m.setColorAt(i, col.set(it.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[geometry, material, items.length]}
      castShadow={shadow}
      receiveShadow
      frustumCulled={false}
    />
  );
};

export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  disc: new THREE.CylinderGeometry(1, 1, 1, 32).translate(0, 0.5, 0),
  post: new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0),
  ring: new THREE.TorusGeometry(1, 0.12, 6, 16),
  // a square umbrella: a flat four-sided cone
  umbrella: new THREE.ConeGeometry(1, 1, 4, 1)
    .rotateY(Math.PI / 4)
    .translate(0, 0.5, 0),
  jet: new THREE.ConeGeometry(0.5, 1, 6, 1, true).translate(0, 0.5, 0),
  canopy: new THREE.IcosahedronGeometry(1, 1),
  bloom: new THREE.IcosahedronGeometry(1, 0)
};

export const FLOWERS = [
  "#F28DB2",
  "#E8505B",
  "#F7D154",
  "#FFFFFF",
  "#B07CE8",
  "#F59A4A"
];
export const BIKES = [
  "#2F3540",
  "#E8505B",
  "#3A7BD5",
  "#F2F2EE",
  "#4FA36B",
  "#E9C46A"
];
export const SHIRTS = [
  "#FFFFFF",
  "#BFD7EA",
  "#1D3557",
  "#E9C46A",
  "#E76F51",
  "#2A9D8F",
  "#F4A3B4",
  "#3A3D42"
];
export const SKINS = ["#EDC3A0", "#C98E64", "#8D5A3B", "#F3D2B5"];
