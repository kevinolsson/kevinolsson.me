import type { Keyframe } from "./CameraRig";
import type { Nav } from "./nav";

/*
 * Workplace-to-workplace flights. A short hop (like Påmind to Ubiquiti) flies the way it always has:
 * runLegs eases nav.u with smoothstep. A long hop (at least `longFrom` m) cruises instead, like a
 * dolly: short ramps at either end and a steady speed between, so it doesn't crawl off the stop and
 * crawl into the next one. On a long hop the heroes keep time with the camera too: the one left
 * behind comes down while it's still big in the frame, and the one ahead rises on the approach and
 * is up as the camera settles. The settings are the Tweak panel's "Flight" folder
 * (flightControls.ts); the camera rig shares them, with the stops, in `flightCtx`.
 */
export interface FlightSettings {
  // the pull-back never rises above this many times the higher stop's zoom
  cap: number;
  // hops at least this long (m) cruise; shorter ones keep the smoothstep glide
  longFrom: number;
  // the share of a long hop's time spent speeding up, and again slowing down
  ramp: number;
  // long hops: the heroes keep time with the camera (else they follow the trip's timeline)
  timed: boolean;
  // long hops: the hero left behind is down once the camera is this far (m) from it
  goneBy: number;
  // long hops: the hero ahead starts rising once the camera is this close (m)
  riseWithin: number;
  // long hops: the sun and the traffic move smoothly (else in timelapse steps like short hops)
  smoothLong: boolean;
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

// The time share at which a long hop has covered `share` of the way.
const timeAt = (share: number, ramp: number) => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (cruise(mid, ramp) < share) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};

// What the heroes read about the trip: the stops and the Flight settings, set by the camera rig.
export const flightCtx: {
  keys: Keyframe[];
  settings: FlightSettings;
  // workplace to workplace (s), the Camera folder's
  flyTime: number;
  // a long hop is under way and the life clock should not step (set every frame)
  smoothNow: boolean;
} = {
  keys: [],
  settings: {
    cap: Infinity,
    longFrom: Infinity,
    ramp: 0,
    timed: false,
    goneBy: 150,
    riseWithin: 350,
    smoothLong: false
  },
  flyTime: 2.6,
  smoothNow: false
};

export interface Trip {
  // a long hop under way, with the heroes keeping time with the camera
  long: boolean;
  // the share of the trip's time gone
  k: number;
  // the trip's length (s)
  secs: number;
  // the time shares when the hero left behind should be down, and the one ahead start rising
  outK: number;
  inK: number;
}
const NO_TRIP: Trip = { long: false, k: 0, secs: 0, outK: 0, inK: 1 };

export const tripNow = (nav: Nav): Trip => {
  const { keys, settings: s, flyTime } = flightCtx;
  if (!s.timed || !nav.from || !nav.to || nav.from === nav.to) return NO_TRIP;
  const a = keys[nav.from];
  const b = keys[nav.to];
  if (!a || !b || !isLongHop(a, b, s)) return NO_TRIP;
  const d = hopLength(a, b);
  return {
    long: true,
    k: unsmooth(nav.u),
    secs: flyTime,
    outK: timeAt(Math.min(s.goneBy / d, 1), s.ramp),
    inK: timeAt(Math.max(1 - s.riseWithin / d, 0), s.ramp)
  };
};
