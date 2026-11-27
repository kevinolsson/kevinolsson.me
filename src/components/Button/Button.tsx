import React from "react";
import { Link } from "react-router";
import { cn } from "util/cn";

interface IButton {
  children: React.ReactNode;
  /** Renders a router link instead of a <button>. */
  to?: string;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
  className?: string;
  [x: string]: any;
}

const iconClasses = "[display:inherit] [&>svg]:text-[20px]";

export const Button = ({
  children,
  to,
  startIcon,
  endIcon,
  className,
  ...otherProps
}: IButton): React.JSX.Element => {
  const classes = cn(
    "relative m-0 box-border inline-flex min-w-16 cursor-pointer appearance-none items-center justify-center rounded-[4px] border-0 bg-button px-4 py-1 align-middle font-button text-[0.875rem]/[1.75] font-bold tracking-[0.02857em] text-button-foreground capitalize no-underline transition-[background-color,box-shadow,border-color,color] duration-250 ease-standard select-none [-webkit-tap-highlight-color:transparent] hover:bg-button",
    className
  );
  const content = (
    <React.Fragment>
      {startIcon && (
        <span className={cn(iconClasses, "mr-2 -ml-1")}>{startIcon}</span>
      )}
      {children}
      {endIcon && (
        <span className={cn(iconClasses, "-mr-1 ml-2")}>{endIcon}</span>
      )}
    </React.Fragment>
  );

  return to ? (
    <Link to={to} className={classes} {...otherProps}>
      {content}
    </Link>
  ) : (
    <button type="button" className={classes} {...otherProps}>
      {content}
    </button>
  );
};
