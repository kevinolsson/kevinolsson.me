import React from "react";

interface IIgnoreLayoutWrapper {
  children: React.ReactNode;
}

/** Breaks out of the Layout's horizontal padding (full-bleed). */
export const IgnoreLayoutWrapper = ({
  children
}: IIgnoreLayoutWrapper): React.JSX.Element => (
  <div className="relative -right-4 -left-4 w-[calc(100%+32px)]">
    {children}
  </div>
);
