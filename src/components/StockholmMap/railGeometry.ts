import * as THREE from "three";
import {
  addFlat,
  addFlatShape,
  addWalls,
  Builder,
  CityData,
  normalizePolygon,
  ringToVec2
} from "./cityGeometry";

/*
 * Railway geometry: the gravel bed, the tracks (one ribbon per track, the rails and sleepers
 * are drawn in the shader) and the platforms. Data from scripts/stockholm/add_rail.py.
 */

export const BED_Y = 0.86;
export const TRACK_Y = 0.88;
// half the ribbon width (sleepers are 2.6 m long), m
export const TRACK_HALF = 1.45;
// half the gauge, as a share of the half width (1.435 m between the rails)
export const GAUGE = 0.7175 / TRACK_HALF;

// Gravel ground under the tracks.
export const railbedGeometry = (data: CityData) => {
  const b = new Builder();
  (data.railbed ?? []).forEach(rings => addFlat(b, rings, BED_Y));
  return b.geometry();
};

/*
 * One ribbon per track with mitered corners. Attribute aTrack = (meters along, -1..1 across),
 * which the track material turns into sleepers and two rails.
 */
export const trackGeometry = (data: CityData) => {
  const pos: number[] = [];
  const track: number[] = [];
  const y = TRACK_Y;
  (data.rails ?? []).forEach(r => {
    const pts = ringToVec2(r.p);
    const n = pts.length;
    if (n < 2) return;
    const left: THREE.Vector2[] = [];
    const right: THREE.Vector2[] = [];
    const along: number[] = [0];
    for (let i = 1; i < n; i++)
      along.push(along[i - 1] + pts[i].distanceTo(pts[i - 1]));
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const d0 = new THREE.Vector2().subVectors(p, pts[Math.max(i - 1, 0)]);
      const d1 = new THREE.Vector2().subVectors(pts[Math.min(i + 1, n - 1)], p);
      if (d0.lengthSq() < 1e-6) d0.copy(d1);
      if (d1.lengthSq() < 1e-6) d1.copy(d0);
      d0.normalize();
      d1.normalize();
      const t = d0.clone().add(d1);
      if (t.lengthSq() < 1e-6) t.copy(d1);
      t.normalize();
      const nx = -t.y;
      const ny = t.x;
      const cos = Math.max(nx * -d1.y + ny * d1.x, 0.4);
      const m = TRACK_HALF / cos;
      left.push(new THREE.Vector2(p.x + nx * m, p.y + ny * m));
      right.push(new THREE.Vector2(p.x - nx * m, p.y - ny * m));
    }
    for (let i = 0; i < n - 1; i++) {
      const l0 = left[i];
      const l1 = left[i + 1];
      const r0 = right[i];
      const r1 = right[i + 1];
      const a0 = along[i];
      const a1 = along[i + 1];
      // counter-clockwise from above (scene z = -map y)
      pos.push(r0.x, y, -r0.y, r1.x, y, -r1.y, l1.x, y, -l1.y);
      track.push(a0, -1, a1, -1, a1, 1);
      pos.push(r0.x, y, -r0.y, l1.x, y, -l1.y, l0.x, y, -l0.y);
      track.push(a0, -1, a1, 1, a0, 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("aTrack", new THREE.Float32BufferAttribute(track, 2));
  g.computeBoundingSphere();
  return g;
};

// Platforms as low slabs: a top and side walls, from the bed up to the given height.
export const platformGeometry = (data: CityData, top: number) => {
  const b = new Builder();
  (data.platforms ?? []).forEach(rings => {
    const { outer, holes } = normalizePolygon(rings);
    if (outer.length < 3) return;
    addFlatShape(b, outer, holes, top);
    addWalls(b, outer, BED_Y, top);
    holes.forEach(h => addWalls(b, h, BED_Y, top));
  });
  return b.geometry();
};

export interface TrackLook {
  bed: string;
  sleeper: string;
  rail: string;
  sleeperGap: number;
}

/*
 * Lambert material for the track ribbons: gravel, sleepers across, two rails along.
 * Far away, where sleepers would shimmer, they blend into an even tone.
 */
export const trackMaterial = () => {
  const uniforms = {
    uBed: { value: new THREE.Color() },
    uSleeper: { value: new THREE.Color() },
    uRail: { value: new THREE.Color() },
    uGap: { value: 0.65 }
  };
  const m = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec2 aTrack;
varying vec2 vTrack;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vTrack = aTrack;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uBed;
uniform vec3 uSleeper;
uniform vec3 uRail;
uniform float uGap;
varying vec2 vTrack;`
      )
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        `float across = abs(vTrack.y);
float s = vTrack.x / uGap;
float fs = fwidth(s);
float inside = step(across, 0.9);
float sleeper = mix(step(fract(s), 0.4), 0.4, smoothstep(0.2, 0.6, fs)) * inside;
vec3 col = mix(uBed, uSleeper, sleeper);
float fa = max(fwidth(across), 1e-4);
float railW = 0.045;
float rail = 1.0 - smoothstep(railW, railW + fa * 1.5, abs(across - ${GAUGE.toFixed(4)}));
// thinner than a pixel: keep a faint line instead of a flicker
rail *= clamp(railW / fa, 0.4, 1.0);
col = mix(col, uRail, rail);
vec4 diffuseColor = vec4( diffuse * col, opacity );`
      );
  };
  m.userData.uniforms = uniforms;
  return m;
};

export const setTrackLook = (m: THREE.Material, look: TrackLook) => {
  const u = m.userData.uniforms;
  u.uBed.value.set(look.bed);
  u.uSleeper.value.set(look.sleeper);
  u.uRail.value.set(look.rail);
  u.uGap.value = look.sleeperGap;
};
