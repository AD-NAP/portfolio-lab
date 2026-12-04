// `npm run check`: screenshots into shots/, at 1280 and 390 wide.
//   - the open, frozen at p = 0, 0.5 and 1
//   - the scroll: the deck shrinking, layers in flight, layers landed, the last section
//   - the landing swap: a band just before and just after its layer lands must be the same colour
//   - the set pieces: each at the start, middle and end of its scrub
//   - the fallbacks: no WebGL, and reduced motion, must still scroll with every section readable
// Fails on any console error. Screenshots cannot show scroll smoothness: try that by hand, on a phone too.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { serve } from "./serve.mjs";

const PORT = 4174, URL = `http://localhost:${PORT}/`;
const GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const server = await serve(PORT);
await mkdir("shots", { recursive: true });
const problems = [];
const sizes = [{ name: "desktop", width: 1280, height: 800 }, { name: "phone", width: 390, height: 844 }];

async function open(browser, size, url, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 2, ...extra });
  const pg = await ctx.newPage();
  pg.on("console", (m) => { if (m.type() === "error") problems.push(`${size.name}: ${m.text()}`); });
  pg.on("pageerror", (e) => problems.push(`${size.name}: ${e.message}`));
  await pg.goto(url);
  await pg.waitForFunction(() => window.__lab, null, { timeout: 15000 });
  await pg.waitForTimeout(700); // the canvas fades in
  return pg;
}
const frames = (pg) => pg.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
async function scrollTo(pg, y) {
  await pg.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), y);
  await frames(pg);
}
// The mean colour of a small patch of the screen, as [r, g, b].
async function patch(pg, x, y) {
  const png = (await pg.screenshot({ clip: { x, y, width: 60, height: 12 } })).toString("base64");
  return pg.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext("2d");
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
    return sum.map((v) => v / (d.length / 4));
  }, png);
}

// ---------- with WebGL (software, so it runs headless) ----------
let browser = await chromium.launch({ args: GL });
for (const size of sizes) {
  for (const p of [0, 0.5]) {
    const pg = await open(browser, size, `${URL}?p=${p}`);
    if (!(await pg.evaluate(() => window.__lab.ready))) problems.push(`${size.name}: the 3D scene did not start`);
    await pg.screenshot({ path: `shots/${size.name}-open-${p}.png` });
    await pg.context().close();
  }

  // Open, then scroll. Each layer's landing spot: its page top, and the scroll position where it has just landed.
  const pg = await open(browser, size, `${URL}?p=1`);
  const spots = await pg.evaluate(() => window.__lab.spots());
  if (spots.length !== 6) problems.push(`${size.name}: expected 6 landing spots, found ${spots.length}`);
  const H = size.height;
  const stops = {
    "1-open": 0,
    "2-deck-shrinking": H * 0.3,
    "3-about-in-flight": Math.max(0, spots[0].landY - H * 0.25),
    "4-about-landed": spots[0].landY + 4,
    "5-experience-in-flight": spots[1].landY - H * 0.25,
    "6-experience-landed": spots[1].landY + 4,
    "7-projects": spots[2].landY + H * 0.3,
    "8-end": 1e6,
  };
  for (const [name, y] of Object.entries(stops)) {
    await scrollTo(pg, y);
    await pg.screenshot({ path: `shots/${size.name}-scroll-${name}.png` });
  }

  // The swap: 3 px before a band's layer lands (the layer covers it) and 3 px after (the band itself shows).
  for (const i of [1, 3, 5]) {
    const s = spots[i];
    await scrollTo(pg, s.landY - 3);
    const before = await patch(pg, s.x + 12, s.top - (s.landY - 3) + s.h - 16);
    await scrollTo(pg, s.landY + 3);
    const after = await patch(pg, s.x + 12, s.top - (s.landY + 3) + s.h - 16);
    const off = Math.max(...before.map((v, k) => Math.abs(v - after[k])));
    console.log(`${size.name}: band ${i} before [${before.map((v) => v.toFixed(1))}] after [${after.map((v) => v.toFixed(1))}]`);
    if (off > 3) problems.push(`${size.name}: band ${i} changes colour when its layer lands (off by ${off.toFixed(1)})`);
  }

  // The set pieces: each one at the start, the middle and the end of its scrub.
  const shows = await pg.evaluate(() => window.__lab.shows());
  if (shows.length !== 3) problems.push(`${size.name}: expected 3 set pieces, found ${shows.length}`);
  const maxY = await pg.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (const sh of shows) {
    if (sh.top - H * 0.32 > maxY) problems.push(`${size.name}: the ${sh.name} piece cannot reach the end of its scrub`);
    for (const q of [0.3, 0.65, 1]) {
      await scrollTo(pg, sh.top - H * (0.92 - 0.6 * q));
      await pg.locator(`.piece[data-piece="${sh.name}"] .piece__view`).screenshot({ path: `shots/${size.name}-piece-${sh.name}-${q}.png` });
    }
  }
  await pg.context().close();

  // Reduced motion: one wheel opens it at once, the page scrolls, and the last section is readable.
  const calm = await open(browser, size, URL, { reducedMotion: "reduce" });
  await calm.mouse.move(200, 200); await calm.mouse.wheel(0, 200);
  await calm.waitForTimeout(500);
  if (!(await calm.locator(".bar__links a").first().isVisible())) problems.push(`${size.name}: reduced motion did not open`);
  await calm.locator("#contact").scrollIntoViewIfNeeded();
  if (!(await calm.locator(".contact__email").isVisible())) problems.push(`${size.name}: reduced motion cannot reach Contact`);
  await calm.screenshot({ path: `shots/${size.name}-reduced-end.png` });
  await calm.locator('.piece[data-piece="heat"]').scrollIntoViewIfNeeded();
  await frames(calm);
  await calm.locator('.piece[data-piece="heat"] .piece__view').screenshot({ path: `shots/${size.name}-reduced-piece.png` });
  await calm.context().close();
}
await browser.close();

// ---------- without WebGL: a plain card, then plain sections ----------
browser = await chromium.launch({ args: ["--disable-gpu", "--disable-3d-apis"] });
for (const size of sizes) {
  const before = problems.length;
  const pg = await open(browser, size, URL);
  problems.length = before; // the WebGL failure itself logs an error; that is expected here
  if (await pg.evaluate(() => window.__lab.ready)) problems.push("no-WebGL run still started the scene");
  if (!(await pg.locator(".card__email a").isVisible())) problems.push(`${size.name}: no WebGL: the card's links are gone`);
  await pg.screenshot({ path: `shots/${size.name}-no-webgl-card.png` });
  await pg.locator("#experience").scrollIntoViewIfNeeded();
  await pg.waitForTimeout(600);
  if (!(await pg.locator("#experience-title").isVisible())) problems.push(`${size.name}: no WebGL: cannot reach Experience`);
  if (!(await pg.locator(".piece__fallback .chart").first().isVisible())) problems.push(`${size.name}: no WebGL: the flat charts are missing`);
  await pg.screenshot({ path: `shots/${size.name}-no-webgl-section.png` });
  await pg.context().close();
}
await browser.close();
server.close();

if (problems.length) { console.error("FAIL\n" + problems.join("\n")); process.exit(1); }
console.log("PASS: screenshots in shots/");
