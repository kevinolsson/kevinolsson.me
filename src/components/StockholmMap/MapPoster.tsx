import React from "react";
import "./MapPoster.css";
import { LoadPhase, useLoadPhase } from "./loadPhase";

/*
 * The loading poster: a blurred picture of the overview (public/stockholm/overview-preview.webp,
 * made by scripts/stockholm/make_preview.mjs) that shows at once and fades out when the live map
 * has drawn its first frame. It lives outside the map's lazy chunk, so it also stands in while
 * three.js and the map's code download, and it starts the city data download right away.
 *
 * The camera is orthographic with a fixed height, so every screen sees the same strip top to
 * bottom and more or less of it sideways: the picture is taken wide and shown full height,
 * centered, so it lines up with the map at any width.
 */

const BASE = import.meta.env.BASE_URL;
export const POSTER_URL = BASE + "stockholm/overview-preview.webp";
// the same overview at night, for dark mode (the map turns to night with the site's theme)
export const POSTER_NIGHT_URL = BASE + "stockholm/overview-preview-night.webp";

// Dark mode, as ThemeProvider decides it (its .dark class, or before that's set, the saved
// choice or the OS setting), so the poster matches the map that's coming.
const darkPage = () => {
  if (typeof document === "undefined") return false;
  if (document.documentElement.classList.contains("dark")) return true;
  try {
    const saved = window.localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved === "dark";
  } catch {
    // storage blocked: the OS setting
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
};
export const posterUrl = () => (darkPage() ? POSTER_NIGHT_URL : POSTER_URL);
const CITY_URL = BASE + "stockholm/city.json";

// The city data's text, fetched once and shared (a remount or React's double effects reuse it);
// cityLoader.ts parses and builds it.
let city: Promise<string> | null = null;
export const loadCityText = (): Promise<string> => {
  city ??= fetch(CITY_URL)
    .then(r => {
      if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      return r.text();
    })
    .catch(e => {
      city = null;
      throw e;
    });
  return city;
};

// Resolves once the poster is decoded (or after `wait` ms), so it's on screen before the city
// build freezes the page.
let poster: Promise<void> | null = null;
export const posterReady = (wait = 1500): Promise<void> => {
  poster ??= new Promise<void>(resolve => {
    const img = new Image();
    img.src = posterUrl();
    img
      .decode()
      .then(() => resolve())
      .catch(() => resolve());
    setTimeout(resolve, wait);
  });
  return poster;
};

// what the loader says in each phase (loadPhase.ts), with a Swedish wink: the download, the
// street workers, the building worker, then the first frames
const COPY: Record<LoadPhase, string> = {
  fetch: "Fetching kanelbullar…",
  streets: "Getting back from fika…",
  buildings: "Assembling the flat packs…",
  wake: "Making it lagom…"
};
// the pink line under the words: how far along, roughly, each phase is
const PROGRESS: Record<LoadPhase, number> = {
  fetch: 0.2,
  streets: 0.48,
  buildings: 0.74,
  wake: 0.94
};

// A tiny toy building going up floor by floor, a crane swinging beside it: the map's own
// construction, drawn small. Isometric, in the map's colors, with a pink roof for the site.
const FLOORS = [0, 1, 2, 3];
const LoaderBuilding = (): React.JSX.Element => (
  <svg
    className="sm-loader-art"
    viewBox="0 0 48 48"
    width="40"
    height="40"
    aria-hidden="true"
  >
    <polygon className="sm-la-ground" points="4,42 24,52 44,42 24,32" />
    {FLOORS.map(k => {
      const b = 42 - k * 5;
      return (
        <g key={k} className={`sm-la-floor sm-la-f${k}`}>
          <polygon
            className="sm-la-left"
            points={`14,${b - 5} 24,${b} 24,${b - 5} 14,${b - 10}`}
          />
          <polygon
            className="sm-la-right"
            points={`24,${b} 34,${b - 5} 34,${b - 10} 24,${b - 5}`}
          />
          <polygon
            className="sm-la-win"
            points={`17,${b - 4.7} 21,${b - 2.7} 21,${b - 4.9} 17,${b - 6.9}`}
          />
          <polygon
            className="sm-la-win"
            points={`27,${b - 2.7} 31,${b - 4.7} 31,${b - 6.9} 27,${b - 4.9}`}
          />
          {k === FLOORS.length - 1 && (
            <polygon
              className="sm-la-roof"
              points={`14,${b - 10} 24,${b - 5} 34,${b - 10} 24,${b - 15}`}
            />
          )}
        </g>
      );
    })}
    <g className="sm-la-crane">
      <rect x="39.2" y="8" width="1.6" height="34" />
      <g className="sm-la-jib">
        <rect x="22" y="7" width="22" height="1.6" />
        <line x1="27" y1="8.6" x2="27" y2="13" />
      </g>
    </g>
  </svg>
);

const MapLoader = ({ error }: { error?: string }): React.JSX.Element => {
  const phase = useLoadPhase();
  return (
    // read out once ("Loading the map"); the playful lines change too often to announce
    <div className="sm-loader" role="status">
      {error ? (
        <span className="sm-loader-text">{error}</span>
      ) : (
        <React.Fragment>
          <span className="sm-sr">Loading the map</span>
          <LoaderBuilding />
          <span className="sm-loader-words" aria-hidden="true">
            <span key={phase} className="sm-loader-text">
              {COPY[phase]}
            </span>
            <span className="sm-loader-bar">
              <span style={{ transform: `scaleX(${PROGRESS[phase]})` }} />
            </span>
          </span>
        </React.Fragment>
      )}
    </div>
  );
};

export const MapPoster = ({
  message,
  gone = false,
  onGone
}: {
  message?: string;
  // fading out
  gone?: boolean;
  // the fade is over
  onGone?: () => void;
}): React.JSX.Element => {
  React.useEffect(() => {
    loadCityText().catch(() => {});
  }, []);
  return (
    <div
      className="sm-poster"
      data-gone={gone || undefined}
      aria-hidden={gone}
      onTransitionEnd={e => {
        if (gone && e.target === e.currentTarget) onGone?.();
      }}
    >
      <img
        className="sm-poster-img"
        src={posterUrl()}
        alt=""
        decoding="sync"
        fetchPriority="high"
      />
      {/* any message turns the loader on; a failure shows as it is */}
      {message && (
        <MapLoader
          error={message.startsWith("Could not") ? message : undefined}
        />
      )}
    </div>
  );
};

// The poster on its own page, while the map's code is still downloading.
export const MapPosterPage = (): React.JSX.Element => (
  <div className="sm-poster-page">
    <MapPoster message="Loading the map…" />
  </div>
);
