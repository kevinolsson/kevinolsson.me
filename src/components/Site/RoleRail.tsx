import React from "react";
import { createPortal } from "react-dom";
import type { MapPlace, Role } from "data/site";
import { Avatar } from "../Avatar/Avatar";
import { cn } from "util/cn";

// the line across the window the map's scroll sync uses too (ResumePage): 45% down
const LINE = 0.45;
// where the nav keeps a slot for the phone's progress bar (SiteNav)
export const NAV_PROGRESS_ID = "nav-progress";

// the line between two icons (and the dashed gap before the earlier roles), in px
export const RAIL_LINE = 64;

// a role without a brand color (the earlier ones) is drawn in the text color
const brand = (r: Role) => r.color ?? "var(--color-foreground)";

/*
 * How far the resume has been read, per role: the fill of each role's line (written straight to
 * the elements registered in `fills`, every scroll frame) and, through React, which role is being
 * read, how many are done and whether the rail shows (on the resume, from the top until the
 * last role is read, or the page's end). Roles that aren't on the page count as unread.
 */
const useRoleProgress = (
  roles: Role[],
  fills: React.RefObject<(HTMLElement | null)[]>,
  axis: "x" | "y"
) => {
  const [active, setActive] = React.useState(-1);
  const [read, setRead] = React.useState(0);
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const vh = window.innerHeight;
      const mid = vh * LINE;
      let now = -1;
      let done = 0;
      roles.forEach((r, i) => {
        const el = document.getElementById(r.id);
        const box = el?.getBoundingClientRect();
        const p = box
          ? Math.min(Math.max((mid - box.top) / box.height, 0), 1)
          : 0;
        if (box && box.top <= mid && box.bottom > mid) now = i;
        if (p >= 1) done = i + 1;
        const f = fills.current[i];
        if (f)
          f.style.transform = axis === "y" ? `scaleY(${p})` : `scaleX(${p})`;
      });
      // the rail only shows on a page that has the roles (the resume)
      const start = document.getElementById(roles[0].id);
      const last = document.getElementById(roles[roles.length - 1].id);
      // done once the last role's end passes the reading line, or the page can't scroll further
      // (on a tall screen the last role never gets that far up)
      const bottom =
        window.scrollY + vh >= document.documentElement.scrollHeight - 4;
      setActive(now);
      setRead(done);
      // on the resume from the top (all greyed out until the first role is reached), until done
      setVisible(
        !!start &&
          !!last &&
          last.getBoundingClientRect().bottom > mid &&
          !bottom
      );
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    // the page may still be laying out (fonts, the fade-in): measure again shortly
    const t = window.setTimeout(onScroll, 300);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // the text reflows without a scroll too (the divider sliding, images loading)
    const ro = new ResizeObserver(onScroll);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [roles, fills, axis]);
  return { active, read, visible };
};

type State = "read" | "active" | "upcoming" | "idle" | "off";

/*
 * Where you are in the resume (variant B of the timeline rail): one icon per role, its real logo,
 * joined by a thin line that fills down as you read each role. Read roles turn grey, the role
 * you're reading takes its brand color, the ones still to come are outlined. The earlier roles,
 * with no building on the map, follow after a dashed gap. A click scrolls to the role, and the
 * scroll flies the map there.
 *
 * It sits fixed at the left edge of the page column, beside the map's divider, and slides with it.
 * It shows on the resume from the top, all greyed out until the first role is reached, and
 * fades out once the last role is read or the page ends. In full
 * screen it moves to the right edge, over the map: a click flies the camera to that workplace, and the earlier roles
 * are greyed out since they have no stop on the map.
 */
