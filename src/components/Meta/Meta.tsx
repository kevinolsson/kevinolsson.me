import React from "react";
import {
  headTags,
  normalizePath,
  pageSeo,
  SITE_NAME,
  type HeadTag,
  type PageSeo
} from "data/seo";

interface IMeta {
  // the page's own name (the site's name is added after it)
  title?: string;
  description?: string;
  // the page's own share picture (a site path or full URL); the social card otherwise
  thumbnail?: string;
  // keep the page out of search results (the 404)
  noindex?: boolean;
  /** @deprecated the canonical URL now comes from the page's path */
  url?: string;
}

// Every tag the site manages in <head>: what one page sets and the next may not.
const MANAGED = [
  'meta[name="description"]',
  'meta[name="robots"]',
  'meta[property^="og:"]',
  'meta[name^="twitter:"]',
  'link[rel="canonical"]',
  'script[type="application/ld+json"]'
].join(",");

const selectorOf = (t: Exclude<HeadTag, { kind: "title" }>) =>
  t.kind === "meta"
    ? `meta[${t.key}="${t.id}"]`
    : t.kind === "link"
      ? `link[rel="${t.rel}"]`
      : 'script[type="application/ld+json"]';

// Write a page's tags into <head>: update the ones there, add the missing, drop the leftovers.
const applyHead = (tags: HeadTag[]) => {
  const keep = new Set<Element>();
  for (const t of tags) {
    if (t.kind === "title") {
      document.title = t.text;
      continue;
    }
    let el = document.head.querySelector(selectorOf(t));
    if (!el) {
      el = document.createElement(
        t.kind === "meta" ? "meta" : t.kind === "link" ? "link" : "script"
      );
      if (t.kind === "meta") el.setAttribute(t.key, t.id);
      if (t.kind === "link") el.setAttribute("rel", t.rel);
      if (t.kind === "jsonld") el.setAttribute("type", "application/ld+json");
      document.head.appendChild(el);
    }
    if (t.kind === "meta") el.setAttribute("content", t.content);
    if (t.kind === "link") el.setAttribute("href", t.href);
    if (t.kind === "jsonld") el.textContent = t.json;
    keep.add(el);
  }
  document.head.querySelectorAll(MANAGED).forEach(el => {
    if (!keep.has(el)) el.remove();
  });
};

/**
 * The page's title and its search and share tags. The site's own pages (resume, projects,
 * contact, blog, the map) take theirs from data/seo.ts; other pages (blog posts, the 404) pass
 * their own. The same tags are written into each route's HTML at build time, for crawlers that
 * don't run JavaScript (scripts/seo/write_route_pages.ts).
 */
export const Meta = ({
  title,
  description,
  thumbnail,
  noindex
}: IMeta): null => {
  React.useEffect(() => {
    const path = normalizePath(window.location.pathname);
    const known = pageSeo(path);
    const page: PageSeo = known
      ? { ...known, noindex: noindex || known.noindex }
      : {
          path,
          title: title ?? SITE_NAME,
          description: description ?? pageSeo("/")!.description,
          image: thumbnail,
          type: path.startsWith("/blog/") ? "article" : "website",
          noindex
        };
    applyHead(headTags(page));
  }, [title, description, thumbnail, noindex]);
  return null;
};
