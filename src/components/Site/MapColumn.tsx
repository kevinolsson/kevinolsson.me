import React from "react";
import { Link } from "react-router";
import settings from "data/settings.json";
import { MapPoster } from "../StockholmMap/MapPoster";
import { Avatar } from "../Avatar/Avatar";
import type { Role } from "data/site";
import type { MapScene } from "./siteMap";
import { cn } from "util/cn";

// three.js and the map stay out of the main bundle; the blurred poster stands in meanwhile
const StockholmMap = React.lazy(
  () => import("components/StockholmMap/StockholmMap")
);

export const SLIDE_MS = 400;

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

      <Link
        to="/"
        className={cn(
          "absolute top-6 left-6 flex h-14 items-center gap-3 rounded-full py-0 pr-5 pl-2 no-underline",
          chip
        )}
      >
        <Avatar
          src={settings.displayPhoto}
          alt="Kevin Olsson"
          className="size-10"
        />
        <span className="font-sans text-md font-bold tracking-[-0.5px]">
          Kevin Olsson
        </span>
      </Link>

      <button
        type="button"
        onClick={() => onFull(!full)}
        aria-label={full ? "Back to the page" : "Expand the map to full screen"}
        className={cn(
          "absolute top-7 right-6 flex size-11 cursor-pointer items-center justify-center rounded-lg p-0",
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
          className="absolute right-6 bottom-6 flex w-60 flex-col gap-2.5"
        >
          {pills.map(r => {
            const on = active === r.place;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onPill(r)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "flex h-12 cursor-pointer items-center gap-2.5 rounded-full py-0 pr-4 pl-2 text-left transition-colors",
                  chip,
                  on && "border-foreground bg-foreground text-background"
                )}
              >
                <Avatar src={r.logo} alt={r.company} className="size-8" />
                <span className="grow font-sans text-sm font-bold">
                  {r.short ?? r.company}
                </span>
                <span
                  className={cn(
                    "font-sans text-[12px] whitespace-nowrap",
                    on ? "text-background/80" : "text-foreground/70"
                  )}
                >
                  {r.span}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </aside>
  );
};
