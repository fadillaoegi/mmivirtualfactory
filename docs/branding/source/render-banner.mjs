// Renders banner.html to PNG at the cover and social sizes.
// Usage: node docs/branding/source/render-banner.mjs [path-to-@playwright/test package.json]
// BROWSER_CHANNEL=chrome uses the installed Chrome instead of the downloaded browser.
// Playwright is not a dependency of this repo; pass any local install (e.g. another project's).
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = process.argv[2] ?? join(here, "package.json");
const { chromium } = createRequire(from)("@playwright/test");

const SIZES = [
  { file: "cover-banner.png", width: 1920, height: 1080 },
  { file: "cover-banner-social.png", width: 1200, height: 630 },
];

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
for (const size of SIZES) {
  const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(here, "banner.html")).href);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0));
  await page.screenshot({ path: join(here, "..", size.file) });
  console.log("wrote", size.file);
  await page.close();
}
await browser.close();
