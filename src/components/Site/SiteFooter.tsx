import React from "react";
import settings from "data/settings.json";
import { cn } from "util/cn";

/** © and the two small links. On the map it sits on a dark fade, in light text. */
export const SiteFooter = ({
  onMap = false
}: {
  onMap?: boolean;
}): React.JSX.Element => {
  const link = cn(
    "underline hover:decoration-inherit",
    onMap
      ? "text-white decoration-white/40"
      : "text-foreground decoration-foreground/30"
  );
  return (
    <footer
      className={cn(
        "flex flex-wrap justify-between gap-x-4 gap-y-1 type-body2",
        onMap
          ? "text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.4)]"
          : "mt-24 border-t border-border py-6 text-foreground"
      )}
    >
      <span>© {new Date().getFullYear()} Kevin Olsson</span>
      <span className="flex gap-4">
        <a
          className={link}
          href={settings.socialMedia.linkedIn}
          target="_blank"
          rel="noopener noreferrer"
        >
          LinkedIn
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        <a
          className={link}
          href={settings.storybook}
          target="_blank"
          rel="noopener noreferrer"
        >
          Storybook
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </span>
    </footer>
  );
};
