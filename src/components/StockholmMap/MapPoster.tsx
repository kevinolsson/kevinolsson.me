import React from "react";
import type { CityData } from "./cityGeometry";
import "./MapPoster.css";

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
const CITY_URL = BASE + "stockholm/city.json";

// The city data, fetched once and shared (a remount or React's double effects reuse it).
let city: Promise<CityData> | null = null;
export const loadCityData = (): Promise<CityData> => {
  city ??= fetch(CITY_URL)
    .then(r => {
      if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      return r.json() as Promise<CityData>;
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
    img.src = POSTER_URL;
    img
      .decode()
      .then(() => resolve())
      .catch(() => resolve());
    setTimeout(resolve, wait);
  });
  return poster;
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
    loadCityData().catch(() => {});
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
        src={POSTER_URL}
        alt=""
        decoding="sync"
        fetchPriority="high"
      />
      {message && (
        <div className="sm-poster-msg" role="status">
          {message}
        </div>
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
