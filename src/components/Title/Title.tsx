import React from "react";
import { Link } from "react-router";
import { Avatar } from "../Avatar/Avatar";
import { TitleWrapper } from "./TitleWrapper";
import { cn } from "util/cn";

export interface ITitle {
  prominent?: boolean;
  avatar?: string;
  name?: string;
  introduction?: string;
  url?: string;
}

export const Title = ({
  prominent,
  avatar,
  name,
  introduction,
  url
}: ITitle): React.JSX.Element => (
  <TitleWrapper url={url}>
    <Link to="/">
      <Avatar
        src={avatar}
        alt={name}
        className={cn(
          "mt-0 size-16 transition-all duration-100 ease-out",
          prominent && "mt-2 size-20"
        )}
      />
    </Link>
    <div>
      <h1
        className={cn(
          "m-0 font-sans font-bold tracking-[-2px] text-foreground transition-all duration-100 ease-out [text-rendering:optimizeLegibility]",
          prominent ? "text-3xl md:text-4xl" : "text-2xl md:text-3xl"
        )}
      >
        {name}
      </h1>
      {prominent && (
        <p className="m-0 block pr-12 type-body1 whitespace-pre-line text-foreground">
          {introduction}
        </p>
      )}
    </div>
  </TitleWrapper>
);
