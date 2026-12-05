import * as THREE from "three";
import type { WaterNav } from "./boatNav";

/*
 * Flat wake material that only draws over water. The clearance grid goes up as a texture;
 * read with linear filtering it gives a smooth shoreline, and fragments on the land side are
 * dropped. So wakes never spill onto the quays, even when they stretch into travel streaks.
 */
export const createWakeMaterial = (nav: WaterNav) => {
  const { w, h, dist } = nav;
  const data = new Uint8Array(w * h);
  for (let k = 0; k < data.length; k++) data[k] = Math.min(255, dist[k]);
  const texture = new THREE.DataTexture(
    data,
    w,
    h,
    THREE.RedFormat,
    THREE.UnsignedByteType
  );
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;

  const uniforms = {
    uWaterMask: { value: texture },
    uMaskOrigin: { value: new THREE.Vector2(nav.x0, nav.y0) },
    uMaskSize: { value: new THREE.Vector2(w * nav.cell, h * nav.cell) },
    // halfway between a land cell (0) and the first water cell (5)
    uMaskEdge: { value: 2.5 / 255 }
  };
  const material = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec2 uMaskOrigin;
uniform vec2 uMaskSize;
varying vec2 vMaskUv;`
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vec4 maskWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  maskWorld = instanceMatrix * maskWorld;
#endif
maskWorld = modelMatrix * maskWorld;
// map space: x east, y north (= -z)
vMaskUv = (vec2(maskWorld.x, -maskWorld.z) - uMaskOrigin) / uMaskSize;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform sampler2D uWaterMask;
uniform float uMaskEdge;
varying vec2 vMaskUv;`
      )
      .replace(
        "void main() {",
        `void main() {
  if (texture2D(uWaterMask, vMaskUv).r < uMaskEdge) discard;`
      );
  };
  material.customProgramCacheKey = () => "stockholm-boat-wake";
  return { material, texture };
};
