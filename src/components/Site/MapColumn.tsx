import React from "react";
import { Link } from "react-router";
import { avatar } from "data/site";
import { MapPoster } from "../StockholmMap/MapPoster";
import { useTheme } from "../ThemeProvider/ThemeProvider";
import { Avatar } from "../Avatar/Avatar";
import { SiteFooter } from "./SiteFooter";
import type { MapScene } from "./siteMap";
import { cn } from "util/cn";

// three.js and the map stay out of the main bundle; the blurred poster stands in meanwhile
const StockholmMap = React.lazy(
  () => import("components/StockholmMap/StockholmMap")
);

export const SLIDE_MS = 400;

/*
 * The map column: the live Stockholm map, with Kevin's name and photo at the top left, the
 * expand control at the top right, and the footer at the bottom.
 *
 * Its width is half the window on every page, and the whole window in full screen. The column's
 * box slides to the new width, but the map inside keeps its size and stays
 * centered in the box while it slides: it's resized once, when the slide starts (growing) or ends
 * (shrinking), never on every frame, which would reallocate the map's buffers each time.
 */
export const MapColumn = ({
  width,
  scene,
  full,
  onFull,
  slide
}: {
  // vw
  width: number;
  scene: MapScene;
  full: boolean;
  onFull: (full: boolean) => void;
  // animate width changes (only while sliding between pages, not on window resizes)
  slide: boolean;
}): React.JSX.Element => {
  // dark mode is night on the map
  const { theme } = useTheme();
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
        transition: slide
          ? `width ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
          : "none"
      }}
    >
      <div
        className="absolute top-0 left-1/2 h-full -translate-x-1/2"
        style={{ width: `${inner}vw` }}
      >
        <React.Suspense fallback={<MapPoster message="Loading the map…" />}>
          <StockholmMap
            embedded
            place={scene.place}
            tour={scene.tour}
            night={theme === "dark"}
          />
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

      {/* the footer, on a dark fade so it reads over any part of the map */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-[rgb(0_0_0/0.6)] to-transparent px-6 pt-20 pb-4">
        <div className="pointer-events-auto">
          <SiteFooter onMap />
        </div>
      </div>
    </aside>
  );
};
