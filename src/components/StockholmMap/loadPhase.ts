import React from "react";

/*
 * Where the Stockholm map's loading has got to, for the loader on the poster (MapPoster.tsx). Each
 * phase is a real step:
 *   fetch:     the city data downloading (and the map's code, alongside)
 *   streets:   the build workers laying the streets, the paths and the bridges (cityLoader.ts)
 *   buildings: the streets are in; the other worker still raising the buildings
 *   wake:      the city is built; the map mounts and draws its first frames
 * It lives outside the map's lazy chunk, like the poster, and is set once per page load.
 */
export type LoadPhase = "fetch" | "streets" | "buildings" | "wake";

let phase: LoadPhase = "fetch";
const listeners = new Set<() => void>();

export const setLoadPhase = (p: LoadPhase): void => {
  if (p === phase) return;
  phase = p;
  listeners.forEach(l => l());
};

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
const read = () => phase;

export const useLoadPhase = (): LoadPhase =>
  React.useSyncExternalStore(subscribe, read, read);
