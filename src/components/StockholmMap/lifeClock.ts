import React from "react";
import { useFrame } from "@react-three/fiber";
import { useControls } from "leva";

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
  // the timeline value: 0 = overview, 1..n = stops
  t: number;
}

export const createLifeClock = (): LifeClock => ({
  dt: 0,
  time: 0,
  boost: 1,
  travel: 0,
  t: 0
});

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
  tRef
}: {
  clock: LifeClock;
  tRef: React.RefObject<number>;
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
    clock.dt = dt * c.baseSpeed * clock.boost;
    clock.time += clock.dt;
    clock.t = t;
  }, -1);
  return null;
};
