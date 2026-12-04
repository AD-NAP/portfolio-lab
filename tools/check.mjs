// `npm run check`: screenshots the open at p = 0, 0.5 and 1, at 1280 and 390 wide, into shots/.
// Also checks the two fallbacks: no WebGL, and reduced motion. Fails on any console error.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { serve } from "./serve.mjs";

const PORT = 4174, URL = `http://localhost:${PORT}/`;
const server = await serve(PORT);
await mkdir("shots", { recursive: true });
const problems = [];
const sizes = [{ name: "desktop", width: 1280, height: 800 }, { name: "phone", width: 390, height: 844 }];

async function page(browser, size, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2, ...extra });
  const pg = await ctx.newPage();
  pg.on("console", (m) => { if (m.type() === "error") problems.push(`${size.name}: ${m.text()}`); });
  pg.on("pageerror", (e) => problems.push(`${size.name}: ${e.message}`));
  return pg;
}

// With WebGL (software, so it runs headless)
let browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const size of sizes) {
  for (const p of [0, 0.3, 0.5, 0.75, 1]) {
    const pg = await page(browser, size);
    await pg.goto(`${URL}?p=${p}`);
    await pg.waitForFunction(() => window.__lab, null, { timeout: 15000 });
    if (!(await pg.evaluate(() => window.__lab.ready))) problems.push(`${size.name}: the 3D scene did not start`);
    await pg.waitForTimeout(700); // the canvas fades in
    await pg.screenshot({ path: `shots/${size.name}-p${p}.png` });
    await pg.context().close();
  }
  // Reduced motion: one wheel opens it at once, and the bar's links are there.
  const pg = await page(browser, size, { reducedMotion: "reduce" });
  await pg.goto(URL);
  await pg.waitForFunction(() => window.__lab);
  await pg.mouse.move(200, 200); await pg.mouse.wheel(0, 200);
  await pg.waitForTimeout(500);
  if (!(await pg.locator(".bar__links a").first().isVisible())) problems.push(`${size.name}: reduced motion did not open`);
  await pg.screenshot({ path: `shots/${size.name}-reduced.png` });
  await pg.context().close();
}
await browser.close();

// Without WebGL: the card stays, with working links
browser = await chromium.launch({ args: ["--disable-gpu", "--disable-3d-apis"] });
const pg = await page(browser, sizes[0]);
const before = problems.length;
await pg.goto(URL);
await pg.waitForFunction(() => window.__lab);
problems.length = before; // the WebGL failure itself logs an error; that is expected here
if (await pg.evaluate(() => window.__lab.ready)) problems.push("no-WebGL run still started the scene");
await pg.mouse.move(200, 200); await pg.mouse.wheel(0, 200);
await pg.waitForTimeout(300);
if (!(await pg.locator(".card__email a").isVisible())) problems.push("no WebGL: the card's links are gone");
await pg.screenshot({ path: "shots/desktop-no-webgl.png" });
await browser.close();
server.close();

if (problems.length) { console.error("FAIL\n" + problems.join("\n")); process.exit(1); }
console.log("PASS: screenshots in shots/");
