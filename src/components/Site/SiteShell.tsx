import React from "react";
import { Link, Outlet, useLocation } from "react-router";
import settings from "data/settings.json";
import { roles, type MapPlace, type Role } from "data/site";
import { useMediaQuery } from "hooks/useMediaQuery";
import { Avatar } from "../Avatar/Avatar";
import { MapColumn, SLIDE_MS } from "./MapColumn";
import { MapScene, MapSceneContext, OVERVIEW, useMapScene } from "./siteMap";
import { ErrorMessage } from "../ErrorMessage/ErrorMessage";
import { SiteNav } from "./SiteNav";
import { SiteFooter } from "./SiteFooter";
import { cn } from "util/cn";

// Wide enough for two columns; below it the site is content only and the map's code never loads.
const DESKTOP = "(min-width: 1024px)";

// the workplaces with a building on the map, newest first
const PILLS = roles.filter(r => r.place !== "overview");

/*
 * The site's layout, mounted once for every page in it: the map column on the left (50% on the
 * resume, 30% on the other pages, sliding between the two) and the page on the right, with the
 * nav across its top. The map is never remounted, so moving between pages only moves its camera.
 */
export const SiteShell = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const desktop = useMediaQuery(DESKTOP);
  const resume = pathname === "/";
  const [scene, setScene] = React.useState<MapScene>(OVERVIEW);
  const [full, setFull] = React.useState(false);
  // in full screen the pills fly the camera directly
  const [fullPlace, setFullPlace] = React.useState<MapPlace | null>(null);

  const setMapScene = React.useCallback(
    (s: MapScene) =>
      setScene(old => (old.place === s.place && old.tour === s.tour ? old : s)),
    []
  );

  React.useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  React.useEffect(() => {
    if (!full) setFullPlace(null);
  }, [full]);

  const onPill = (r: Role) => {
    if (full) setFullPlace(r.place);
    else document.getElementById(r.id)?.scrollIntoView({ behavior: "smooth" });
  };

  const width = full ? 100 : resume ? 50 : 30;
  const shown: MapScene =
    full && fullPlace ? { place: fullPlace, tour: false } : scene;

  return (
    <MapSceneContext.Provider value={setMapScene}>
      <div className="min-h-screen overflow-x-clip bg-background">
        {desktop && (
          <MapColumn
            width={width}
            scene={shown}
            pills={resume || full ? PILLS : []}
            active={full ? (fullPlace ?? undefined) : scene.place}
            onPill={onPill}
            full={full}
            onFull={setFull}
          />
        )}
        <div
          inert={full}
          className="motion-reduce:transition-none"
          style={
            desktop
              ? {
                  marginLeft: `${width}vw`,
                  transition: `margin-left ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
                }
              : undefined
          }
        >
          {/* the nav stretches across the column; the content sits in a centered, capped column */}
          <div className={cn("box-border px-6", desktop && "px-16")}>
            {!desktop && (
              <Link
                to="/"
                className="flex items-center gap-3 pt-6 text-foreground no-underline"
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
            )}
            <SiteNav className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm" />
            <div className="mx-auto w-full max-w-[680px]">
              <main key={pathname} className="animate-fade-in">
                <Outlet />
              </main>
              <SiteFooter />
            </div>
          </div>
        </div>
      </div>
    </MapSceneContext.Provider>
  );
};

// A page that isn't there: the map rests on the overview.
export const NotFoundPage = (): React.JSX.Element => {
  useMapScene("overview");
  return (
    <div className="pt-10">
      <ErrorMessage code={404} headingClassName="site-h1" />
    </div>
  );
};
