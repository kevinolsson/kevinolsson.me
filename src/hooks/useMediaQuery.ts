import React from "react";

/** Whether a CSS media query matches now, kept up to date. */
export const useMediaQuery = (query: string): boolean => {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    [query]
  );
  return React.useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
};
