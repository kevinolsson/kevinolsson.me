import React from "react";
import { Link } from "react-router";
import { ArrowBackIcon } from "../Icons/MaterialIcons";
import { HamburgerIcon } from "./HamburgerIcon";
import { cn } from "util/cn";

interface IHamburgerButton {
  active: boolean;
  handleClickCallback: () => void;
  back: string | (() => void);
  showBack: boolean | (() => boolean);
  forceMobileView?: boolean;
}

const buttonClasses =
  "relative z-10 size-16 rounded-full border-none bg-green p-0 outline-none";

export const HamburgerButton = ({
  handleClickCallback,
  active,
  forceMobileView,
  back,
  showBack
}: IHamburgerButton): React.JSX.Element => {
  const [backActive, setBackActive] = React.useState(false);

  const handleClick = () => {
    if (handleClickCallback) {
      handleClickCallback();
    }
  };

  React.useEffect(() => {
    setBackActive(!!back && !!showBack);
  }, [back, showBack]);

  return (
    <div
      className={cn(
        "fixed right-4 bottom-4 z-150 block md:hidden",
        forceMobileView && "md:block"
      )}
    >
      <button
        type="button"
        onClick={handleClick}
        className={cn(buttonClasses, active && "bg-grey-400")}
      >
        <HamburgerIcon active={active} />
      </button>
      {back && (
        <Link
          to={typeof back === "string" ? back : ""}
          onClick={
            typeof back === "function"
              ? () => {
                  back();
                }
              : undefined
          }
          className={cn(
            buttonClasses,
            "absolute top-2 right-2 z-5 size-12 bg-grey-400 transition-all duration-100 ease-out",
            // Slides out to the left as a "back" button on nested pages.
            // (The "scroll to top" variant never had a working offset, so it stays tucked behind.)
            backActive && typeof back !== "function" && "right-18"
          )}
        >
          <ArrowBackIcon
            className={cn(
              "m-3 fill-white transition-transform duration-200 ease-out",
              typeof back === "function" && "rotate-90"
            )}
          />
        </Link>
      )}
    </div>
  );
};
