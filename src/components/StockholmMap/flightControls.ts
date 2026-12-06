import { useControls } from "leva";

/*
 * How the camera flies from workplace to workplace: the Tweak panel's "Flight" folder.
 * Read by the camera rig (see nav.ts cameraAt and flight.ts).
 */
export const useFlightControls = () =>
  useControls(
    "Flight",
    {
      cap: {
        value: 1.5,
        min: 1,
        max: 8,
        step: 0.05,
        label: "pull back at most (x stop zoom)"
      },
      longFrom: {
        value: 600,
        min: 100,
        max: 5000,
        step: 50,
        label: "long hop from (m)"
      },
      ramp: {
        value: 0.2,
        min: 0,
        max: 0.5,
        step: 0.01,
        label: "long hop: speed up and slow down (share)"
      },
      timed: { value: true, label: "long hop: buildings keep time" },
      goneBy: {
        value: 150,
        min: 50,
        max: 1500,
        step: 10,
        label: "long hop: left behind is down by (m)"
      },
      riseWithin: {
        value: 350,
        min: 50,
        max: 1500,
        step: 10,
        label: "long hop: next one rises within (m)"
      },
      smoothLong: { value: true, label: "long hop: smooth sun and traffic" },
      whip: { value: true, label: "long hop: glide, whip, glide" },
      glideSpeed: {
        value: 90,
        min: 20,
        max: 600,
        step: 5,
        label: "glide speed (m/s)"
      },
      glideOut: {
        value: 0.9,
        min: 0.2,
        max: 3,
        step: 0.05,
        label: "glide out (s)"
      },
      whipTime: {
        value: 0.45,
        min: 0.1,
        max: 2,
        step: 0.05,
        label: "whip (s)"
      },
      glideIn: {
        value: 1.2,
        min: 0.2,
        max: 3,
        step: 0.05,
        label: "glide in (s)"
      },
      follow: {
        value: 30,
        min: 5,
        max: 80,
        step: 1,
        label: "follow on a whip hop (per s)"
      },
      blurMax: {
        value: 0.06,
        min: 0,
        max: 0.3,
        step: 0.005,
        label: "whip blur (screen)"
      },
      blurFrom: {
        value: 0.04,
        min: 0,
        max: 0.5,
        step: 0.005,
        label: "blur from (screens per frame)"
      },
      blurFull: {
        value: 0.15,
        min: 0.01,
        max: 1,
        step: 0.005,
        label: "full blur at (screens per frame)"
      },
      pops: { value: true, label: "long hop: buildings pop on the way" },
      popShare: {
        value: 0.35,
        min: 0,
        max: 1,
        step: 0.05,
        label: "pops: share of buildings"
      },
      popWidth: {
        value: 150,
        min: 20,
        max: 600,
        step: 10,
        label: "pops: within (m) of the route"
      },
      popLead: {
        value: 60,
        min: -200,
        max: 400,
        step: 10,
        label: "pops: ahead of the camera (m)"
      },
      popAmp: {
        value: 0.5,
        min: 0,
        max: 2,
        step: 0.05,
        label: "pops: stretch"
      }
    },
    { collapsed: true }
  );
