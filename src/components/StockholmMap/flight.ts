import type { Keyframe } from "./CameraRig";
import type { Nav } from "./nav";

/*
 * Workplace-to-workplace flights. A short hop (like Påmind to Ubiquiti) flies the way it always has:
 * runLegs eases nav.u with smoothstep. A long hop (at least `longFrom` m) cruises instead, like a
 * dolly: short ramps at either end and a steady speed between, so it doesn't crawl off the stop and
 * crawl into the next one. With "glide, whip, glide" on, a long hop flies like the short ones at
 * both ends instead: a low glide out of the stop at about Påmind to Ubiquiti's speed, a fast whip
 * across the middle (blurred by WhipBlur), and a low glide into the next stop.
 * On a long hop the heroes keep time with the camera too: the one left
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
  // long hops fly glide, whip, glide (else they cruise)
  whip: boolean;
  // the glides' speed (m/s), and how long the glide out, the whip and the glide in take (s)
  glideSpeed: number;
  glideOut: number;
  whipTime: number;
  glideIn: number;
  // how tightly the camera follows its path on such a hop (per second; 10 elsewhere)
  follow: number;
  // the whip's blur: none below `blurFrom` screen heights moved per frame, full from `blurFull`,
  // at most `blurMax` screen heights long
  blurFrom: number;
  blurFull: number;
  blurMax: number;
  // long hops: buildings near the route pop as the camera comes by (RoutePops)
  pops: boolean;
  // the share of them that pop, how far from the route (m), how far ahead of the camera (m),
  // and how much they stretch at most (share of their height, before the bounce damps it)
  popShare: number;
  popWidth: number;
  popLead: number;
  popAmp: number;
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

const smooth01 = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

/*
 * Glide, whip, glide: the share of the way at each of N + 1 even time steps. The speed eases up to
 * the glide speed, holds it through the glide out, rises to whatever covers the middle in the whip
 * time, drops back to the glide speed for the glide in, and eases to a stop. Cached per hop.
 */
const N = 512;
const profiles = new Map<string, Float32Array>();
const whipProfile = (d: number, s: FlightSettings) => {
  const key = [
    d.toFixed(1),
    s.glideSpeed,
    s.glideOut,
    s.whipTime,
    s.glideIn
  ].join();
  const hit = profiles.get(key);
  if (hit) return hit;
  const T = s.glideOut + s.whipTime + s.glideIn;
  const rIn = Math.min(0.3, s.glideOut * 0.6);
  const rOut = Math.min(0.45, s.glideIn * 0.6);
  const w0 = s.glideOut;
  const w1 = s.glideOut + s.whipTime;
  const edge = Math.max(s.whipTime * 0.3, 1e-3);
  const base = (t: number) =>
    s.glideSpeed * Math.min(smooth01(t / rIn), smooth01((T - t) / rOut));
  const win = (t: number) =>
    Math.min(smooth01((t - w0) / edge), smooth01((w1 - t) / edge));
  const bs = new Float64Array(N + 1);
  const ws = new Float64Array(N + 1);
  const dt = T / N;
  for (let i = 1; i <= N; i++) {
    const t = (i - 0.5) * dt;
    bs[i] = bs[i - 1] + base(t) * dt;
    ws[i] = ws[i - 1] + win(t) * dt;
  }
  // the whip's speed on top of the glide speed, so the whole hop covers d
  const extra = Math.max((d - bs[N]) / Math.max(ws[N], 1e-6), 0);
  const total = bs[N] + extra * ws[N];
  const tab = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) tab[i] = (bs[i] + extra * ws[i]) / total;
  if (profiles.size > 64) profiles.clear();
  profiles.set(key, tab);
  return tab;
};

// The share of the way a long hop has covered at time share k.
export const longProgress = (k: number, d: number, s: FlightSettings) => {
  if (!s.whip) return cruise(k, s.ramp);
  const tab = whipProfile(d, s);
  const x = Math.min(Math.max(k, 0), 1) * N;
  const i = Math.min(Math.floor(x), N - 1);
  return tab[i] + (tab[i + 1] - tab[i]) * (x - i);
};

// How long a trip between two workplaces takes (s): a glide, whip, glide hop takes its phases.
export const tripSeconds = (
  a: Keyframe | undefined,
  b: Keyframe | undefined,
  flyTime: number,
  s: FlightSettings
) =>
  a && b && s.whip && isLongHop(a, b, s)
    ? s.glideOut + s.whipTime + s.glideIn
    : flyTime;

// The time share at which a long hop has covered `share` of the way.
const timeAt = (share: number, d: number, s: FlightSettings) => {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (longProgress(mid, d, s) < share) lo = mid;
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
  // the whip's blur: its direction and length on screen (uv) and its strength (set every frame)
  blur: { x: number; y: number; strength: number };
  // where the camera looks on the ground (set every frame)
  cam: { x: number; z: number };
} = {
  keys: [],
  settings: {
    cap: Infinity,
    longFrom: Infinity,
    ramp: 0,
    timed: false,
    goneBy: 150,
    riseWithin: 350,
    smoothLong: false,
    whip: false,
    glideSpeed: 90,
    glideOut: 0.9,
    whipTime: 0.45,
    glideIn: 1.2,
    follow: 30,
    blurFrom: 0.04,
    blurFull: 0.15,
    blurMax: 0.06,
    pops: false,
    popShare: 0.35,
    popWidth: 150,
    popLead: 60,
    popAmp: 0.5
  },
  flyTime: 2.6,
  smoothNow: false,
  blur: { x: 0, y: 0, strength: 0 },
  cam: { x: 0, z: 0 }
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
  const secs = tripSeconds(a, b, flyTime, s);
  // glide, whip, glide: down by the end of the glide out, rising through the glide in
  if (s.whip)
    return {
      long: true,
      k: unsmooth(nav.u),
      secs,
      outK: s.glideOut / secs,
      inK: (s.glideOut + s.whipTime) / secs
    };
  return {
    long: true,
    k: unsmooth(nav.u),
    secs,
    outK: timeAt(Math.min(s.goneBy / d, 1), d, s),
    inK: timeAt(Math.max(1 - s.riseWithin / d, 0), d, s)
  };
};
