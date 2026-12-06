import React from "react";
import { Link } from "react-router";
import { Meta } from "../Meta/Meta";
import { projects, projectsCopy, type Project } from "data/site";
import { todo } from "./ResumePage";
import { useMapScene } from "./siteMap";
import { cn } from "util/cn";

// a small "opens elsewhere" arrow; inline, so it stays right after the last word of a title
export const ExternalIcon = ({
  className
}: {
  className?: string;
}): React.JSX.Element => (
  <svg
    aria-hidden="true"
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    className={cn("inline-block shrink-0", className)}
  >
    <path d="M5 2H2v8h8V7M7 2h3v3M10 2L5.5 6.5" />
  </svg>
);

const Card = ({ project: p }: { project: Project }): React.JSX.Element => {
  const body = (
    <React.Fragment>
      {p.thumbnail ? (
        <span
          aria-hidden="true"
          className="mb-3 block aspect-[4/3] rounded-[4px] bg-grey-200 bg-cover bg-top transition-opacity group-hover:opacity-90"
          style={{ backgroundImage: `url(${p.thumbnail})` }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="mb-3 flex aspect-[4/3] items-center justify-center rounded-[4px] bg-grey-200 type-body2 text-grey-700"
        >
          {projectsCopy.missingThumbnail}
        </span>
      )}
      {/* the icon rides on the title's last word (a no-break space), so it never strands */}
      <span className="block font-sans text-md font-bold text-foreground">
        {p.name}
        {p.external && (
          <React.Fragment>
            {"\u00a0"}
            <ExternalIcon className="align-[-1px]" />
          </React.Fragment>
        )}
      </span>
      {p.caption && (
        <span
          className={cn(
            "line-clamp-2 type-body2 text-foreground/70",
            todo(p.caption)
          )}
        >
          {p.caption}
        </span>
      )}
    </React.Fragment>
  );
  const className = "group block no-underline";
  return p.external ? (
    <a
      href={p.external}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${p.name}, ${p.externalLabel ?? projectsCopy.external}`}
      className={className}
    >
      {body}
    </a>
  ) : (
    <Link to={`/projects/${p.slug}`} className={className}>
      {body}
    </Link>
  );
};

/** Straight into a grid: the two projects with their own page first, then the rest on Behance. */
export const ProjectsPage = (): React.JSX.Element => {
  // the map rests on the overview here (with its slow drift), no tour
  useMapScene("overview");
  return (
    <React.Fragment>
      <Meta title={projectsCopy.heading} />
      {/* no visible heading: the grid speaks for itself; the h1 stays for screen readers */}
      <h1 className="sr-only">{projectsCopy.heading}</h1>
      {/* columns follow the space the page has (a container query), not the window */}
      <div className="@container mt-8 mb-16">
        <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-10 p-0 @sm:grid-cols-2 @2xl:grid-cols-3 @5xl:grid-cols-4">
          {projects.map(p => (
            <li key={p.slug}>
              <Card project={p} />
            </li>
          ))}
        </ul>
      </div>
    </React.Fragment>
  );
};
