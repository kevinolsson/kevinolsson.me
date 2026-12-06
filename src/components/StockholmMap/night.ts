import * as THREE from "three";

/*
 * Night: the map's dark-mode look. One shared state, eased toward its target by NightDriver
 * (Night.tsx) and read every frame by whatever changes at night: the lights and the sky
 * (CameraRig, NightSky), the building shader's lit windows (buildingMaterial, through the shared
 * uniforms below), the street lamps, the cars' lights and the heroes' signs (nightGlow).
 *
 * The night mostly comes from the light, not from new colors: the sun gives way to a dim, cool
 * moon and the sky light turns navy, so every lit surface darkens and cools by itself. What glows
 * (lit windows, lamps, headlights, signs) is emissive, so it stays bright.
 */
export const night = {
  // where it's heading (0 day, 1 night)
  target: 0,
  // where it is, linear; e is the eased value everything reads
  k: 0,
  e: 0
};

// The night's settings (the Night folder in Tweak), filled in by StockholmMap.
export const nightLook = {
  fade: 1,
  background: new THREE.Color("#0E1630"),
  moonColor: new THREE.Color("#7F98E0"),
  moon: 0.32,
  sky: new THREE.Color("#2A3A6E"),
  ground: new THREE.Color("#0C0F1A"),
  ambient: 0.55,
  signGlow: 0.9
};

// Uniforms shared by every building material (the same objects, so one write updates them all).
export const nightUniforms = {
  uNight: { value: 0 },
  // share of windows lit at night
  uLitShare: { value: 0.42 },
  uLitColor: { value: new THREE.Color("#FFC56E") },
  // how strongly a lit window glows
  uWinGlow: { value: 1.1 }
};

const smooth = (x: number) => x * x * (3 - 2 * x);

// One step toward the target: `fade` seconds from day to night; instant with reduced motion.
export const stepNight = (dt: number, reduced: boolean) => {
  if (reduced || nightLook.fade <= 0) night.k = night.target;
  else {
    const d = night.target - night.k;
    const step = Math.min(dt, 0.1) / nightLook.fade;
    night.k += Math.max(-step, Math.min(step, d));
  }
  night.e = smooth(night.k);
  nightUniforms.uNight.value = night.e;
};

/*
 * Signs and logos that glow at night: register a material and its glow color; at night its
 * emissive eases from what it had by day to that color at `strength` (times the Night folder's
 * sign glow). NightDriver updates them every frame.
 */
interface Glow {
  mat: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial;
  color: THREE.Color;
  strength: number;
  dayColor: THREE.Color;
  dayIntensity: number;
}
const glows = new Set<Glow>();
export const nightGlow = (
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
// keeps the day emissive it had when first registered (a re-render at night must not take the
// night's values for the day's).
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
    nightGlow(m, color, strength);
    glows.forEach(g => {
      if (g.mat === m) byMat.set(m, g);
    });
  };
// the materials' day emissive, kept up to date when a component changes it by day
export const setGlowDay = (
  mat: THREE.Material,
  color: THREE.ColorRepresentation,
  intensity: number
) => {
  glows.forEach(g => {
    if (g.mat !== mat) return;
    g.dayColor.set(color);
    g.dayIntensity = intensity;
  });
};
const tmp = new THREE.Color();
let lastE = -1;
export const updateGlows = () => {
  const e = night.e;
  // by day the materials are left alone (their own code may animate them)
  if (e === 0 && lastE === 0) return;
  lastE = e;
  glows.forEach(g => {
    tmp.copy(g.dayColor).lerp(g.color, e);
    g.mat.emissive.copy(tmp);
    g.mat.emissiveIntensity =
      g.dayIntensity + (g.strength * nightLook.signGlow - g.dayIntensity) * e;
  });
};

/*
 * Windows of an instanced window mesh (the heroes'): at night the warm ones (lit, by the
 * instance color) glow. Patches a MeshLambertMaterial whose instances carry their colors.
 */
export const nightWindows = (mat: THREE.MeshLambertMaterial) => {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uNight = nightUniforms.uNight;
    shader.uniforms.uWinGlow = nightUniforms.uWinGlow;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uNight;
uniform float uWinGlow;`
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
#ifdef USE_INSTANCING_COLOR
// warm (lit) windows glow at night; the cool glass ones stay dark
totalEmissiveRadiance += vColor.rgb * uNight * uWinGlow * 0.9 * smoothstep(0.12, 0.3, vColor.r - vColor.b);
#endif`
      );
  };
  mat.needsUpdate = true;
  return mat;
};
