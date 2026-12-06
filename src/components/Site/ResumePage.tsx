import React from "react";
import { Link } from "react-router";
import { Meta } from "../Meta/Meta";
import { Avatar } from "../Avatar/Avatar";
import {
  education,
  experience,
  intro,
  nextSteps,
  roles,
  skills,
  type MapPlace,
  type Role
} from "data/site";
import { useSetMapScene } from "./siteMap";
import { RAIL_START_ID, RoleProgressBar } from "./RoleRail";
import { useMediaQuery } from "hooks/useMediaQuery";
import { cn } from "util/cn";

// a [gap] still to be written: shown, but quietly
export const isTodo = (text: string): boolean => text.startsWith("[");
export const todo = (text: string): string | undefined =>
  isTodo(text) ? "text-foreground/50 italic" : undefined;

export const linkClass =
  "text-primary underline decoration-primary/40 hover:decoration-inherit";

// The role's logo is as tall as its header text (company, title, dates and any earlier title).
const useTextHeight = () => {
  const ref = React.useRef<HTMLDivElement>(null);
  const [h, setH] = React.useState(56);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, h] as const;
};

const RoleSection = ({ role }: { role: Role }): React.JSX.Element => {
  const [textRef, logoSize] = useTextHeight();
  return (
    <section
      id={role.id}
      data-place={role.place}
      aria-labelledby={`${role.id}-name`}
      className={cn(
        "scroll-mt-24 py-12",
        role.place !== "overview" && "min-h-[55vh]"
      )}
    >
      <div className="grid grid-cols-[auto_1fr] items-start gap-x-5">
        <div style={{ width: logoSize, height: logoSize }}>
          <Avatar src={role.logo} alt={role.company} className="size-full" />
        </div>
        <div ref={textRef}>
          <h3 id={`${role.id}-name`} className="m-0 site-h3 text-foreground">
            {role.company}
          </h3>
          <div className="type-body1 text-foreground/80">{role.title}</div>
          <div className="type-body2 text-foreground/70">
            {role.dates} · {role.location}
          </div>
          {role.before && (
            <div className="type-body2 text-foreground/70">{role.before}</div>
          )}
        </div>
      </div>
      <p
        className={cn(
          "mt-6 mb-4 type-body1 text-foreground",
          todo(role.summary)
        )}
      >
        {role.summary}
      </p>
      {role.story?.map((para, i) => (
        <p
          key={i}
          className={cn("mb-4 type-body1 text-foreground", todo(para))}
        >
          {para}
        </p>
      ))}
      {!!role.bullets.length && (
        <ul className="m-0 pl-5 type-body1 text-foreground [&_li]:mb-2">
          {role.bullets.map((b, i) => (
            <li key={i} className={todo(b)}>
              {b}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/*
 * The home page: the resume. As it scrolls, the section crossing the middle of the window sets
 * where the map is: the intro and everything after the roles show the overview, each workplace
 * flies the map to its building, and the earlier roles (no building) go back to the overview.
 */
export const ResumePage = (): React.JSX.Element => {
  const setScene = useSetMapScene();
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const sections = Array.from(
      root.querySelectorAll<HTMLElement>("[data-place]")
    );
    const crossing = new Set<Element>();
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries)
          if (e.isIntersecting) crossing.add(e.target);
          else crossing.delete(e.target);
        const hit = sections.find(s => crossing.has(s));
        if (hit)
          setScene({ place: hit.dataset.place as MapPlace, tour: false });
      },
      // a line across the middle of the window
      { rootMargin: "-45% 0px -54% 0px" }
    );
    sections.forEach(s => io.observe(s));
    return () => io.disconnect();
  }, [setScene]);

  const earlier = roles.findIndex(r => r.place === "overview");
  // phones have no rail: a slim progress bar under the nav instead
  const phone = !useMediaQuery("(min-width: 1024px)");

  return (
    <div ref={ref}>
      <Meta title="Kevin Olsson" />
      {phone && <RoleProgressBar roles={roles} />}
      <div data-place="overview">
        <div className="pt-24 pb-20">
          <h1 className="mt-0 mb-5 site-h1 text-foreground">{intro.heading}</h1>
          <p className="m-0 site-sub text-foreground/70">{intro.sub}</p>
        </div>
        {/* no divider: room instead, so the intro stands on its own before Experience */}
        <div className="pt-[max(26vh,9rem)]">
          <h2 id={RAIL_START_ID} className="mt-0 mb-3 site-h2 text-foreground">
            {experience.heading}
          </h2>
          <p className="m-0 type-body1 text-foreground">
            {experience.cvBefore}{" "}
            <a href={experience.cvUrl} className={linkClass}>
              {experience.cvLink}
            </a>
          </p>
        </div>
      </div>

      {roles.map((r, i) => (
        <React.Fragment key={r.id}>
          {i === earlier && (
            <h2
              data-place="overview"
              className="mt-12 mb-0 border-t border-border pt-8 site-h2 text-foreground"
            >
              {experience.earlierHeading}
            </h2>
          )}
          <RoleSection role={r} />
        </React.Fragment>
      ))}

      <div data-place="overview" className="border-t border-border pt-16">
        <h2 className="mt-0 mb-6 site-h2 text-foreground">{skills.heading}</h2>
        <ul className="m-0 mb-16 pl-5 type-body1 text-foreground [&_li]:mb-2">
          {skills.groups.map(g => (
            <li key={g.name}>
              <b>{g.name}:</b> {g.items}
            </li>
          ))}
        </ul>
        <h2 className="mt-0 mb-6 site-h2 text-foreground">
          {education.heading}
        </h2>
        {education.entries.map(e => (
          <p key={e.school} className="mt-0 mb-16 type-body1 text-foreground">
            <b>{e.school}</b>
            {e.rest}
          </p>
        ))}
        <p className="m-0 flex gap-6 type-body1">
          <Link to="/projects" className={linkClass}>
            {nextSteps.projects}
          </Link>
          <Link to="/contact" className={linkClass}>
            {nextSteps.contact}
          </Link>
        </p>
      </div>
    </div>
  );
};
