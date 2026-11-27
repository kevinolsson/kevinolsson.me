import React from "react";
import { ContextAwareNavigation } from "../Navigation/ContextAwareNavigation";
import { ContextAwareTitle } from "../Title/ContextAwareTitle";
import { ITitle } from "../Title/Title";
import { INavigation } from "../Navigation/Navigation";

interface IHeader {
  ContextAwareTitleProps?: ITitle;
  ContextAwareNavigationProps?: INavigation;
}

export const Header = ({
  ContextAwareTitleProps,
  ContextAwareNavigationProps
}: IHeader): React.JSX.Element => (
  <div className="mb-8 grid grid-cols-[1fr_1px] md:grid-cols-[1fr_auto] md:gap-4">
    <ContextAwareTitle {...ContextAwareTitleProps} />
    <div className="relative -left-[100px] min-w-[124px] md:static md:left-0">
      <ContextAwareNavigation view="desktop" {...ContextAwareNavigationProps} />
    </div>
  </div>
);
