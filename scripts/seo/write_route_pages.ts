/*
 * After `vite build`: give every route its own HTML with its search and share tags already in it,
 * and write sitemap.xml.
 *
 * The site is a single-page app: Netlify serves build/index.html for every path, and the tags for
 * each page are set by JavaScript (components/Meta). Search engines run that JavaScript, but social
 * crawlers (LinkedIn, Slack, X, iMessage, Discord, Facebook) don't: they only read the HTML. So for
 * each route this writes build/<route>/index.html, a copy of index.html with that route's tags
 * (from src/data/seo.ts) between the <!-- seo:start --> and <!-- seo:end --> markers. Netlify
 * serves those files before falling back to index.html (public/_redirects), and the app starts the
 * same way from any of them.
 *
 * Usage: bun scripts/seo/write_route_pages.ts [buildDir]   (default build; run by `bun run build`)
 */
import fs from "node:fs";
import path from "node:path";
import {
  headHtml,
  normalizePath,
  SITE_PAGES,
  SITE_URL,
  type PageSeo
} from "../../src/data/seo";

const root = path.resolve(import.meta.dir, "../..");
const buildDir = path.resolve(root, process.argv[2] ?? "build");
const START = "<!-- seo:start -->";
const END = "<!-- seo:end -->";

// The blog posts, from src/mdx/index.ts: its `data` list, minus the MDX components it imports.
const blogPosts = (): PageSeo[] => {
  const src = fs.readFileSync(path.join(root, "src/mdx/index.ts"), "utf8");
  const from = src.indexOf("export const data");
  const open = src.indexOf("[", src.indexOf("=", from));
  const close = src.lastIndexOf("];");
  const list = src
    .slice(open, close + 1)
    .replace(/^\s*component:.*$/gm, "")
    .replace(/,(\s*[}\]])/g, "$1");
  const data = new Function(`return ${list};`)() as {
    title: string;
    subtitle?: string;
    type: string;
    url: string;
    isExternal: boolean;
    thumbnail?: string;
  }[];
  return data
    .filter(d => d.type === "blog" && !d.isExternal)
    .map(d => ({
      path: `/blog/${d.url}`,
      title: d.title,
      description: d.subtitle ?? d.title,
      image: d.thumbnail,
      type: "article" as const
    }));
};

const template = fs.readFileSync(path.join(buildDir, "index.html"), "utf8");
const at = template.indexOf(START);
const end = template.indexOf(END);
if (at < 0 || end < at)
  throw new Error(`index.html has no ${START} … ${END} block to fill`);

const pageHtml = (page: PageSeo) =>
  template.slice(0, at + START.length) +
  "\n    " +
  headHtml(page) +
  "\n    " +
  template.slice(end);

const pages = [...SITE_PAGES, ...blogPosts()];
// Each route as both <route>/index.html and <route>.html, so the host serves its tags at /route
// whichever way it maps a path to a file, without a trailing-slash redirect.
for (const page of pages) {
  const at = normalizePath(page.path);
  const html = pageHtml(page);
  const dir = path.join(buildDir, at);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  if (at !== "/") fs.writeFileSync(path.join(buildDir, `${at}.html`), html);
}

const urls = pages
  .filter(p => !p.noindex)
  .map(
    p =>
      `  <url><loc>${SITE_URL}${p.path === "/" ? "/" : normalizePath(p.path)}</loc></url>`
  );
fs.writeFileSync(
  path.join(buildDir, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`
);
process.stdout.write(
  `seo: ${pages.length} route pages and sitemap.xml (${urls.length} URLs) in ${path.relative(root, buildDir) || "."}\n`
);
