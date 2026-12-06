import React from "react";
import { Meta } from "../Meta/Meta";
import { Avatar } from "../Avatar/Avatar";
import { Flag } from "./Flag";
import { ChipArray } from "../ChipArray/ChipArray";
import { FavoriteBorderIcon } from "../Icons/MaterialIcons";
import {
  education,
  experience,
  intro,
  roles,
  skills,
  type MapPlace,
  type Role
} from "data/site";
import { useSetMapScene } from "./siteMap";
import { RoleProgressBar } from "./RoleRail";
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

/*
 * A role's or a school's header. Desktop: the logo beside the text, as tall as all of it. Phones:
 * a small logo beside the name, then the rest on its own rows underneath at full width (dates and
 * place on separate lines), so nothing gets squeezed into a narrow column.
 */
const EntryHeader = ({
  logo,
  name,
  nameId,
  lines
}: {
  logo: string;
  name: string;
  nameId?: string;
  // desktop rows, and phone rows (more of them, shorter)
  lines: { desktop: React.ReactNode[]; phone: React.ReactNode[] };
}): React.JSX.Element => {
  const desktop = useMediaQuery("(min-width: 1024px)");
  const [textRef, logoSize] = useTextHeight();
  const heading = (
    <h3 id={nameId} className="m-0 min-w-0 site-h3 text-foreground">
      {name}
    </h3>
  );
  if (!desktop)
    return (
      <div>
        <div className="flex items-center gap-3">
          {/* decorative: the name is the heading right beside it */}
          <Avatar src={logo} alt="" className="size-11" />
          {heading}
        </div>
        <div className="mt-2">{lines.phone}</div>
      </div>
    );
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-5">
      <div style={{ width: logoSize, height: logoSize }}>
        <Avatar src={logo} alt="" className="size-full" />
      </div>
      <div ref={textRef} className="min-w-0">
        {heading}
        {lines.desktop}
      </div>
    </div>
  );
};

const RoleSection = ({ role }: { role: Role }): React.JSX.Element => {
  const muted = "type-body2 text-foreground/70";
  const place = (
    <React.Fragment>
      {role.location}
      <Flag place={role.location} />
    </React.Fragment>
  );
  const title = (
    <div key="t" className="type-body1 text-foreground/80">
      {role.title}
    </div>
  );
  const before = role.before && (
    <div key="b" className={muted}>
      {role.before}
    </div>
  );
  return (
    <section
      id={role.id}
      data-place={role.place}
      aria-labelledby={`${role.id}-name`}
      className={cn(
        "scroll-mt-24 py-8 lg:py-12",
        // on desktop a workplace holds the map at its stop while you read; phones have no map
        role.place !== "overview" && "lg:min-h-[55vh]"
      )}
    >
      <EntryHeader
        logo={role.logo}
        name={role.company}
        nameId={`${role.id}-name`}
        lines={{
          desktop: [
            title,
            <div key="d" className={muted}>
              {role.dates} · {place}
            </div>,
            before
          ],
          phone: [
            title,
            <div key="d" className={muted}>
              {role.dates}
            </div>,
            <div key="p" className={muted}>
              {place}
            </div>,
            before
          ]
        }}
      />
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

// A school, like a role: its seal as tall as the header, then the degree and the award.
const EducationEntry = ({
  entry: e
}: {
  entry: (typeof education.entries)[number];
}): React.JSX.Element => {
  const place = (
    <div key="p" className="type-body2 text-foreground/70">
      {e.place}
      <Flag place={e.place} />
    </div>
  );
  return (
    <div className="mb-16">
      <EntryHeader
        logo={e.logo}
        name={e.school}
        lines={{ desktop: [place], phone: [place] }}
      />
      <p className="mt-6 mb-2 type-body1 text-foreground">{e.degree}</p>
      <p className="m-0 type-body1 text-foreground">
        <b>{e.award.label}</b> {e.award.text}{" "}
        <a
          href={e.award.link.href}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
        >
          {e.award.link.text}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </p>
    </div>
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
  // the scroll hint fades out over the first bit of scrolling
  const hintRef = React.useRef<HTMLParagraphElement>(null);
  React.useEffect(() => {
    const fade = () => {
      if (hintRef.current)
        hintRef.current.style.opacity = String(
          Math.max(0, 1 - window.scrollY / 120)
        );
    };
    fade();
    window.addEventListener("scroll", fade, { passive: true });
    return () => window.removeEventListener("scroll", fade);
  }, []);
  // phones have no rail: a slim progress bar under the nav instead
  const phone = !useMediaQuery("(min-width: 1024px)");

  return (
    <div ref={ref}>
      <Meta title="Kevin Olsson" />
      {phone && <RoleProgressBar roles={roles} />}
      <div data-place="overview">
        {/* the first screen: the intro a little above the middle (its center at about 40%),
            the roles below the fold */}
        <section className="relative box-border flex site-screen flex-col justify-center site-lift">
          <div>
            <h1 className="mt-0 mb-5 site-h1 text-foreground">
              {intro.heading}
            </h1>
            <p className="m-0 site-sub text-foreground/70">{intro.sub}</p>
            <p className="mt-6 mb-0 type-body1 text-foreground">
              {experience.cvBefore}{" "}
              <a
                href={experience.cvUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {experience.cvLink}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          </div>
          <p
            ref={hintRef}
            className="absolute inset-x-0 bottom-8 m-0 flex items-center gap-2 type-body2 text-foreground/70 transition-opacity duration-200"
          >
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M3 5l4 4 4-4" />
            </svg>
            {intro.hint}
          </p>
        </section>
        {/* no visible heading: the roles follow the intro; screen readers still get one */}
        <h2 className="sr-only">{experience.heading}</h2>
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
        <div className="mb-16">
          {skills.groups.map(g => (
            <div key={g.name} className="mb-6">
              <div className="mb-2 type-body2 text-foreground">
                <b>{g.name}:</b>
                {g.note && <span className="ml-1">{g.note}</span>}
              </div>
              <ChipArray
                label={g.items.map(i =>
                  i.favorite ? [i.label, <FavoriteBorderIcon />] : i.label
                )}
              />
            </div>
          ))}
        </div>
        <h2 className="mt-0 mb-6 site-h2 text-foreground">
          {education.heading}
        </h2>
        {education.entries.map(e => (
          <EducationEntry key={e.school} entry={e} />
        ))}
      </div>
    </div>
  );
};
