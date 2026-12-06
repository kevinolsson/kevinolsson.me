import * as THREE from "three";
import type { CityLane } from "./cityGeometry";

/*
 * Road bridges over the railway are lifted in the vertex shader, so their height is one live
 * value. Every lifted vertex carries aLift (1 = the bridge height, layer 2+ bridges up to 1.4,
 * 0 = on the ground) and rises by aLift * uBridgeH. Cars and people read the same height.
 */

// The shared uniform: the bridge height in meters. The "Bridges" Tweak folder writes it.
export const bridgeHeight = { value: 8 };

// ramp from a bridge end to full height in add_rail.py, m
const RAMP = 45;
// up to this lift a point counts as on the ground, from this one as lifted
const GROUND = 0.05;
const HIGH = 0.3;
// a run of at most this many lifted points among ground points is a stray
const STRAY = 2;
// ground runs up to this long (m) between lifted points are filled in
const DIP = 30;
// a step this big between two neighbouring points (about 3 m apart) becomes a ramp
const CLIFF = 0.7;
// a lane end this close to a lifted lane meets it, m
const TOUCH = 1.5;

const smooth = (u: number) => {
  const v = Math.min(Math.max(u, 0), 1);
  return v * v * (3 - 2 * v);
};

const cleaned = new WeakMap<CityLane[], Map<CityLane, Float32Array>>();

/*
 * Lift per lane point (1 = the bridge height), for the lanes that run over a lifted bridge.
 * city.json stores it as e, percent of the bridge height. Matching lanes to bridges there
 * leaves a few artifacts, cleaned here so roads never jump: a stray lifted point or two among
 * ground points is dropped, a short drop to the ground between lifted points is filled in
 * (also where the lane ends in a junction up on a bridge), and a sudden step becomes a ramp
 * like the ones at bridge ends. Computed once per lane list; lanes on the ground are not in it.
 */
export const laneLifts = (lanes: CityLane[]) => {
  const hit = cleaned.get(lanes);
  if (hit) return hit;
  const out = new Map<CityLane, Float32Array>();
  const raised = lanes.filter(l => l.e && l.e.length * 2 === l.p.length);

  // highest raw lift of another lifted lane within TOUCH of (x, y); -1 when none is
  const meets = (self: CityLane, x: number, y: number) => {
    let best = -1;
    for (const l of raised) {
      if (l === self) continue;
      const p = l.p;
      const e = l.e!;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i] / 10;
        const ay = p[i + 1] / 10;
        if (Math.abs(ax - x) > 40 || Math.abs(ay - y) > 40) continue;
        const dx = p[i + 2] / 10 - ax;
        const dy = p[i + 3] / 10 - ay;
        const len2 = dx * dx + dy * dy || 1e-9;
        const t = Math.min(
          Math.max(((x - ax) * dx + (y - ay) * dy) / len2, 0),
          1
        );
        if (Math.hypot(ax + dx * t - x, ay + dy * t - y) > TOUCH) continue;
        const k = i / 2;
        best = Math.max(best, (e[k] + (e[k + 1] - e[k]) * t) / 100);
      }
    }
    return best;
  };

  for (const lane of raised) {
    const p = lane.p;
    const n = p.length / 2;
    const e = Float32Array.from(lane.e!, v => v / 100);
    const arc = new Float64Array(n);
    for (let i = 1; i < n; i++)
      arc[i] =
        arc[i - 1] +
        Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1]) / 10;
    const startMeets = meets(lane, p[0] / 10, p[1] / 10);
    const endMeets = meets(lane, p[2 * n - 2] / 10, p[2 * n - 1] / 10);

    // runs of lifted (up = true) or ground points: calls fn(from, to) for each
    const runs = (up: boolean, fn: (i: number, j: number) => void) => {
      for (let i = 0; i < n;) {
        if (e[i] > GROUND !== up) {
          i++;
          continue;
        }
        let j = i;
        while (j < n && e[j] > GROUND === up) j++;
        fn(i, j);
        i = j;
      }
    };

    // stray lifted points (at a lane end only when no lifted lane meets it there)
    runs(true, (i, j) => {
      if (j - i > STRAY) return;
      if (i === 0 && (j === n || startMeets >= HIGH)) return;
      if (j === n && endMeets >= HIGH) return;
      e.fill(0, i, j);
    });

    // short drops to the ground between lifted points, or a lifted junction at the lane end
    runs(false, (i, j) => {
      const left = i > 0 ? e[i - 1] : startMeets;
      const right = j < n ? e[j] : endMeets;
      const s0 = arc[Math.max(i - 1, 0)];
      const s1 = arc[Math.min(j, n - 1)];
      if (left < HIGH || right < HIGH || s1 - s0 > DIP) return;
      for (let k = i; k < j; k++)
        e[k] = left + ((right - left) * (arc[k] - s0)) / (s1 - s0 || 1);
    });

    // sudden steps: ramp down from the high side
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(e[i + 1] - e[i]) <= CLIFF) continue;
      const hi = e[i] > e[i + 1] ? i : i + 1;
      const dir = hi === i ? 1 : -1;
      const top = e[hi];
      for (let k = hi + dir; k >= 0 && k < n; k += dir) {
        const d = Math.abs(arc[k] - arc[hi]);
        if (d >= RAMP) break;
        e[k] = Math.max(e[k], top * smooth(1 - d / RAMP));
      }
    }

    if (e.some(v => v > 0)) out.set(lane, e);
  }
  cleaned.set(lanes, out);
  return out;
};

// onBeforeCompile for Lambert and depth materials: raises each vertex by its aLift.
export const liftShader = (
  shader: THREE.WebGLProgramParametersWithUniforms
) => {
  shader.uniforms.uBridgeH = bridgeHeight;
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
attribute float aLift;
uniform float uBridgeH;`
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
transformed.y += aLift * uBridgeH;`
    );
};

// Shadow caster for a lifted mesh (customDepthMaterial), so its shadow rises with it.
export const liftDepthMaterial = () => {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = liftShader;
  return m;
};

// Adds the aLift attribute (one value per vertex) to a geometry.
export const setLift = (g: THREE.BufferGeometry, lift: ArrayLike<number>) =>
  g.setAttribute(
    "aLift",
    new THREE.BufferAttribute(Float32Array.from(lift), 1)
  );
