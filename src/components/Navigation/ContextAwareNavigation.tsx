import React from "react";
import { useLocation } from "react-router";
import settings from "data/settings.json";
import LinkedInIcon from "../Icons/LinkedInIcon";
import StorybookIcon from "../Icons/StorybookIcon";
import { Navigation, INavigation } from "./Navigation";

const contextAwareNavigation =
  (Component: any) =>
  ({ view = "desktop", handleClickCallback }: INavigation) => {
    const location = useLocation();
    const pathname = location.pathname.split("/");
    const active = `/${pathname[1]}`;
    const { storybook } = settings;
    const { linkedIn } = settings.socialMedia || {};
    const withEdgeCase = a => (a === "/blog" ? "/" : a);

    const menu = [
      { name: "Blog", url: "/" },
      { name: "Projects", url: "/projects" },
      { name: "Resume", url: "/resume" },
      { name: "Contact", url: "/contact" },
      { name: <LinkedInIcon />, url: linkedIn, external: true },
      {
        name: <StorybookIcon />,
        url: import.meta.env.PROD ? storybook : "http://localhost:6006/",
        external: true
      }
    ];
    return (
      <Component
        active={withEdgeCase(active)}
        menu={menu}
        view={view}
        handleClickCallback={handleClickCallback}
      />
    );
  };

export const ContextAwareNavigation = contextAwareNavigation(Navigation);
