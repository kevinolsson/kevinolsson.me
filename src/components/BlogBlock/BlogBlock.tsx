import React from "react";
import { Link } from "react-router";
import { cn } from "util/cn";

interface IBlogBlock {
  title?: string;
  date?: string;
  body?: string;
  url: string;
  featured?: boolean;
}

export const BlogBlock = ({
  title,
  date,
  body,
  url,
  featured
}: IBlogBlock): React.JSX.Element => (
  <Link to={url} className="mb-12 block max-w-[540px] no-underline">
    {title && (
      <h2
        className={cn(
          "m-0 type-h2",
          featured ? "text-primary" : "text-foreground"
        )}
      >
        {title}
      </h2>
    )}
    {date && (
      <p className="mt-0 mb-4 type-body1 text-foreground">
        <strong>{date}</strong>
      </p>
    )}
    {body && <p className="m-0 type-body1 text-foreground">{body}</p>}
  </Link>
);
