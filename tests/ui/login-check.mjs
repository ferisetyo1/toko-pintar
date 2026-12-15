// Manual UI check for /masuk (2-panel login). Run: node tests/ui/login-check.mjs
// Requires `npm run dev` on :3000 and Chrome at the default Windows path.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME =
  process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = "marketing/shots";
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();

try {
  const viewports = [
    { name: "desktop", width: 1440, height: 900 },
    { name: "laptop", width: 1024, height: 768 },
    { name: "mobile", width: 390, height: 844 },
    { name: "mobile-sm", width: 320, height: 568 },
  ];

  for (const vp of viewports) {
    await page.setViewport({ ...vp, deviceScaleFactor: vp.width < 500 ? 2 : 1 });
    await page.goto(`${BASE}/masuk`, { waitUntil: "networkidle2" });
    await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });

    const info = await page.evaluate(() => {
      const aside = document.querySelector("aside");
      const h1s = [...document.querySelectorAll("h1")];
      return {
        mains: document.querySelectorAll("main").length,
        h1Count: h1s.length,
        h1Text: h1s[0]?.textContent?.trim(),
        asideVisible: aside ? getComputedStyle(aside).display !== "none" : false,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        cardText: document.querySelector("section")?.textContent?.includes("Masuk ke toko Anda"),
      };
    });
    assert.equal(info.mains, 1, `${vp.name}: one <main>`);
    assert.equal(info.h1Count, 1, `${vp.name}: one <h1>`);
    assert.equal(info.h1Text, "Masuk ke toko Anda", `${vp.name}: h1 text`);
    assert.ok(info.scrollWidth <= info.innerWidth, `${vp.name}: no horizontal scroll (${info.scrollWidth} > ${info.innerWidth})`);
    assert.equal(info.asideVisible, vp.width >= 1024, `${vp.name}: brand panel visibility`);
    assert.ok(info.cardText, `${vp.name}: login card rendered`);

    const box = await page.$eval("form", (el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    assert.ok(box.left >= 0 && box.right <= vp.width, `${vp.name}: form inside viewport width`);

    await page.screenshot({ path: `${OUT}/login-${vp.name}.png` });
  }

  // Toggle sandi + validasi di mobile.
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
  await page.goto(`${BASE}/masuk`, { waitUntil: "networkidle2" });
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
  const toggle = await page.$('button[aria-controls="password"]');
  assert.ok(toggle, "toggle button exists");
  assert.equal(await page.$eval("#password", (el) => el.type), "password");
  await toggle.click();
  assert.equal(await page.$eval("#password", (el) => el.type), "text");
  assert.equal(await page.$eval('button[aria-controls="password"]', (el) => el.getAttribute("aria-pressed")), "true");
  assert.equal(await page.$eval('button[aria-controls="password"]', (el) => el.textContent.trim()), "Sembunyikan");
  await toggle.click();
  assert.equal(await page.$eval("#password", (el) => el.type), "password");

  await page.click('button[type="submit"]');
  const alert = await page.$eval('[role="alert"]', (el) => el.textContent.trim());
  assert.equal(alert, "Email tidak valid.");
  const focused = await page.evaluate(() => document.activeElement?.id);
  assert.equal(focused, "email");

  console.log("login-check ok:", viewports.map((v) => `${v.width}x${v.height}`).join(", "), "+ toggle + validation");
} finally {
  await browser.close();
}
