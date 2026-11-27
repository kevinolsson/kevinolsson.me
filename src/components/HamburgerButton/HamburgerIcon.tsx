import React from "react";
import { cn } from "util/cn";

const barClasses =
  "mx-0 my-1 block h-[3px] w-7 bg-grey-700 pb-px transition-all duration-200 ease-out";

export const HamburgerIcon = ({
  active
}: {
  active: boolean;
}): React.JSX.Element => (
  <div
    className={cn(
      "m-4 inline-block p-0.5 transition-transform duration-200 ease-out",
      active && "[transform:translateY(-2px)]"
    )}
  >
    <div
      className={cn(
        barClasses,
        active &&
          "origin-center [transform:rotate(45deg)_translate(7px,7px)] bg-white"
      )}
    />
    <div className={cn(barClasses, active && "opacity-0")} />
    <div
      className={cn(
        barClasses,
        active &&
          "origin-center [transform:rotate(-45deg)_translate(4px,-4px)] bg-white"
      )}
    />
  </div>
);
