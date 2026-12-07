import React from "react";
import { Link, Outlet, useLocation } from "react-router";
import { avatar, roles, type MapPlace } from "data/site";
import { useMediaQuery } from "hooks/useMediaQuery";
import { Avatar } from "../Avatar/Avatar";
import { MapColumn, SLIDE_MS } from "./MapColumn";
import { MapScene, MapSceneContext, OVERVIEW, useMapScene } from "./siteMap";
import { ErrorMessage } from "../ErrorMessage/ErrorMessage";
import { NavActions, SiteNav } from "./SiteNav";
import { SiteFooter } from "./SiteFooter";
import { RoleRail } from "./RoleRail";
import { cn } from "util/cn";

// Wide enough for two columns; below it the site is content only and the map's code never loads.
const DESKTOP = "(min-width: 1024px)";

/*
 * The site's layout, mounted once for every page in it: the map column on the left (half the
 * window on every page; the whole window in full screen) and the page on the right, with the
 * nav across its top. The map is never remounted, so moving between pages only moves its camera.
 */
export const SiteShell = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const desktop = useMediaQuery(DESKTOP);
  const resume = pathname === "/";
  // the projects grid uses the whole column; every other page reads at 680 px
  const wide = pathname === "/projects";
  const [scene, setScene] = React.useState<MapScene>(OVERVIEW);
  const [full, setFull] = React.useState(false);
  // in full screen the rail flies the camera directly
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

  // 50/50 on every page; the divider only moves into and out of full screen
  const width = full ? 100 : 50;
  // The divider animates only while it slides between pages or into full screen, never while the
  // window is resized (the vw-based widths would then lag behind the window).
  const lastWidth = React.useRef(width);
  const [sliding, setSliding] = React.useState(false);
  const slide = sliding || lastWidth.current !== width;
  React.useLayoutEffect(() => {
    if (lastWidth.current === width) return;
    lastWidth.current = width;
    setSliding(true);
    const t = window.setTimeout(() => setSliding(false), SLIDE_MS + 80);
    return () => window.clearTimeout(t);
  }, [width]);
  const shown: MapScene =
    full && fullPlace ? { place: fullPlace, tour: false } : scene;

  return (
    <MapSceneContext.Provider value={setMapScene}>
      {/* relative: absolutely placed bits (the screen-reader heading, the scroll hint) then
          belong to this box, so its sideways clip holds them too. Without it, in full screen the
          page column pushed off to the right made the whole page scroll sideways. */}
      <div className="relative min-h-screen overflow-x-clip bg-background">
        {/* the first stop for keyboard users: straight past the map column and the nav */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-full focus:border focus:border-border focus:bg-background focus:px-4 focus:py-2 focus:font-sans focus:text-md focus:font-bold focus:text-foreground focus:no-underline"
        >
          Skip to content
        </a>
        {desktop && (
          <MapColumn
            width={width}
            scene={shown}
            full={full}
            onFull={setFull}
            slide={slide}
          />
        )}
        {/* the timeline rail: beside the divider on the resume, over the map in full screen */}
        {desktop && (
          <RoleRail
            roles={roles}
            // beside the divider; in full screen at the right edge, over the map
            left={full ? "calc(100% - 60px)" : `calc(${width}vw + 28px)`}
            slide={slide}
            full={full}
            shown={resume}
            place={shown.place}
            onFly={r => setFullPlace(r.place)}
          />
        )}
        <div
          inert={full}
          className="motion-reduce:transition-none"
          style={
            desktop
              ? {
                  marginLeft: `${width}vw`,
                  transition: slide
                    ? `margin-left ${SLIDE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
                    : "none"
                }
              : undefined
          }
        >
          {/* the nav stretches across the column; the content sits in a centered, capped column */}
          <div
            className={cn(
              "box-border px-6",
              // on the resume, just enough room on the left for the rail beside the divider (28px
              // in, 32px wide, 16px clear of the text) and a slimmer right edge, so the text is wide
              desktop && (resume ? "pr-8 pl-[76px]" : "px-16")
            )}
          >
            {/* on phones: the avatar, with LinkedIn, the theme toggle and the CV button on the same
                row (on the smallest phones, under 360px, the buttons wrap below the avatar) */}
            {!desktop && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                <Link
                  to="/"
                  aria-label="Kevin Olsson, home"
                  className="block w-fit rounded-full border border-border"
                >
                  <Avatar src={avatar} alt="" className="size-16" />
                </Link>
                <NavActions />
              </div>
            )}
            <SiteNav
              actions={desktop}
              className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm"
            />
            <div
              className={cn(
                "mx-auto w-full",
                wide ? "max-w-none" : "max-w-[680px]"
              )}
            >
              <main
                id="main"
                tabIndex={-1}
                key={pathname}
                className="animate-fade-in outline-none"
              >
                <Outlet />
              </main>
              {/* on desktop the footer sits at the bottom of the map column */}
              {!desktop && <SiteFooter />}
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
