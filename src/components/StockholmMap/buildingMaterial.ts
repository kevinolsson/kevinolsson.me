import React from "react";
import * as THREE from "three";
import { WALL_SLOTS, ROOF_SLOTS, ROOF_CODE } from "./cityGeometry";
import { popTexture, POPS_H, POPS_W } from "./routePops";
import { nightUniforms } from "./night";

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
  // share of roofs that are red, and green (the rest are the two greys)
  roofRed?: number;
  roofGreen?: number;
  // how much the real colors of detailed buildings show over the palette (0..1)
  tagColors?: number;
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
      uRoofRed: { value: 0.14 },
      uRoofGreen: { value: 0.05 },
      uTagColors: { value: 1 },
      uMullion: { value: 0.32 },
      // route pops (RoutePops): per building, its stretch and its base height
      uPops: { value: popTexture },
      uPopsSize: { value: new THREE.Vector2(POPS_W, POPS_H) },
      // night (night.ts): shared by every building material, so one write updates them all
      ...nightUniforms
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
uniform float uRoofRed;
uniform float uRoofGreen;
uniform float uTagColors;
attribute vec4 col;
attribute float bid;
uniform sampler2D uPops;
uniform vec2 uPopsSize;
varying vec3 vPal;
varying vec3 vWorld;
varying vec3 vFaceNormal;
varying float vTop;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
// a pop along a flight's route (RoutePops): the building stretches up from its base and back
vec3 popped = position;
float popTop = top;
if (bid > 0.5) {
  float n = bid - 1.0;
  vec2 cell = (vec2(mod(n, uPopsSize.x), floor(n / uPopsSize.x)) + 0.5) / uPopsSize;
  vec4 pp = texture2D(uPops, cell);
  popped.y = pp.g + (position.y - pp.g) * pp.r;
  if (top > 0.0) popTop = pp.g + (top - pp.g) * pp.r;
  transformed = popped;
}
if (pal > ${(ROOF_CODE - 0.5).toFixed(1)}) {
  // roofs: slots 1 and 2 are greys, 3 is red, 4 is green
  float r = pal - ${ROOF_CODE.toFixed(1)};
  if (r < uRoofRed) vPal = uPalette[${WALL_SLOTS + 2}];
  else if (r < uRoofRed + uRoofGreen) vPal = uPalette[${WALL_SLOTS + 3}];
  else if (fract(r * 13.7) < 0.5) vPal = uPalette[${WALL_SLOTS}];
  else vPal = uPalette[${WALL_SLOTS + 1}];
} else vPal = uPalette[int(pal + 0.5)];
// detailed buildings carry their real colors
vPal = mix(vPal, col.rgb, col.a * uTagColors);
vWorld = (modelMatrix * vec4(popped, 1.0)).xyz;
vFaceNormal = normal;
// roof height in world space, so a scaled or moved mesh keeps its windows below the roof
vTop = top > 0.0 ? (modelMatrix * vec4(position.x, popTop, position.z, 1.0)).y : 0.0;`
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
uniform float uNight;
uniform float uLitShare;
uniform vec3 uLitColor;
uniform float uWinGlow;
varying vec3 vPal;
varying vec3 vWorld;
varying vec3 vFaceNormal;
varying float vTop;`
        )
        .replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          `vec3 base = mix(vPal, uOverride, uUseOverride * step(vWorld.y, uGlazeY));
vec3 surface = base;
// at night some windows are lit: they glow warm (added to the emissive below)
vec3 nightGlow = vec3(0.0);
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
  float farness = smoothstep(0.12, 0.3, px);
  surface = mix(near, far, farness);
  if (uNight > 0.0) {
    // which windows are lit: a hash of the floor, the bay and the wall's direction
    vec2 cellId = vec2(floor(y / uFloor), floor(along / uBay));
    float h = fract(sin(dot(cellId + vFaceNormal.xz * 17.0, vec2(12.9898, 78.233))) * 43758.5453);
    float lit = step(h, uLitShare) * win;
    // far away the windows blur into the wall: a faint even glow instead
    float glow = mix(lit, uLitShare * 0.07 * step(3.0, y) * step(y, vTop - 1.2), farness);
    nightGlow = uLitColor * glow * uWinGlow * uNight;
  }
}
vec4 diffuseColor = vec4( diffuse * surface, opacity );`
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
totalEmissiveRadiance += nightGlow;`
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
    u.uRoofRed.value = look.roofRed ?? 0.14;
    u.uRoofGreen.value = look.roofGreen ?? 0.05;
    u.uTagColors.value = look.tagColors ?? 1;
  }, [
    look.glass,
    look.windows,
    look.floorHeight,
    look.bayWidth,
    look.windowHeight,
    look.mullion,
    look.roofRed,
    look.roofGreen,
    look.tagColors,
    u
  ]);
  React.useEffect(() => {
    u.uUseOverride.value = override ? 1 : 0;
    if (override) u.uOverride.value.set(override);
  }, [override, u]);
  return mat;
};
