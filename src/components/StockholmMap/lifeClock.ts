import React from "react";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";
import { flightCtx } from "./flight";

/*
 * One clock for everything that lives in the city (cars, people, boats).
 * It runs at normal speed while the camera is parked and speeds up a lot while the
 * timeline value is changing (the camera is traveling), so traffic streaks: the timelapse.
 * Read it in useFrame: move things by clock.dt (simulated seconds this frame), never by the
 * frame's own delta.
 */
export interface LifeClock {
  // simulated seconds this frame, already sped up
  dt: number;
  // simulated seconds since the page opened
  time: number;
  // the current speed multiplier: 1 while parked, up to the travel speed-up while traveling
  boost: number;
  // 0 parked, 1 traveling at full speed (eased, never jumps)
  travel: number;
  // the trip travelled so far
  t: number;
  // false on frames where life holds still: on a trip, life and the sun move in steps
  tick: boolean;
  // simulated seconds per real second right now (steady even when life moves in steps)
  rate: number;
}

export const createLifeClock = (): LifeClock => ({
  dt: 0,
  time: 0,
  boost: 1,
  travel: 0,
  t: 0,
  tick: true,
  rate: 1
});

/*
 * Reduced motion (prefers-reduced-motion: reduce): the map stops moving on its own. Camera trips
 * cut instead of flying, the overview doesn't drift, the Projects tour rests on the overview, life
 * holds still (this clock stops), and the heroes show finished, with no construction, route pops or
 * flying saucer. Read motion.reduced in useFrame; useReducedMotion (in StockholmMap) keeps it in
 * step with the media query, live.
 */
const reducedQuery = () =>
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
export const motion = { reduced: !!reducedQuery()?.matches };
export const useReducedMotion = () => {
  const [reduced, setReduced] = React.useState(motion.reduced);
  React.useEffect(() => {
    const q = reducedQuery();
    if (!q) return;
    const on = () => {
      motion.reduced = q.matches;
      setReduced(q.matches);
    };
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return reduced;
};

export const LifeClockContext =
  React.createContext<LifeClock>(createLifeClock());

export const useLifeClock = () => React.useContext(LifeClockContext);

// Timeline units per second that count as full travel. Play runs at 0.25 per second.
const FULL_TRAVEL_RATE = 0.12;

/*
 * Updates the clock once per frame, before anything else reads it (priority -1).
 * Owns the "Time" folder in the Tweak panel.
 */
export const LifeClockDriver = ({
  clock,
  tRef,
  stepping,
  fps
}: {
  clock: LifeClock;
  tRef: React.RefObject<number>;
  // true while a trip plays: life then moves in steps of 1 / fps seconds (the camera stays smooth),
  // except on a long hop with smooth sun and traffic on
  stepping: () => boolean;
  fps: number;
}) => {
  const c = useControls("Time", {
    baseSpeed: {
      value: 1,
      min: 0,
      max: 5,
      step: 0.05,
      label: "base speed"
    },
    travelBoost: {
      value: 150,
      min: 1,
      max: 400,
      step: 1,
      label: "travel speed-up"
    },
    rampUp: { value: 5, min: 0.5, max: 20, step: 0.5, label: "ramp up" },
    rampDown: { value: 2, min: 0.2, max: 20, step: 0.1, label: "ramp down" }
  });
  const prevT = React.useRef<number | null>(null);
  // real seconds waiting to be played out at the next step
  const held = React.useRef(0);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = tRef.current ?? 0;
    const prev = prevT.current ?? t;
    prevT.current = t;
    const rate = dt > 0 ? Math.abs(t - prev) / dt : 0;
    const target = Math.min(rate / FULL_TRAVEL_RATE, 1);
    const k = target > clock.travel ? c.rampUp : c.rampDown;
    clock.travel += (target - clock.travel) * (1 - Math.exp(-dt * k));
    clock.boost = 1 + (c.travelBoost - 1) * clock.travel;
    let step = dt;
    clock.tick = true;
    // on a long hop the sun and the traffic stay smooth (Flight settings); the heroes still step
    if (stepping() && !flightCtx.smoothNow) {
      held.current += dt;
      if (held.current < 1 / fps - 0.002) {
        step = 0;
        clock.tick = false;
      } else {
        step = held.current;
        held.current = 0;
      }
    } else held.current = 0;
    clock.rate = motion.reduced ? 0 : c.baseSpeed * clock.boost;
    // reduced motion: life holds still (every frame a tick, so things settle where they are)
    if (motion.reduced) clock.tick = true;
    clock.dt = step * clock.rate;
    clock.time += clock.dt;
    clock.t = t;
  }, -1);
  return null;
};
