import React from "react";
import { Link } from "react-router";
import { avatar } from "data/site";
import { MapPoster } from "../StockholmMap/MapPoster";
import { Avatar } from "../Avatar/Avatar";
import { SiteFooter } from "./SiteFooter";
import type { Role } from "data/site";
import type { MapScene } from "./siteMap";
import { cn } from "util/cn";

// three.js and the map stay out of the main bundle; the blurred poster stands in meanwhile
const StockholmMap = React.lazy(
  () => import("components/StockholmMap/StockholmMap")
);

export const SLIDE_MS = 400;

// The text color for an active pill on a brand color: white where it passes 4.5:1, else black.
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const inkOn = (bg: string): string =>
  1.05 / (luminance(bg) + 0.05) >= 4.5 ? "#FFFFFF" : "#000000";

/*
 * The map column: the live Stockholm map, with Kevin's name and photo at the top left, the
 * expand control at the top right and, on the resume, a pill per workplace at the bottom right.
 *
 * Its width changes between pages (50% on the resume, 30% elsewhere, the whole window in full
 * screen). The column's box slides to the new width, but the map inside keeps its size and stays
 * centered in the box while it slides: it's resized once, when the slide starts (growing) or ends
 * (shrinking), never on every frame, which would reallocate the map's buffers each time.
 */
export const MapColumn = ({
  width,
  scene,
  pills,
  active,
  onPill,
  full,
  onFull
}: {
  // vw
  width: number;
  scene: MapScene;
  // the workplace pills, or none
  pills: Role[];
  active?: string;
  onPill: (role: Role) => void;
  full: boolean;
  onFull: (full: boolean) => void;
}): React.JSX.Element => {
  const [inner, setInner] = React.useState(width);
  React.useEffect(() => {
    if (width >= inner) {
      setInner(width);
      return;
    }
    const t = window.setTimeout(() => setInner(width), SLIDE_MS + 20);
    return () => window.clearTimeout(t);
    // only the target width starts a slide
  }, [width]);

  const chip =
    "border border-border bg-background/95 text-foreground shadow-[0_1px_6px_rgb(0_0_0/0.08)] backdrop-blur-sm";

  return (
    <aside
      aria-label="Map of Stockholm"
      data-place={scene.tour ? "tour" : scene.place}
      className={cn(
        "fixed top-0 left-0 z-20 h-screen overflow-hidden bg-[#e9e7e2] motion-reduce:transition-none",
        !full && "border-r border-border"
      )}
      style={{
        width: `${width}vw`,
        transition: `width ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
      }}
    >
      <div
        className="absolute top-0 left-1/2 h-full -translate-x-1/2"
        style={{ width: `${inner}vw` }}
      >
        <React.Suspense fallback={<MapPoster message="Loading the map…" />}>
          <StockholmMap embedded place={scene.place} tour={scene.tour} />
        </React.Suspense>
      </div>

      {/* a soft dark fade along the top, like the footer's at the bottom, so the name reads */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-linear-to-b from-[rgb(0_0_0/0.55)] to-transparent" />

      {/* his face and name, straight on the map: white text with a soft shadow, no background */}
      <Link
        to="/"
        aria-label="Kevin Olsson, home"
        className="absolute top-6 left-6 flex items-center gap-3 text-white no-underline"
      >
        <span className="block rounded-full border-[3px] border-white shadow-[0_2px_12px_rgb(0_0_0/0.18)]">
          <Avatar src={avatar} alt="" className="size-[60px]" />
        </span>
        <span className="font-sans text-xl font-bold tracking-[-0.5px] [text-shadow:0_1px_2px_rgb(0_0_0/0.55),0_2px_12px_rgb(0_0_0/0.45)]">
          Kevin Olsson
        </span>
      </Link>

      <button
        type="button"
        onClick={() => onFull(!full)}
        aria-label={full ? "Back to the page" : "Expand the map to full screen"}
        className={cn(
          "absolute top-6 right-6 flex size-11 cursor-pointer items-center justify-center rounded-full p-0",
          chip
        )}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          {full ? (
            <path d="M7 3v4H3M11 3v4h4M7 15v-4H3M11 15v-4h4" />
          ) : (
            <path d="M3 7V3h4M15 7V3h-4M3 11v4h4M15 11v4h-4" />
          )}
        </svg>
      </button>

      {!!pills.length && (
        <nav
          aria-label="Workplaces on the map"
          className="absolute right-6 bottom-[76px] flex w-56 flex-col gap-2.5"
        >
          {pills.map(r => {
            const on = active === r.place;
            const ink = on && r.color ? inkOn(r.color) : undefined;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onPill(r)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "grid h-14 cursor-pointer grid-cols-[auto_1fr] items-center gap-x-3 rounded-full py-0 pr-5 pl-2 text-left transition-colors",
                  chip
                )}
                style={
                  on && r.color
                    ? { background: r.color, borderColor: r.color, color: ink }
                    : undefined
                }
              >
                <Avatar src={r.logo} alt="" className="size-10" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-sans text-sm leading-5 font-bold">
                    {r.short ?? r.company}
                  </span>
                  <span
                    className={cn(
                      "font-sans text-[12px] leading-4",
                      !on && "text-foreground/70"
                    )}
                  >
                    {r.span}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* the footer, on a dark fade so it reads over any part of the map */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[rgb(0_0_0/0.6)] to-transparent px-6 pt-20 pb-4">
        <div className="pointer-events-auto">
          <SiteFooter onMap />
        </div>
      </div>
    </aside>
  );
};
