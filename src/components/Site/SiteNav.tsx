import React from "react";
import { NavLink } from "react-router";
import { useTheme } from "../ThemeProvider/ThemeProvider";
import { cn } from "util/cn";
import { NAV_PROGRESS_ID } from "./RoleRail";
import { experience, linkedIn } from "data/site";

const PAGES = [
  { name: "Experience", to: "/", end: true },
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

// His LinkedIn: a plain icon link, not a button, so it has no ring like the theme toggle beside it.
const LinkedInLink = (): React.JSX.Element => (
  <a
    href={linkedIn}
    target="_blank"
    rel="noopener noreferrer"
    aria-label="LinkedIn (opens in a new tab)"
    className="flex size-11 shrink-0 items-center justify-center text-icon transition-colors hover:text-foreground"
  >
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="3 3 18 18"
      fill="currentColor"
    >
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452z" />
    </svg>
  </a>
);

/*
 * The CV, as the one pink button in the nav. It is the main action, so it sits last, at the right
 * end, apart from the two quiet icons. The text is the page's background color: white on the light
 * pink (5.0:1), dark on the dark-mode pink (6.2:1), where white would fail. The visible words stay
 * at the start of its name (WCAG 2.5.3); screen readers also hear that it is a PDF in a new tab.
 * Like the intro's CV link, it opens the PDF in a new tab, where the viewer can save it. On phones it
 * drops the icon and some padding, so it fits beside the avatar on a 360px screen.
 */
const CvButton = (): React.JSX.Element => (
  <a
    href={experience.cvUrl}
    target="_blank"
    rel="noopener noreferrer"
    className="ml-1 flex h-11 shrink-0 items-center gap-2 rounded-full bg-primary px-4 font-sans text-sm font-bold whitespace-nowrap text-background no-underline transition-[filter] hover:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:ml-2 sm:px-5 dark:hover:brightness-110"
  >
    <svg
      aria-hidden="true"
      className="hidden sm:block"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" />
    </svg>
    {experience.cvButton}
    <span className="sr-only"> (PDF, opens in a new tab)</span>
  </a>
);

/** LinkedIn, the light/dark toggle and the CV: in the nav bar on desktop, beside the avatar on phones. */
export const NavActions = ({
  className
}: {
  className?: string;
}): React.JSX.Element => (
  <div className={cn("flex items-center gap-1", className)}>
    <LinkedInLink />
    <ThemeToggle />
    <CvButton />
  </div>
);

/**
 * The three pages on the left; LinkedIn, the light/dark toggle and the CV button on the right. On
 * phones the shell puts those on the avatar's row instead (`actions={false}`), so nothing wraps.
 */
export const SiteNav = ({
  className,
  actions = true
}: {
  className?: string;
  actions?: boolean;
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
    {actions && <NavActions className="ml-auto" />}
    {/* on phones, the resume's progress bar sits along the nav's bottom edge (RoleRail) */}
    <div id={NAV_PROGRESS_ID} className="absolute inset-x-0 bottom-0" />
  </header>
);
