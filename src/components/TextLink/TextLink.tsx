import React from "react";
import { cn } from "util/cn";

export type TextLinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement>;

/** Plain `<a>` for external/mailto links: primary color with a soft underline. */
export const TextLink = ({
  className,
  ...props
}: TextLinkProps): React.JSX.Element => (
  <a
    className={cn(
      "m-0 text-primary underline decoration-primary/40 hover:decoration-inherit",
      className
    )}
    {...props}
  />
);
