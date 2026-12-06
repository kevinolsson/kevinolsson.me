import { useControls } from "leva";

/*
 * How the camera flies from workplace to workplace: the Tweak panel's "Flight" folder.
 * Read by the camera rig (see nav.ts cameraAt).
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
      }
    },
    { collapsed: true }
  );
