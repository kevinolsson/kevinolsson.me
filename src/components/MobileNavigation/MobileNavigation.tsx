import React from "react";
import { ContextAwareNavigation } from "../Navigation/ContextAwareNavigation";
import { ContextAwareHamburgerButton } from "../HamburgerButton/ContextAwareHamburgerButton";
import { cn } from "util/cn";

interface IMobileNavigation {
  forceMobileView?: boolean;
}

export const MobileNavigation = ({
  forceMobileView
}: IMobileNavigation): React.JSX.Element => {
  const [visible, setVisible] = React.useState(false);

  const toggleVisible = () => {
    setVisible(!visible);
  };

  return (
    <React.Fragment>
      <div
        className={cn(
          "pointer-events-none fixed top-0 left-0 z-100 size-full opacity-0 transition-all duration-100 ease-out md:hidden",
          visible && "pointer-events-auto opacity-100",
          forceMobileView && "md:block"
        )}
      >
        <div onClick={toggleVisible} className="size-full bg-menu">
          <div className="absolute right-4 bottom-24">
            <ContextAwareNavigation
              handleClickCallback={toggleVisible}
              view="mobile"
            />
          </div>
        </div>
      </div>
      <ContextAwareHamburgerButton
        active={visible}
        handleClickCallback={toggleVisible}
        forceMobileView={forceMobileView}
      />
    </React.Fragment>
  );
};
