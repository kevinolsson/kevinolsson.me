import React from "react";
import { useLocation } from "react-router";
import settings from "data/settings.json";
import { Title, ITitle } from "./Title";

const contextAwareTitle =
  (Component: React.ComponentType<any>) =>
  ({ prominent, avatar, name, introduction }: ITitle): React.JSX.Element => {
    const { siteTitle, siteDescription, displayPhoto } = settings;
    const location = useLocation();

    return (
      <Component
        prominent={location.pathname === "/" || prominent}
        avatar={displayPhoto || avatar}
        name={siteTitle || name}
        introduction={siteDescription || introduction}
      />
    );
  };

export const ContextAwareTitle = contextAwareTitle(Title);
