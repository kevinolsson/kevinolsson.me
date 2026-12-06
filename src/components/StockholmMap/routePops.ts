import * as THREE from "three";

/*
 * The route pops' shared state: one texel per city building (by its index in city.json), red its
 * vertical stretch (1: as built) and green the height it stretches from. The building material reads
 * it in its vertex shader through the "bid" attribute (building index + 1), RoutePops writes it.
 */
export const POPS_W = 256;
export const POPS_H = 128;

const data = new Float32Array(POPS_W * POPS_H * 4);
for (let i = 0; i < POPS_W * POPS_H; i++) data[i * 4] = 1;

export const popTexture = new THREE.DataTexture(
  data,
  POPS_W,
  POPS_H,
  THREE.RGBAFormat,
  THREE.FloatType
);
popTexture.magFilter = THREE.NearestFilter;
popTexture.minFilter = THREE.NearestFilter;
popTexture.needsUpdate = true;

// Stretch building i (0-based) to `scale` from height `base`.
export const setPop = (i: number, scale: number, base: number) => {
  if (i < 0 || i >= POPS_W * POPS_H) return;
  data[i * 4] = scale;
  data[i * 4 + 1] = base;
};
