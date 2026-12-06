/*
 * Render the Stockholm map's overview and save it as the blurred loading poster, by day and at
 * night (the map's dark-mode look): public/stockholm/overview-preview.webp and
 * overview-preview-night.webp (see src/components/StockholmMap/MapPoster.tsx).
 * Re-run it whenever the map changes.
 *
 * Usage: node scripts/stockholm/make_preview.mjs [origin]   (default http://localhost:3000)
 *   Needs the site running (bun run dev, or a build with vite preview), Playwright with a
 *   Chromium (resolved from this repo or from the current folder; CHROMIUM=/path overrides the
 *   browser), and ImageMagick's `magick` for the webp.
 *
 * The camera is orthographic with a fixed height, so the picture is taken wide (3:1) and the page
 * shows it full height, centered: every screen width then lines up with it.
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const origin = process.argv[2] ?? "http://localhost:3000";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const outs = {
  day: path.join(root, "public/stockholm/overview-preview.webp"),
  night: path.join(root, "public/stockholm/overview-preview-night.webp")
};
const WIDTH = 2400;
const HEIGHT = 800;
const OUT_WIDTH = 1000;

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
for (const [mode, out] of Object.entries(outs)) {
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1
  });
  // the map follows the page's theme: dark mode is night
  await page.addInitScript(
    t => window.localStorage.setItem("theme", t),
    mode === "night" ? "dark" : "light"
  );
  await page.goto(origin + "/lab/stockholm", { waitUntil: "load" });
  await page.waitForSelector("canvas", { timeout: 120000 });
  // the poster gone, then a few seconds for the city to settle
  await page.waitForFunction(
    () => !document.querySelector(".sm-poster"),
    null,
    {
      timeout: 120000
    }
  );
  await page.waitForTimeout(4000);
  // just the map: no Tweak panel, timeline or labels
  await page.addStyleTag({
    content:
      ".sm-timeline, .sm-labels { visibility: hidden !important; } [class*='leva-'] { display: none !important; }"
  });
  await page.evaluate(() =>
    [...document.querySelectorAll("div")]
      .filter(
        d =>
          getComputedStyle(d).position === "fixed" &&
          d.textContent.includes("Tweak") &&
          !d.querySelector("canvas")
      )
      .forEach(d => (d.style.visibility = "hidden"))
  );
  await page.waitForTimeout(500);
  const png = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "sm-preview-")),
    "overview.png"
  );
  await page.screenshot({ path: png });
  await page.close();
  execFileSync("magick", [
    png,
    "-resize",
    `${OUT_WIDTH}x`,
    "-quality",
    "58",
    "-define",
    "webp:method=6",
    out
  ]);
  console.log(
    `wrote ${path.relative(root, out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`
  );
}
await browser.close();
