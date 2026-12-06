import React from "react";
import settings from "data/settings.json";

const link =
  "text-foreground underline decoration-foreground/30 hover:decoration-inherit";

export const SiteFooter = (): React.JSX.Element => (
  <footer className="mt-24 flex flex-wrap justify-between gap-4 border-t border-border py-6 type-body2 text-foreground">
    <span>© {new Date().getFullYear()} Kevin Olsson</span>
    <span className="flex gap-4">
      <a
        className={link}
        href={settings.socialMedia.linkedIn}
        target="_blank"
        rel="noopener noreferrer"
      >
        LinkedIn
      </a>
      <a
        className={link}
        href={settings.storybook}
        target="_blank"
        rel="noopener noreferrer"
      >
        Storybook
      </a>
    </span>
  </footer>
);
