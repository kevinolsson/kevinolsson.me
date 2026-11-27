import React from "react";
import { cn } from "util/cn";

interface IAvatar {
  src?: string;
  alt?: string;
  className?: string;
}

/**
 * Round, cropped image. Defaults to 40px; size it with `className`.
 * Without an image it shows the first letter of `alt` instead.
 */
export const Avatar = ({ src, alt, className }: IAvatar): React.JSX.Element => (
  <div
    className={cn(
      "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full font-sans text-[1.25rem] leading-none select-none",
      !src && "bg-grey-400 text-white",
      className
    )}
  >
    {src ? (
      <img
        src={src}
        alt={alt}
        className="size-full object-cover text-center indent-[10000px] text-transparent"
      />
    ) : (
      <span aria-label={alt}>{alt?.charAt(0)}</span>
    )}
  </div>
);
