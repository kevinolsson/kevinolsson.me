import React from "react";
import { NavLink } from "react-router";
import { useTheme } from "../ThemeProvider/ThemeProvider";
import { cn } from "util/cn";
import { NAV_PROGRESS_ID } from "./RoleRail";

const PAGES = [
  { name: "Resume", to: "/", end: true },
  { name: "Projects", to: "/projects", end: false },
  { name: "Contact", to: "/contact", end: false }
];

// The light/dark switch. It changes the page only; the map keeps its daylight for now.
export const ThemeToggle = (): React.JSX.Element => {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background p-0 text-icon transition-colors hover:border-foreground"
    >
      {dark ? (
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
          <path
            d="M14.5 11.2A6 6 0 0 1 6.8 3.5a6 6 0 1 0 7.7 7.7z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <circle cx="9" cy="9" r="3.5" />
          <path d="M9 1.5v2M9 14.5v2M1.5 9h2M14.5 9h2M3.7 3.7l1.4 1.4M12.9 12.9l1.4 1.4M3.7 14.3l1.4-1.4M12.9 5.1l1.4-1.4" />
        </svg>
      )}
    </button>
  );
};

/** The three pages on the left, the light/dark toggle on the right. */
export const SiteNav = ({
  className
}: {
  className?: string;
}): React.JSX.Element => (
  <header
    className={cn(
      "relative flex items-center justify-between gap-4 py-6",
      className
    )}
  >
    <nav aria-label="Main">
      <ul className="m-0 flex list-none items-center gap-7 p-0">
        {PAGES.map(p => (
          <li key={p.to}>
            <NavLink
              to={p.to}
              end={p.end}
              className={({ isActive }) =>
                cn(
                  "font-sans text-md font-bold text-foreground no-underline hover:text-menu-active",
                  isActive && "text-menu-active"
                )
              }
            >
              {p.name}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
    <ThemeToggle />
    {/* on phones, the resume's progress bar sits along the nav's bottom edge (RoleRail) */}
    <div id={NAV_PROGRESS_ID} className="absolute inset-x-0 bottom-0" />
  </header>
);
