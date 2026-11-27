import React from "react";
import { Thumbnail } from "../Thumbnail/Thumbnail";
import { Button } from "../Button/Button";
import { ArrowForwardIcon } from "../Icons/MaterialIcons";
import { cn } from "util/cn";

export interface IProject {
  title?: string;
  thumbnail?: string;
  type?: string;
  url?: string;
  [x: string]: any;
}

interface IProjectPreview {
  projects: IProject[];
}

export const ProjectPreview = ({
  projects
}: IProjectPreview): React.JSX.Element => {
  const showMore = projects.length > 3;
  return (
    <div className="relative w-full">
      <div className="grid min-h-[300px] snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] grid-cols-[repeat(3,240px)] gap-4 overflow-x-scroll overflow-y-hidden transition-all duration-200 ease-out sm:grid-cols-[repeat(3,1fr)] [&::-webkit-scrollbar]:hidden">
        {projects.slice(0, 3).map(({ thumbnail, type, url, title }, index) => (
          <div
            key={index}
            className={cn(
              "snap-start",
              index === 0 && "pl-4",
              ((projects.length > 3 && index + 1 === 3) ||
                (projects.length <= 3 && index + 1 === projects.length)) &&
                "pr-4"
            )}
          >
            <Thumbnail
              key={index}
              title={title}
              type={type}
              thumbnail={thumbnail}
              url={url + "?homepage=true"}
            />
          </div>
        ))}
      </div>
      {showMore && (
        <Button
          to="/projects"
          endIcon={<ArrowForwardIcon />}
          className="mx-4 mt-4 mb-0"
        >
          See more projects
        </Button>
      )}
    </div>
  );
};
