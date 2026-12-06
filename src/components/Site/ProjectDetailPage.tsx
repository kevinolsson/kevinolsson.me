import React from "react";
import { Link, useParams } from "react-router";
import { Meta } from "../Meta/Meta";
import { ErrorMessage } from "../ErrorMessage/ErrorMessage";
import { projectBySlug, projects, projectsCopy } from "data/site";
import { useMapScene } from "./siteMap";
import { linkClass, todo } from "./ResumePage";
import { cn } from "util/cn";

const Arrow = ({ back = false }: { back?: boolean }): React.JSX.Element => (
  <svg
    aria-hidden="true"
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
  >
    <path d={back ? "M12 7H2M6 3L2 7l4 4" : "M2 7h10M8 3l4 4-4 4"} />
  </svg>
);

const Image = ({ src }: { src?: string }): React.JSX.Element =>
  src ? (
    <img src={src} alt="" className="mb-12 block w-full rounded-[4px]" />
  ) : (
    <div
      aria-hidden="true"
      className="mb-12 aspect-[16/9] rounded-[4px] bg-grey-200"
    />
  );

const Section = ({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <section className="mb-12">
    <h2 className="mt-0 mb-4 type-h4 text-foreground">{title}</h2>
    {children}
  </section>
);

/*
 * A project's own page (CLVR Benefits, Draft Dota): back link, title and one line, the hero, a
 * row of facts, then the story. Sections that aren't written yet are left out; a [gap] shows.
 * The map keeps its slow tour, since these aren't workplaces.
 */
export const ProjectDetailPage = (): React.JSX.Element => {
  useMapScene("overview", true);
  const { slug } = useParams();
  const project = projectBySlug(slug);
  if (!project?.story) return <ErrorMessage code={404} />;
  const { story: s } = project;
  const own = projects.filter(p => p.story);
  const next = own[(own.indexOf(project) + 1) % own.length];
  const c = projectsCopy;
  const facts: [string, React.ReactNode, string][] = [
    [c.facts.role, s.facts.role, s.facts.role],
    [c.facts.timeframe, s.facts.timeframe, s.facts.timeframe],
    [c.facts.team, s.facts.team, s.facts.team],
    [c.facts.platform, s.facts.platform, s.facts.platform]
  ];
  if (s.facts.live)
    facts.push([
      c.facts.live,
      <a
        href={s.facts.live.url}
        target="_blank"
        rel="noopener noreferrer"
        className={linkClass}
      >
        {s.facts.live.label}
      </a>,
      ""
    ]);

  return (
    <article>
      <Meta title={project.name} />
      <Link
        to="/projects"
        className="mt-2 inline-flex items-center gap-2 type-body2 text-foreground no-underline hover:text-menu-active"
      >
        <Arrow back />
        {c.back}
      </Link>
      <h1 className="mt-8 mb-3 type-h1 text-foreground">{project.name}</h1>
      <p
        className={cn("mt-0 mb-10 type-body1 text-foreground", todo(s.summary))}
      >
        {s.summary}
      </p>
      <Image src={s.hero} />
      <dl className="m-0 mb-14 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border py-5 md:grid-cols-5">
        {facts.map(([label, value, text]) => (
          <div key={label}>
            <dt className="type-body2 text-foreground/70">{label}</dt>
            <dd className={cn("m-0 type-body2 text-foreground", todo(text))}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {s.context && (
        <Section title={c.sections.context}>
          <p className={cn("m-0 type-body1 text-foreground", todo(s.context))}>
            {s.context}
          </p>
        </Section>
      )}
      {!!s.did.length && (
        <Section title={c.sections.did}>
          <ul className="m-0 pl-5 type-body1 text-foreground [&_li]:mb-2">
            {s.did.map((d, i) => (
              <li key={i} className={todo(d)}>
                {d}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!!s.decisions.length && (
        <Section title={c.sections.decisions}>
          {s.decisions.map((d, i) => (
            <div key={i} className="mb-6">
              <h3 className="mt-0 mb-1 font-sans text-md font-bold text-foreground">
                {d.title}
              </h3>
              <p className={cn("m-0 type-body1 text-foreground", todo(d.body))}>
                {d.body}
              </p>
            </div>
          ))}
        </Section>
      )}
      {s.result && (
        <Section title={c.sections.result}>
          <p className={cn("m-0 type-body1 text-foreground", todo(s.result))}>
            {s.result}
          </p>
        </Section>
      )}
      {next && next !== project && (
        <Link
          to={`/projects/${next.slug}`}
          className="mt-8 flex flex-col gap-1 border-t border-border pt-8 no-underline"
        >
          <span className="type-body2 text-foreground/70">{c.next}</span>
          <span className="flex items-center gap-2 font-sans text-xl font-bold text-foreground">
            {next.name}
            <Arrow />
          </span>
        </Link>
      )}
    </article>
  );
};
