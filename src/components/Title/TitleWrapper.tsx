import React from "react";
import { Link } from "react-router";

interface ITitleWrapper {
  url?: string;
  children: React.ReactNode;
}

const classes =
  "grid max-w-[560px] grid-cols-[auto] gap-4 no-underline md:grid-cols-[auto_1fr]";

export const TitleWrapper = ({
  url,
  children
}: ITitleWrapper): React.JSX.Element =>
  url ? (
    <Link to={url} className={classes}>
      {children}
    </Link>
  ) : (
    <div className={classes}>{children}</div>
  );
