import React from "react";
import { Link } from "react-router";
import { cn } from "util/cn";

export type EnumView = "desktop" | "mobile";
export interface INavigation {
  active?: string;
  menu?: Array<{
    external: boolean;
    name: string | any;
    url: string;
  }>;
  view?: EnumView;
  handleClickCallback?: () => void;
}

export const Navigation = ({
  active,
  menu,
  view,
  handleClickCallback
}: INavigation): React.JSX.Element | false | undefined => {
  const isDesktop = view === "desktop";
  return (
    menu &&
    !!menu.length && (
      <ul className="list-none p-0">
        {menu.map((nav, index) => {
          const className = cn(
            "font-sans font-bold text-foreground no-underline",
            !isDesktop &&
              "text-2xl transition-all duration-200 ease-out [text-rendering:optimizeLegibility] md:text-3xl",
            active === nav.url && "text-menu-active",
            typeof nav.name === "object" && "relative top-[6px]"
          );
          return (
            <li
              key={index}
              className={cn(
                // (Every desktop item keeps its right margin, the last one included.)
                isDesktop ? "mr-4 text-left" : "py-2 text-right",
                // Internal links are mobile-menu-only below `md`, icons are header-only.
                nav.external
                  ? isDesktop
                    ? "inline-block"
                    : "hidden md:inline-block"
                  : isDesktop
                    ? "hidden md:inline-block"
                    : "block md:inline-block"
              )}
            >
              <div
                className="type-body1 text-foreground"
                onClick={
                  handleClickCallback
                    ? () => {
                        handleClickCallback();
                      }
                    : undefined
                }
              >
                {nav.external ? (
                  <a
                    href={nav.url}
                    target="_blank"
                    className={cn("m-0", className)}
                  >
                    {nav.name}
                  </a>
                ) : (
                  <Link to={nav.url} className={className}>
                    {nav.name}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    )
  );
};