export const RoleRail = ({
  roles,
  left,
  slide,
  full,
  shown,
  place,
  onFly
}: {
  roles: Role[];
  // where it sits from the window's left edge (follows the divider)
  left: string;
  // animate a change of `left` (the divider sliding), not a window resize
  slide: boolean;
  full: boolean;
  // on the page (not full screen): whether this page has the resume
  shown: boolean;
  // full screen: the place the map is at
  place: MapPlace;
  onFly: (r: Role) => void;
}): React.JSX.Element => {
  const fills = React.useRef<(HTMLElement | null)[]>([]);
  const { active, read, visible } = useRoleProgress(roles, fills, "y");
  const gap = roles.findIndex(r => r.place === "overview");
  const on = full || (shown && visible);

  const stateOf = (r: Role, i: number): State => {
    if (full)
      return r.place === "overview"
        ? "off"
        : r.place === place
          ? "active"
          : "idle";
    return i === active ? "active" : i < read ? "read" : "upcoming";
  };
  const go = (r: Role) => {
    if (full) onFly(r);
    else document.getElementById(r.id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <nav
      aria-label={full ? "Fly to a workplace" : "Jump to a role"}
      aria-hidden={!on}
      inert={!on}
      className={cn(
        // a stack as tall as its icons and lines, its middle on the intro's optical center
        // (--site-top and --site-optical in index.css)
        "fixed top-[calc(var(--site-top)+(100svh-var(--site-top))*var(--site-optical))] z-30 flex w-8 -translate-y-1/2 flex-col items-center ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none",
        slide
          ? "transition-[left,opacity] duration-[400ms]"
          : "transition-opacity duration-300",
        on ? "opacity-100" : "pointer-events-none opacity-0",
        full && "drop-shadow-[0_2px_6px_rgb(0_0_0/0.45)]"
      )}
      style={
        {
          left,
          // the line between two icons, capped so the whole rail stays within 70% of the window
          "--rail-line": `min(${RAIL_LINE}px, calc((70svh - ${roles.length} * 32px) / ${roles.length - 1}))`
        } as React.CSSProperties
      }
    >
      {roles.map((r, i) => {
        const state = stateOf(r, i);
        const earlier = r.place === "overview";
        const label = `${r.short ?? r.company} · ${r.span}`;
        return (
          <React.Fragment key={r.id}>
            {i === gap && i > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  "block h-(--rail-line) shrink-0 border-l-2 border-dashed",
                  full ? "border-white/70" : "border-border"
                )}
              />
            )}
            <button
              type="button"
              onClick={() => go(r)}
              disabled={state === "off"}
              aria-label={label}
              aria-current={
                state === "active" ? (full ? "location" : "step") : undefined
              }
              className="group relative box-border flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 disabled:cursor-default"
            >
              <span
                className={cn(
                  // border-box and no shrinking: the site has no CSS reset, so without these the
                  // padding made it taller than the button was wide, squashed into an ellipse
                  "box-border block size-8 shrink-0 rounded-full p-[2px] transition-[box-shadow,background-color,opacity] duration-300",
                  state === "upcoming" &&
                    (earlier
                      ? "bg-transparent opacity-60 outline-[1.5px] outline-offset-[-1.5px] outline-foreground/40 outline-dashed"
                      : "bg-border opacity-60"),
                  state === "read" && "bg-foreground/70",
                  state === "idle" && "bg-white",
                  state === "off" && "bg-white/60 opacity-50"
                )}
                style={
                  state === "active"
                    ? {
                        background: brand(r),
                        boxShadow: `0 0 0 5px color-mix(in srgb, ${brand(r)} 25%, transparent)`
                      }
                    : undefined
                }
              >
                <Avatar
                  src={r.logo}
                  alt=""
                  className={cn(
                    "size-full transition-[filter] duration-300",
                    (state === "read" ||
                      state === "upcoming" ||
                      state === "off") &&
                      "grayscale"
                  )}
                />
              </span>
              {/* the label, on hover and keyboard focus */}
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute top-1/2 z-20 -translate-y-1/2 rounded-full border border-border bg-background px-3 py-1 font-sans text-sm font-bold whitespace-nowrap text-foreground opacity-0 shadow-[0_1px_6px_rgb(0_0_0/0.08)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                  // on the page it opens to the right; in full screen (at the right edge) to the left
                  full ? "right-full mr-3" : "left-full ml-3"
                )}
              >
                {label}
              </span>
            </button>
            {i < roles.length - 1 && i + 1 !== gap && (
              <span
                aria-hidden="true"
                className={cn(
                  "relative block h-(--rail-line) w-0.5 shrink-0 overflow-hidden",
                  full ? "bg-white/70" : "bg-border"
                )}
              >
                {!full && (
                  <span
                    ref={el => {
                      fills.current[i] = el;
                    }}
                    className="absolute inset-0 origin-top"
                    style={{
                      background:
                        state === "active"
                          ? brand(r)
                          : "var(--color-foreground)",
                      opacity: state === "active" ? 1 : 0.7,
                      transform: "scaleY(0)"
                    }}
                  />
                )}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};

/** The phone's version: a 3px bar under the nav, one segment per role, filling as you read. */
export const RoleProgressBar = ({
  roles
}: {
  roles: Role[];
}): React.JSX.Element | null => {
  const fills = React.useRef<(HTMLElement | null)[]>([]);
  const { visible } = useRoleProgress(roles, fills, "x");
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    setSlot(document.getElementById(NAV_PROGRESS_ID));
  }, []);
  if (!slot) return null;
  return createPortal(
    <div
      aria-hidden="true"
      className={cn(
        "flex h-[3px] gap-0.5 transition-opacity duration-300",
        visible ? "opacity-100" : "opacity-0"
      )}
    >
      {roles.map((r, i) => (
        <span key={r.id} className="h-full grow overflow-hidden bg-border/60">
          <span
            ref={el => {
              fills.current[i] = el;
            }}
            className="block size-full origin-left"
            style={{ background: brand(r), transform: "scaleX(0)" }}
          />
        </span>
      ))}
    </div>,
    slot
  );
};
