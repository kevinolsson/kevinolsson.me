import React from "react";
import { Thumbnail, IThumbnail } from "../Thumbnail/Thumbnail";

interface IThumbnailGrid {
  thumbnails: IThumbnail[];
}

export const ThumbnailGrid = ({
  thumbnails
}: IThumbnailGrid): React.JSX.Element | null =>
  !!thumbnails.length ? (
    <div>
      <div className="grid grid-cols-[1fr] gap-1 sm:grid-cols-[repeat(2,1fr)] md:grid-cols-[repeat(3,1fr)]">
        {thumbnails.map(
          ({ type, thumbnail, url, title }: IThumbnail, index) => (
            <div key={index} className="mb-18 inline-block">
              <Thumbnail
                title={title}
                type={type}
                thumbnail={thumbnail}
                url={url}
              />
            </div>
          )
        )}
      </div>
    </div>
  ) : null;
