import type { Keyframe } from "./CameraRig";

/*
 * Where the camera is: the overview is the hub, each workplace a zoom from it.
 * stop = the workplace zoomed into (1..n, 0 = none yet), z = 0 at the overview, 1 at the stop.
 * Going from one workplace to another always zooms out to the overview and back in.
 */
export interface Nav {
  stop: number;
  z: number;
  // -1 zooming out, 1 zooming in, 0 still
  dir: number;
  // total zoom travelled; how fast it grows drives the timelapse
  odo: number;
}

export const createNav = (): Nav => ({ stop: 0, z: 0, dir: 0, odo: 0 });

/*
 * Camera target and view height for a zoom between the overview (o) and a stop (s).
 * The height changes by the same factor per step, so it feels like a steady zoom, and the stop
 * keeps its place on screen while the camera closes in on it.
 */
export const zoomPath = (o: Keyframe, s: Keyframe, z: number): Keyframe => {
  const h = o.h * Math.pow(s.h / o.h, z);
  const f = (h / o.h) * (1 - z);
  return { x: s.x + (o.x - s.x) * f, z: s.z + (o.z - s.z) * f, h };
};

// One step of a trip: zoom to `to` on `stop`, or wait.
export type Leg = { stop: number; to: number } | { wait: number };

// The legs from where the camera is to a stop (0 = the overview).
export const legsTo = (nav: Nav, stop: number): Leg[] => {
  if (stop === 0) return [{ stop: nav.stop, to: 0 }];
  if (stop === nav.stop) return [{ stop, to: 1 }];
  const legs: Leg[] = [];
  if (nav.z > 0.001) legs.push({ stop: nav.stop, to: 0 });
  legs.push({ stop, to: 1 });
  return legs;
};

// The tour: into each workplace in career order, a pause, back out, and so on.
export const tourLegs = (nav: Nav, stops: number, pause: number): Leg[] => {
  const legs: Leg[] = [];
  if (nav.z > 0.001) legs.push({ stop: nav.stop, to: 0 });
  for (let s = 1; s <= stops; s++) {
    legs.push({ stop: s, to: 1 }, { wait: pause }, { stop: s, to: 0 });
  }
  return legs;
};
