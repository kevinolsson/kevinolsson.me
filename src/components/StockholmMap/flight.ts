import type { Keyframe } from "./CameraRig";

/*
 * Workplace-to-workplace flights. A short hop (like Påmind to Ubiquiti) flies the way it always has:
 * runLegs eases nav.u with smoothstep. A long hop (at least `longFrom` m) cruises instead, like a
 * dolly: short ramps at either end and a steady speed between, so it doesn't crawl off the stop and
 * crawl into the next one. The settings are the Tweak panel's "Flight" folder (flightControls.ts).
 */
export interface FlightSettings {
  // the pull-back never rises above this many times the higher stop's zoom
  cap: number;
  // hops at least this long (m) cruise; shorter ones keep the smoothstep glide
  longFrom: number;
  // the share of a long hop's time spent speeding up, and again slowing down
  ramp: number;
}

export const hopLength = (a: Keyframe, b: Keyframe) =>
  Math.hypot(b.x - a.x, b.z - a.z);

export const isLongHop = (
  a: Keyframe,
  b: Keyframe,
  s: Partial<FlightSettings>
) => hopLength(a, b) >= (s.longFrom ?? Infinity);

// The share of a trip's time, back from runLegs' smoothstep progress u (smoothstep's inverse).
export const unsmooth = (u: number) =>
  0.5 - Math.sin(Math.asin(Math.min(Math.max(1 - 2 * u, -1), 1)) / 3);

// Steady speed with ramps taking `r` of the time at each end: the share of the way at time share k.
export const cruise = (k: number, r: number) => {
  if (r <= 0) return k;
  const v = 1 / (1 - r);
  if (k < r) return (v * k * k) / (2 * r);
  if (k > 1 - r) return 1 - (v * (1 - k) ** 2) / (2 * r);
  return v * (k - r / 2);
};
