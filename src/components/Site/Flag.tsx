import React from "react";
import { cn } from "util/cn";

/*
 * A small flag after a place, so Sweden and the Philippines tell apart at a glance. Decorative:
 * the place's own words already name the country. Drawn in SVG (emoji flags don't show on
 * Windows), sized to the text.
 */
const SWEDEN = (
  <svg viewBox="0 0 16 10" width="16" height="10">
    <rect width="16" height="10" fill="#006AA7" />
    <rect x="5" width="2" height="10" fill="#FECC00" />
    <rect y="4" width="16" height="2" fill="#FECC00" />
  </svg>
);

const PHILIPPINES = (
  <svg viewBox="0 0 18 9" width="18" height="9">
    <rect width="18" height="4.5" fill="#0038A8" />
    <rect y="4.5" width="18" height="4.5" fill="#CE1126" />
    <path d="M0 0 L7.8 4.5 L0 9 Z" fill="#FFFFFF" />
    <circle cx="2.7" cy="4.5" r="1.1" fill="#FCD116" />
    <circle cx="0.9" cy="1.3" r="0.4" fill="#FCD116" />
    <circle cx="0.9" cy="7.7" r="0.4" fill="#FCD116" />
    <circle cx="6.2" cy="4.5" r="0.4" fill="#FCD116" />
  </svg>
);

const flagOf = (place: string): React.JSX.Element | null =>
  /Sweden\s*$/i.test(place)
    ? SWEDEN
    : /Philippines\s*$/i.test(place)
      ? PHILIPPINES
      : null;

export const Flag = ({
  place,
  className
}: {
  place: string;
  className?: string;
}): React.JSX.Element | null => {
  const flag = flagOf(place);
  if (!flag) return null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "ml-1.5 inline-flex overflow-hidden rounded-[2px] align-[-1px] shadow-[0_0_0_0.5px_rgb(0_0_0/0.25)]",
        className
      )}
    >
      {flag}
    </span>
  );
};
