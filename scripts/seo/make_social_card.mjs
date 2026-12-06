/*
 * Make the social card: the image LinkedIn, Slack, X, iMessage and friends show when someone shares
 * a link to the site. 1200×630: the Stockholm map's overview with Kevin's face, name and intro line
 * (from src/data/site.ts) over a soft dark fade, in the site's font (Open Sans). Saved as
 * public/images/social-card.jpg, which index.html and the per-route pages point og:image at.
 * Re-run it when the map or the intro changes.
 *
 * Usage: node scripts/seo/make_social_card.mjs [origin]   (default http://localhost:3000)
 *   Needs the site running (bun run dev, or a build with vite preview), Playwright with a
 *   Chromium (CHROMIUM=/path overrides the browser) and Open Sans installed for the text.
 */
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const origin = process.argv[2] ?? "http://localhost:3000";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const out = path.join(root, "public/images/social-card.jpg");
const W = 1200;
const H = 630;

// the intro line, straight from the site's copy
const site = fs.readFileSync(path.join(root, "src/data/site.ts"), "utf8");
const pick = key => site.match(new RegExp(`${key}:\\s*\\n?\\s*"([^"]+)"`))?.[1];
const name = "Kevin Olsson";
const line = pick("sub");
if (!line) throw new Error("Couldn't find intro.sub in src/data/site.ts");
const face = fs.readFileSync(
  path.join(root, "public/images/uploads/avatar.jpg")
);

// Playwright from this repo, or from wherever this is run
const load = async () => {
  for (const from of [
    import.meta.url,
    pathToFileURL(process.cwd() + "/").href
  ]) {
    try {
      const req = createRequire(from);
      return await import(pathToFileURL(req.resolve("@playwright/test")).href);
    } catch {
      /* try the next place */
    }
  }
  throw new Error(
    "Playwright not found: run this from a folder that has @playwright/test installed"
  );
};
const pw = await load();
const chromium = pw.chromium ?? pw.default?.chromium;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium-browser",
  args: ["--use-gl=angle", "--use-angle=gl-egl", "--ignore-gpu-blocklist"]
});

// 1. the map's overview, at twice the size for a crisp downscale, with no controls on it
const shot = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 2
});
await shot.goto(origin + "/lab/stockholm", { waitUntil: "load" });
await shot.waitForSelector("canvas", { timeout: 120000 });
await shot.waitForFunction(() => !document.querySelector(".sm-poster"), null, {
  timeout: 120000
});
await shot.waitForTimeout(5000);
await shot.addStyleTag({
  content:
    ".sm-timeline, .sm-labels { visibility: hidden !important; } [class*='leva-'] { display: none !important; }"
});
await shot.evaluate(() =>
  [...document.querySelectorAll("div")]
    .filter(
      d =>
        getComputedStyle(d).position === "fixed" &&
        d.textContent.includes("Tweak") &&
        !d.querySelector("canvas")
    )
    .forEach(d => (d.style.visibility = "hidden"))
);
await shot.waitForTimeout(500);
const map = await shot.screenshot({ type: "png" });
await shot.close();

// 2. the card: the map, a fade from the bottom left, the face, the name and the intro line
const card = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1
});
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
await card.setContent(`<!doctype html><html><head><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: ${W}px; height: ${H}px; overflow: hidden; font-family: "Open Sans", sans-serif; }
  .map { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .fade { position: absolute; inset: 0;
    background: linear-gradient(to top, rgb(0 0 0 / 0.72) 0%, rgb(0 0 0 / 0.38) 42%, rgb(0 0 0 / 0) 70%); }
  .text { position: absolute; left: 72px; right: 72px; bottom: 64px; color: #fff;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.45), 0 2px 16px rgb(0 0 0 / 0.35); }
  .who { display: flex; align-items: center; gap: 24px; }
  .face { width: 104px; height: 104px; border-radius: 50%; border: 4px solid #fff; object-fit: cover;
    box-shadow: 0 2px 16px rgb(0 0 0 / 0.25); }
  .name { font-size: 64px; font-weight: 700; letter-spacing: -1.5px; line-height: 1.05; }
  .line { margin-top: 24px; max-width: 900px; font-size: 30px; font-weight: 400; line-height: 1.35; }
</style></head><body>
  <img class="map" src="data:image/png;base64,${map.toString("base64")}">
  <div class="fade"></div>
  <div class="text">
    <div class="who">
      <img class="face" src="data:image/jpeg;base64,${face.toString("base64")}">
      <div class="name">${esc(name)}</div>
    </div>
    <div class="line">${esc(line)}</div>
  </div>
</body></html>`);
await card.evaluate(() => document.fonts.ready);
await card.waitForTimeout(300);
await card.screenshot({ path: out, type: "jpeg", quality: 86 });
await browser.close();
console.log("wrote", path.relative(root, out), fs.statSync(out).size, "bytes");
