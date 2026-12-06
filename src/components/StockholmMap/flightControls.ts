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
      }
    },
    { collapsed: true }
  );
