import React from "react";

interface ILayout {
  children: React.ReactNode;
}

export const Layout = ({ children }: ILayout): React.JSX.Element => (
  <div className="mx-auto my-4 box-border max-w-[640px] p-4 pb-24 transition-all duration-200 ease-out md:max-w-[1024px]">
    {children}
  </div>
);
