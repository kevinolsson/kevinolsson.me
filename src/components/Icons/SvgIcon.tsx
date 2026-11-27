import React from "react";
import { cn } from "util/cn";

export type SvgIconProps = React.SVGProps<SVGSVGElement>;

/** Base for all icons: 24px, inherits the text color, scales with font-size. */
export const SvgIcon = ({
  className,
  viewBox = "0 0 24 24",
  children,
  ...props
}: SvgIconProps): React.JSX.Element => (
  <svg
    className={cn(
      "inline-block size-[1em] shrink-0 fill-current text-[1.5rem] transition-[fill] duration-200 ease-standard select-none",
      className
    )}
    focusable="false"
    aria-hidden="true"
    viewBox={viewBox}
    {...props}
  >
    {children}
  </svg>
);
