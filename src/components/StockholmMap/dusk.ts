import * as THREE from "three";

/*
 * Dusk: the map's dark-mode look, golden hour into early blue hour. One shared state, eased toward
 * its target by DuskDriver (Dusk.tsx) and read every frame by what changes at dusk: the sun and
 * the sky (CameraRig, DuskSky), the building shader's lit windows (buildingMaterial, through the
 * shared uniforms below), the street lamps, the cars' lights and the heroes' signs (duskGlow).
 *
 * It's mostly the light: the sun sinks low behind the camera and turns orange-peach, so the
 * walls facing it glow warm and the shadows stretch long; the sky light turns lavender, so the
 * shadow sides go cool. A soft peach-to-lavender wash over the picture (StockholmMap.css) gives it
 * the sky's gradient. Lit windows, lamps, car lights and signs only glow gently: it isn't night yet.
 */
export const dusk = {
  // where it's heading (0 day, 1 dusk)
  target: 0,
  // where it is, linear; e is the eased value everything reads
  k: 0,
  e: 0
};

// Dusk's settings (the Dusk folder in Tweak), filled in by StockholmMap.
export const duskLook = {
  fade: 1,
  background: new THREE.Color("#D8A7B2"),
  sunColor: new THREE.Color("#FF9A5C"),
  sun: 2.7,
  // the sun's height at dusk (°): low, for long shadows
  elevation: 13,
  sky: new THREE.Color("#9C9EE0"),
  ground: new THREE.Color("#D99A7E"),
  ambient: 0.95,
  signGlow: 0.45
};

// Uniforms shared by every building material (the same objects, so one write updates them all).
export const duskUniforms = {
  uDusk: { value: 0 },
  // share of windows lit at dusk
  uLitShare: { value: 0.16 },
  uLitColor: { value: new THREE.Color("#FFC56E") },
  // how strongly a lit window glows
  uWinGlow: { value: 0.75 }
};

const smooth = (x: number) => x * x * (3 - 2 * x);

// One step toward the target: `fade` seconds from day to dusk; instant with reduced motion.
export const stepDusk = (dt: number, reduced: boolean) => {
  if (reduced || duskLook.fade <= 0) dusk.k = dusk.target;
  else {
    const d = dusk.target - dusk.k;
    const step = Math.min(dt, 0.1) / duskLook.fade;
    dusk.k += Math.max(-step, Math.min(step, d));
  }
  dusk.e = smooth(dusk.k);
  duskUniforms.uDusk.value = dusk.e;
};

/*
 * Signs and logos that glow gently at dusk: register a material and its glow color; at dusk its
 * emissive eases from what it had by day to that color at `strength` (times the Dusk folder's
 * sign glow). DuskDriver updates them every frame.
 */
interface Glow {
  mat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  color: THREE.Color;
  strength: number;
  dayColor: THREE.Color;
  dayIntensity: number;
}
const glows = new Set<Glow>();
export const duskGlow = (
  mat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial,
  color: THREE.ColorRepresentation,
  strength = 1
) => {
  const g: Glow = {
    mat,
    color: new THREE.Color(color),
    strength,
    dayColor: mat.emissive.clone(),
    dayIntensity: mat.emissiveIntensity
  };
  glows.add(g);
  return () => {
    glows.delete(g);
  };
};
// A ref callback for a JSX material: <meshLambertMaterial ref={glowRef("#fff")} />. A material
// keeps the day emissive it had when first registered (a re-render at dusk must not take the
// dusk's values for the day's).
const byMat = new WeakMap<object, Glow>();
export const glowRef =
  (color: THREE.ColorRepresentation, strength = 1) =>
  (m: THREE.MeshLambertMaterial | null) => {
    if (!m) return;
    const had = byMat.get(m);
    if (had) {
      had.color.set(color);
      had.strength = strength;
      glows.add(had);
      return;
    }
    duskGlow(m, color, strength);
    glows.forEach(g => {
      if (g.mat === m) byMat.set(m, g);
    });
  };
const tmp = new THREE.Color();
let lastE = -1;
export const updateGlows = () => {
  const e = dusk.e;
  // by day the materials are left alone (their own code may animate them)
  if (e === 0 && lastE === 0) return;
  lastE = e;
  glows.forEach(g => {
    tmp.copy(g.dayColor).lerp(g.color, e);
    g.mat.emissive.copy(tmp);
    g.mat.emissiveIntensity =
      g.dayIntensity + (g.strength * duskLook.signGlow - g.dayIntensity) * e;
  });
};

/*
 * Windows of an instanced window mesh (the heroes'): at dusk the warm ones (lit, by the instance
 * color) glow a little. Patches a MeshLambertMaterial whose instances carry their colors.
 */
export const duskWindows = (mat: THREE.MeshLambertMaterial) => {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uDusk = duskUniforms.uDusk;
    shader.uniforms.uWinGlow = duskUniforms.uWinGlow;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uDusk;
uniform float uWinGlow;`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#ifdef USE_INSTANCING_COLOR
// warm (lit) windows glow a little at dusk; the cool glass ones don't
totalEmissiveRadiance += vColor.rgb * uDusk * uWinGlow * 0.7 * smoothstep(0.12, 0.3, vColor.r - vColor.b);
#endif`
      );
  };
  mat.needsUpdate = true;
  return mat;
};
