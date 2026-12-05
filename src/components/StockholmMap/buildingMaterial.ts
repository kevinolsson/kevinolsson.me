import React from "react";
import * as THREE from "three";
import { WALL_SLOTS, ROOF_SLOTS } from "./cityGeometry";

export const PALETTE_SIZE = WALL_SLOTS + ROOF_SLOTS;

export interface WindowLook {
  windows: boolean;
  glass: string;
  floorHeight: number;
  bayWidth: number;
  // glass height as a share of the floor (0..1)
  windowHeight?: number;
  // frame between two panes as a share of the bay (0 = one ribbon of glass)
  mullion?: number;
}

/*
 * Lambert material for buildings.
 * - Each face takes its color from a live palette, picked by the "pal" attribute.
 * - Walls get flat window bands, drawn in the shader from world position: one band per floor,
 *   split into bays. Far away, where windows would shimmer, they fade into the wall color.
 * - "override" paints every face one color (used for the brand-colored workplace buildings).
 *   mat.userData.uniforms exposes uUseOverride (0..1 blend) and uGlazeY (glaze only below this
 *   world height) so a caller can animate the glaze per frame.
 */
export const useBuildingMaterial = (
  palette: string[],
  look: WindowLook,
  override?: string
) => {
  const mat = React.useMemo(() => {
    const uniforms = {
      uPalette: {
        value: Array.from({ length: PALETTE_SIZE }, () => new THREE.Color())
      },
      uGlass: { value: new THREE.Color() },
      uOverride: { value: new THREE.Color() },
      uUseOverride: { value: 0 },
      // brand glaze only below this world height (animate it to fill a building bottom to top)
      uGlazeY: { value: 1e6 },
      uWindows: { value: 1 },
      uFloor: { value: 3.4 },
      uBay: { value: 2.8 },
      uWinH: { value: 0.46 },
      uMullion: { value: 0.32 }
    };
    const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
attribute float pal;
attribute float top;
uniform vec3 uPalette[${PALETTE_SIZE}];
varying vec3 vPal;
varying vec3 vWorld;
varying vec3 vFaceNormal;
varying float vTop;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
vPal = uPalette[int(pal + 0.5)];
vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
vFaceNormal = normal;
// roof height in world space, so a scaled or moved mesh keeps its windows below the roof
vTop = top > 0.0 ? (modelMatrix * vec4(position.x, top, position.z, 1.0)).y : 0.0;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform vec3 uGlass;
uniform vec3 uOverride;
uniform float uUseOverride;
uniform float uGlazeY;
uniform float uWindows;
uniform float uFloor;
uniform float uBay;
uniform float uWinH;
uniform float uMullion;
varying vec3 vPal;
varying vec3 vWorld;
varying vec3 vFaceNormal;
varying float vTop;`
        )
        .replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          `vec3 base = mix(vPal, uOverride, uUseOverride * step(vWorld.y, uGlazeY));
vec3 surface = base;
if (uWindows > 0.5 && vTop > 0.0 && abs(vFaceNormal.y) < 0.5) {
  float y = vWorld.y;
  float along = dot(vWorld.xz, vec2(-vFaceNormal.z, vFaceNormal.x));
  float fy = fract(y / uFloor);
  float fx = fract(along / uBay);
  float sill = 0.55 - uWinH * 0.5;
  float win = step(sill, fy) * step(fy, sill + uWinH)
    * step(uMullion * 0.5, fx) * step(fx, 1.0 - uMullion * 0.5)
    * step(3.0, y) * step(y, vTop - 1.2);
  vec3 near = mix(base, uGlass, win);
  vec3 far = mix(base, uGlass, 0.2);
  float px = max(fwidth(y / uFloor), fwidth(along / uBay));
  surface = mix(near, far, smoothstep(0.12, 0.3, px));
}
vec4 diffuseColor = vec4( diffuse * surface, opacity );`
        );
    };
    m.userData.uniforms = uniforms;
    return m;
  }, []);

  const u = mat.userData.uniforms;
  const key = palette.join();
  React.useEffect(() => {
    palette.forEach((c, i) => u.uPalette.value[i].set(c));
    // palette is compared by its joined key
  }, [key, u]);
  React.useEffect(() => {
    u.uGlass.value.set(look.glass);
    u.uWindows.value = look.windows ? 1 : 0;
    u.uFloor.value = look.floorHeight;
    u.uBay.value = look.bayWidth;
    u.uWinH.value = look.windowHeight ?? 0.46;
    u.uMullion.value = look.mullion ?? 0.32;
  }, [
    look.glass,
    look.windows,
    look.floorHeight,
    look.bayWidth,
    look.windowHeight,
    look.mullion,
    u
  ]);
  React.useEffect(() => {
    u.uUseOverride.value = override ? 1 : 0;
    if (override) u.uOverride.value.set(override);
  }, [override, u]);
  return mat;
};
