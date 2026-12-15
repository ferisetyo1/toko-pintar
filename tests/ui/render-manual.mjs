// Render docs/manual/toko-pintar-manual.html -> docs/manual/toko-pintar-manual.pdf
// Run: node tests/ui/render-manual.mjs
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import puppeteer from "puppeteer-core";

const CHROME =
  process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = resolve("docs/manual");
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--allow-file-access-from-files"] });
try {
  const page = await browser.newPage();
  await page.goto(`file://${resolve("docs/manual/toko-pintar-manual.html").replace(/\\/g, "/")}`, {
    waitUntil: "networkidle0",
  });
  await page.evaluate(() => document.fonts.ready);
  const imgs = await page.$$eval("img", (els) =>
    els.map((e) => ({ src: e.getAttribute("src"), ok: e.complete && e.naturalWidth > 0 })),
  );
  const broken = imgs.filter((i) => !i.ok);
  if (broken.length) throw new Error(`broken images: ${broken.map((b) => b.src).join(", ")}`);
  const pages = await page.$$eval("section.page", (els) => els.length);
  const over = await page.$$eval("section.page", (els) =>
    els
      .map((el, i) => {
        const base = el.getBoundingClientRect().bottom;
        const worst = Math.max(
          ...[...el.querySelectorAll("*")]
            .filter((c) => !c.closest(".cover-blob, .cover-blob2"))
            .map((c) => c.getBoundingClientRect().bottom - base),
        );
        return { i: i + 1, worst: Math.round(worst * 10) / 10 };
      })
      .filter((p) => p.worst > 1),
  );
  if (over.length) throw new Error(`page overflow: ${JSON.stringify(over)}`);
  await page.pdf({
    path: `${OUT}/toko-pintar-manual.pdf`,
    width: "210mm",
    height: "297mm",
    printBackground: true,
    preferCSSPageSize: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  console.log(`render-manual ok: ${pages} pages, ${imgs.length} images`);
} finally {
  await browser.close();
}
