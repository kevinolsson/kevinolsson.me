/*
 * The site's search and share tags: one place for every page's title, description, canonical URL,
 * Open Graph and Twitter card, and the JSON-LD about Kevin.
 *
 * Used twice:
 * - in the browser, by the Meta component, which writes them into <head> as you move between
 *   pages (one of each tag, never duplicated);
 * - at build time, by scripts/seo/write_route_pages.ts, which writes a copy of index.html per
 *   route with that route's tags already in it, plus sitemap.xml. Social crawlers (LinkedIn,
 *   Slack, X, iMessage...) don't run JavaScript, so this is what they read.
 *
 * Plain data only (no React, no Vite-only imports), so Bun can run it at build time.
 */
import settings from "./settings.json";
import { avatar, intro, roles } from "./site";

// the live site's address (kevinolsson.com redirects here)
export const SITE_URL = "https://www.kevinolsson.com";
export const SITE_NAME = "Kevin Olsson";

export const SOCIAL_IMAGE = {
  // made by scripts/seo/make_social_card.mjs
  path: "/images/social-card.jpg",
  width: 1200,
  height: 630,
  alt: "Kevin Olsson over an isometric map of Stockholm"
};

export interface PageSeo {
  // the page's own name; the site's name is added after it (except on the home page)
  title: string;
  description: string;
  // the path the page lives at, for its canonical URL and og:url
  path: string;
  type?: "website" | "article" | "profile";
  // a picture of its own (site path or full URL); the social card otherwise
  image?: string;
  // pages that shouldn't be in search results (the 404)
  noindex?: boolean;
}

const role = roles[0];

// The pages of the site, by path.
export const SITE_PAGES: PageSeo[] = [
  {
    path: "/",
    title: `${SITE_NAME} · ${role.title}`,
    description: intro.sub,
    type: "profile"
  },
  {
    path: "/projects",
    title: "Projects",
    description:
      "Projects by Kevin Olsson: branding, web design and apps, from Citihub and Prime Cut to Esalin and Puerto."
  },
  {
    path: "/contact",
    title: "Contact",
    description:
      "Get in touch with Kevin Olsson at hi@kevinolsson.com or on LinkedIn."
  },
  {
    path: "/blog",
    title: "Blog",
    description: "Kevin Olsson's blog."
  },
  {
    path: "/lab/stockholm",
    title: "Stockholm career map",
    description:
      "An isometric map of Stockholm that flies between the places Kevin Olsson has worked: ComeOn, Påmind, Handelsbanken and Ubiquiti."
  }
];

export const NOT_FOUND: PageSeo = {
  path: "/404",
  title: "Page not found",
  description: "This page doesn't exist.",
  noindex: true
};

// "/projects/" → "/projects"
export const normalizePath = (pathname: string): string =>
  pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

export const pageSeo = (pathname: string): PageSeo | undefined =>
  SITE_PAGES.find(p => p.path === normalizePath(pathname));

const absolute = (pathOrUrl: string) =>
  /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : SITE_URL + pathOrUrl;

export const fullTitle = (page: PageSeo): string =>
  page.path === "/" || page.title.includes(SITE_NAME)
    ? page.title
    : `${page.title} · ${SITE_NAME}`;

// The JSON-LD about Kevin, on the home page.
export const personJsonLd = (): Record<string, unknown> => ({
  "@context": "https://schema.org",
  "@type": "Person",
  name: SITE_NAME,
  url: SITE_URL + "/",
  image: absolute(avatar),
  jobTitle: role.title,
  worksFor: {
    "@type": "Organization",
    name: role.company,
    url: "https://ui.com/"
  },
  homeLocation: { "@type": "Place", name: role.location },
  alumniOf: { "@type": "CollegeOrUniversity", name: "De La Salle University" },
  sameAs: [settings.socialMedia.linkedIn]
});

export type HeadTag =
  | { kind: "title"; text: string }
  | { kind: "meta"; key: "name" | "property"; id: string; content: string }
  | { kind: "link"; rel: string; href: string }
  | { kind: "jsonld"; json: string };

// Every tag a page needs, in order.
export const headTags = (page: PageSeo): HeadTag[] => {
  const title = fullTitle(page);
  const url = SITE_URL + (page.path === "/" ? "/" : normalizePath(page.path));
  const ownImage = !!page.image;
  const image = absolute(page.image ?? SOCIAL_IMAGE.path);
  const meta = (key: "name" | "property", id: string, content: string) =>
    ({ kind: "meta", key, id, content }) as HeadTag;
  const tags: HeadTag[] = [
    { kind: "title", text: title },
    meta("name", "description", page.description),
    meta("name", "robots", page.noindex ? "noindex" : "index, follow"),
    meta("property", "og:site_name", SITE_NAME),
    meta("property", "og:type", page.type ?? "website"),
    meta("property", "og:title", title),
    meta("property", "og:description", page.description),
    meta("property", "og:image", image),
    meta("property", "og:image:alt", ownImage ? title : SOCIAL_IMAGE.alt),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", title),
    meta("name", "twitter:description", page.description),
    meta("name", "twitter:image", image),
    meta("name", "twitter:image:alt", ownImage ? title : SOCIAL_IMAGE.alt)
  ];
  if (!ownImage)
    tags.push(
      meta("property", "og:image:width", String(SOCIAL_IMAGE.width)),
      meta("property", "og:image:height", String(SOCIAL_IMAGE.height))
    );
  if (!page.noindex) {
    tags.push(meta("property", "og:url", url), {
      kind: "link",
      rel: "canonical",
      href: url
    });
  }
  if (page.path === "/")
    tags.push({ kind: "jsonld", json: JSON.stringify(personJsonLd()) });
  return tags;
};

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// The same tags as static HTML, for the build-time pages.
export const headHtml = (page: PageSeo): string =>
  headTags(page)
    .map(t => {
      if (t.kind === "title") return `<title>${escapeHtml(t.text)}</title>`;
      if (t.kind === "link")
        return `<link rel="${t.rel}" href="${escapeHtml(t.href)}">`;
      if (t.kind === "jsonld")
        return `<script type="application/ld+json">${t.json.replace(/</g, "\\u003c")}</script>`;
      return `<meta ${t.key}="${t.id}" content="${escapeHtml(t.content)}">`;
    })
    .join("\n    ");
