import React from "react";
import { Link } from "react-router";
import { LinkIcon } from "../Icons/MaterialIcons";
import { cn } from "util/cn";

export interface IThumbnail {
  type?: string;
  thumbnail?: any;
  url?: string;
  title?: string;
  standalone?: boolean;
  [x: string]: any;
}

export const Thumbnail = ({
  type,
  thumbnail: thumbnailProp,
  url,
  title,
  standalone
}: IThumbnail): React.JSX.Element => {
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [error, setError] = React.useState(false);

  const thumbnail = new Image();
  thumbnail.addEventListener(
    "load",
    () => {
      setHasLoaded(true);
    },
    false
  );
  thumbnail.addEventListener("error", () => {
    setError(true);
  });
  thumbnail.src = thumbnailProp;

  const content = (
    <React.Fragment>
      <div
        className={cn(
          "mb-4 block rounded-[4px] bg-grey-200 bg-cover bg-top pt-60 md:pt-75",
          standalone && "w-60"
        )}
        style={{ backgroundImage: `url(${thumbnailProp})` }}
      />
      <div className="mb-4 type-body1 text-foreground">
        <div className="-mb-1 font-bold">{title}</div>
        {type === "external" && (
          <p className="m-0 type-body2 text-foreground">
            <LinkIcon className="mr-1 [transform:translateY(6px)]" /> Opens in a
            new tab
          </p>
        )}
      </div>
    </React.Fragment>
  );

  const className = "text-grey-700 no-underline";

  if (!hasLoaded || error) {
    // Pulsing placeholder while the image loads
    return <span className="block h-full animate-skeleton bg-foreground/11" />;
  }

  if (type === "external") {
    return (
      <a href={url} target="_blank" className={cn("m-0", className)}>
        {content}
      </a>
    );
  }

  if (!!url) {
    return (
      <Link to={url} className={className}>
        {content}
      </Link>
    );
  }

  return <div className={className}>{content}</div>;
};
