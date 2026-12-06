import React from "react";
import type { MapPlace } from "data/site";

/*
 * What the map column shows, set by the page in the content column: a place to rest on, or a
 * slow tour of every place. The resume sets the place as you scroll; the other pages set theirs
 * once. The map itself lives in the site's layout and is never remounted.
 */
export interface MapScene {
  place: MapPlace;
  tour: boolean;
}

export const OVERVIEW: MapScene = { place: "overview", tour: false };

export const MapSceneContext = React.createContext<(scene: MapScene) => void>(
  () => {}
);

/** Sets the map's scene while this page is shown. */
export const useMapScene = (place: MapPlace, tour = false): void => {
  const set = React.useContext(MapSceneContext);
  React.useEffect(() => {
    set({ place, tour });
  }, [set, place, tour]);
};

/** The setter itself, for pages that change the scene as they scroll. */
export const useSetMapScene = (): ((scene: MapScene) => void) =>
  React.useContext(MapSceneContext);
