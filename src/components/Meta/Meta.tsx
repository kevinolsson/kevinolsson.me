import React from "react";
import settings from "data/settings.json";

interface IMeta {
  title?: string;
  url?: string;
  description?: string;
  thumbnail?: string;
}

/** Page <title> and share tags. React 19 hoists these into <head>. */
export const Meta = ({
  title,
  url,
  description,
  thumbnail
}: IMeta): React.JSX.Element => (
  <React.Fragment>
    {title && <title>{title}</title>}
    {title && <meta property="og:title" content={title} />}
    {description && <meta name="description" content={description} />}
    {description && <meta property="og:description" content={description} />}
    {url && <meta property="og:type" content="website" />}
    {url && <meta property="og:url" content={url} />}
    {thumbnail && <meta name="twitter:card" content="summary_large_image" />}
    <meta
      property="og:image"
      content={thumbnail || settings.socialMedia.image}
    />
  </React.Fragment>
);
