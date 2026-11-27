import React from "react";

/**
 * True once the window is scrolled past `threshold`, and false again while scrolling up
 * (same behavior as MUI's useScrollTrigger with its default hysteresis).
 */
export const useScrollTrigger = ({ threshold = 100 } = {}): boolean => {
  const previous = React.useRef<number | undefined>(undefined);

  const evaluate = React.useCallback(() => {
    const last = previous.current;
    const current = window.pageYOffset;
    previous.current = current;
    if (last !== undefined && current < last) return false;
    return current > threshold;
  }, [threshold]);

  const [trigger, setTrigger] = React.useState(false);

  React.useEffect(() => {
    const handleScroll = () => setTrigger(evaluate());
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [evaluate]);

  return trigger;
};
