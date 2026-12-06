import React from "react";
import { motion } from "./lifeClock";
import * as THREE from "three";
import { Hero } from "./cityGeometry";
import { WindowLook } from "./buildingMaterial";
import { Look } from "./CameraRig";
import { Nav } from "./nav";
import { tripNow } from "./flight";

/*
 * What every workplace building shares: its build progress, the timeline target it chases,
 * the springs its pieces pop with, and the pin above it.
 */

export const windowLook = (look: Look): WindowLook => ({
  windows: look.windows,
  glass: look.glass,
  floorHeight: look.floorHeight,
  bayWidth: look.bayWidth,
  windowHeight: look.windowHeight,
  mullion: look.mullion,
  roofRed: look.roofRed,
  roofGreen: look.roofGreen,
  tagColors: look.tagColors
});

// Animation state per hero. The labels read top and pin.
export interface HeroAnim {
  p: number;
  // spring values and speeds
  x: Float32Array;
  v: Float32Array;
  // current roof height and pin size
  top: number;
  pin: number;
}
export const anims = new WeakMap<Hero, HeroAnim>();

export interface TimelineConfig {
  hold: number;
  leave: number;
  arrive: number;
}

/*
 * 1 when the camera is at this workplace. Arriving, it builds up over the last share of the trip
 * ("builds up over"); leaving, it comes down over the first share ("comes down over"). "built from
 * trip" is how far short of the end it already counts as built. Every other workplace is 0.
 */
const ramp = (x: number, w: number, hold: number) => {
  const a = (1 - hold - x) / w;
  return a <= 0 ? 1 : a >= 1 ? 0 : 1 - a;
};
export const targetAt = (nav: Nav, stop: number, c: TimelineConfig) => {
  // reduced motion: every hero shows finished
  if (motion.reduced) return 1;
  // a long hop: the hero left behind comes down at once, the one ahead rises on the approach
  const trip = tripNow(nav);
  if (trip.long) {
    if (nav.to === stop) return trip.k >= trip.inK ? 1 : 0;
    if (nav.from === stop) return trip.k > 0.01 ? 0 : 1;
    return 0;
  }
  let t = 0;
  if (nav.to === stop) t = ramp(nav.u, c.arrive, c.hold);
  if (nav.from === stop) t = Math.max(t, ramp(1 - nav.u, c.leave, c.hold));
  return t;
};

/*
 * One frame of a hero's build progress p toward its target: up over buildTime, down over downTime.
 * On a long hop it hurries when it must: the hero left behind is down before the camera has gone
 * `goneBy` from it, and the one ahead is up as the trip ends, so its last pieces pop in while the
 * camera settles.
 */
export const chase = (
  p: number,
  target: number,
  dt: number,
  buildTime: number,
  downTime: number,
  nav: Nav,
  stop: number
) => {
  if (motion.reduced) return target;
  let up = 1 / buildTime;
  let down = 1 / downTime;
  const trip = tripNow(nav);
  if (trip.long) {
    if (nav.to === stop)
      up = Math.max(up, (1 - p) / Math.max(trip.secs * (1 - trip.k), 0.1));
    if (nav.from === stop)
      down = Math.max(
        down,
        p / Math.max(trip.secs * (trip.outK - trip.k), 0.1)
      );
  }
  return p + THREE.MathUtils.clamp(target - p, -dt * down, dt * up);
};

// Damped spring toward target, in small steps so it stays stable on slow frames.
export const spring = (
  x: Float32Array,
  v: Float32Array,
  i: number,
  target: number,
  dt: number,
  w: number,
  zeta: number
) => {
  if (motion.reduced) {
    x[i] = target;
    v[i] = 0;
    return;
  }
  if (dt <= 0 || (x[i] === target && v[i] === 0)) return;
  const n = Math.ceil(dt * 240);
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    v[i] += (w * w * (target - x[i]) - 2 * zeta * w * v[i]) * h;
    x[i] += v[i] * h;
  }
  if (Math.abs(target - x[i]) < 1e-4 && Math.abs(v[i]) < 1e-3) {
    x[i] = target;
    v[i] = 0;
  }
};

// The map pin over a workplace: a thin pole with a diamond on top, in the brand color.
export const HeroPin = React.forwardRef<
  THREE.Group,
  { color: string; position: [number, number, number] }
>(function HeroPin({ color, position }, ref) {
  return (
    <group ref={ref} position={position}>
      <mesh position={[0, 30, 0]}>
        <cylinderGeometry args={[0.8, 0.8, 60, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 64, 0]}>
        <octahedronGeometry args={[7, 0]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
});
