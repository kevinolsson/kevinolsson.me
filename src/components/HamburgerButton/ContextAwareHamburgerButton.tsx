import React from "react";
import { useLocation } from "react-router";
import { useScrollTrigger } from "hooks/useScrollTrigger";
import { HamburgerButton } from "./HamburgerButton";

interface IContextAwareHamburgerButton {
  active: boolean;
  forceMobileView?: boolean;
  handleClickCallback: () => void;
}

const contextAwareHamburgerButton =
  (Component: React.ComponentType<any>) =>
  ({
    active,
    forceMobileView,
    handleClickCallback
  }: IContextAwareHamburgerButton) => {
    const hasScrolled = useScrollTrigger({
      threshold: 364
    });
    const location = useLocation();

    const pathname = forceMobileView ? "/" : location.pathname.split("/");
    const isNestedPage = !!pathname[2];
    const back = isNestedPage
      ? `/${pathname[0]}`
      : () => {
          window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
        };
    return (
      <Component
        showBack={!active && hasScrolled}
        back={back}
        handleClickCallback={handleClickCallback}
        active={active}
        forceMobileView={forceMobileView}
      />
    );
  };

export const ContextAwareHamburgerButton =
  contextAwareHamburgerButton(HamburgerButton);
