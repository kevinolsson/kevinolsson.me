import React from "react";
import { Link } from "react-router";
import { Meta } from "../Meta/Meta";
import { projects, projectsCopy, type Project } from "data/site";
import { todo } from "./ResumePage";
import { useMapScene } from "./siteMap";
import { cn } from "util/cn";

// a small "opens elsewhere" arrow
export const ExternalIcon = (): React.JSX.Element => (
  <svg
    aria-hidden="true"
    width="12"
    height="12"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    className="shrink-0"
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
      <span className="flex items-center gap-1.5 font-sans text-md font-bold text-foreground">
        {p.name}
        {p.external && <ExternalIcon />}
      </span>
      {p.caption && (
        <span
          className={cn(
            "block truncate type-body2 text-foreground/70",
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
      aria-label={`${p.name}, ${projectsCopy.external}`}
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
  useMapScene("overview", true);
  return (
    <React.Fragment>
      <Meta title={projectsCopy.heading} />
      <h1 className="mt-4 mb-8 font-sans text-sm font-bold text-foreground/70">
        {projectsCopy.heading}
      </h1>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-10 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map(p => (
          <li key={p.slug}>
            <Card project={p} />
          </li>
        ))}
      </ul>
    </React.Fragment>
  );
};
