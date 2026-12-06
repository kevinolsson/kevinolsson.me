import type { Keyframe } from "./CameraRig";
import {
  FlightSettings,
  hopLength,
  isLongHop,
  longProgress,
  unsmooth
} from "./flight";

/*
 * Where the camera is. Places: 0 = the overview (the resting place), 1..n = the workplaces.
 * A trip goes from one place straight to another: workplace to workplace flies directly, the
 * overview zooms in or out. At rest, from = to and u = 0.
 */
export interface Nav {
  from: number;
  to: number;
  // 0 at `from`, 1 at `to`
  u: number;
  // 1 heading for `to`, -1 heading back to `from`, 0 still
  dir: number;
  // total trip travelled; how fast it grows drives the timelapse
  odo: number;
  // a trip is playing on its own (a chip, a key, Play), not driven by scrolling
  auto: boolean;
}

export const createNav = (): Nav => ({
  from: 0,
  to: 0,
  u: 0,
  dir: 0,
  odo: 0,
  auto: false
});

// The place the camera is nearest.
export const placeOf = (nav: Nav) => (nav.u >= 0.5 ? nav.to : nav.from);

/*
 * A zoom between the overview (o) and a stop (s), z = 0 at the overview. The height changes by the
 * same factor per step, so it feels like a steady zoom, and the stop keeps its place on screen.
 */
export const zoomPath = (o: Keyframe, s: Keyframe, z: number): Keyframe => {
  const h = o.h * Math.pow(s.h / o.h, z);
  const f = (h / o.h) * (1 - z);
  return {
    x: s.x + (o.x - s.x) * f,
    z: s.z + (o.z - s.z) * f,
    h,
    az: o.az + (s.az - o.az) * z,
    el: o.el + (s.el - o.el) * z
  };
};

/*
 * Camera target for the trip. keys[0] is the overview, keys[i] workplace i. Between two
 * workplaces it flies straight over, pulling back by `arc` times the distance half way, but never
 * higher than `fl.cap` times the higher stop's zoom: low enough that the buildings stay big. A long
 * hop cruises at a steady speed, or flies glide, whip, glide, instead of the smoothstep (flight.ts).
 */
export const cameraAt = (
  nav: Nav,
  keys: Keyframe[],
  arc: number,
  fl: Partial<FlightSettings> = {}
) => {
  const o = keys[0] ?? { x: 0, z: 0, h: 1000, az: 0, el: 35 };
  const a = keys[nav.from] ?? o;
  const b = keys[nav.to] ?? o;
  if (nav.from === nav.to) return a;
  if (nav.from === 0) return zoomPath(o, b, nav.u);
  if (nav.to === 0) return zoomPath(o, a, 1 - nav.u);
  const d = hopLength(a, b);
  const long = isLongHop(a, b, fl);
  const k = long ? unsmooth(nav.u) : 0;
  const u = long ? longProgress(k, d, fl as FlightSettings) : nav.u;
  // glide, whip, glide turns and tilts with time, so the swing carries through the glides
  const turn = long && fl.whip ? k * k * (3 - 2 * k) : u;
  const pull = Math.min(
    d * arc,
    ((fl.cap ?? Infinity) - 1) * Math.max(a.h, b.h)
  );
  return {
    x: a.x + (b.x - a.x) * u,
    z: a.z + (b.z - a.z) * u,
    h: a.h + (b.h - a.h) * u + Math.sin(Math.PI * u) ** 2 * Math.max(pull, 0),
    az: a.az + (b.az - a.az) * turn,
    el: a.el + (b.el - a.el) * turn
  };
};

// One step of a tour: go to a place, or wait there.
export type Leg = { to: number } | { wait: number };

// The tour: into the first workplace, then on to each next one, then back to the overview.
export const tourLegs = (stops: number, pause: number): Leg[] => {
  const legs: Leg[] = [];
  for (let s = 1; s <= stops; s++) legs.push({ to: s }, { wait: pause });
  legs.push({ to: 0 });
  return legs;
};
