// Marketing screenshots + flyer render. Run: node tests/ui/marketing-shots.mjs
// Requires `npm run dev` (with the flyer demo user in db) and Chrome.
import { mkdirSync, readFileSync } from "node:fs";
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
const HIDE_DEV = "nextjs-portal{display:none!important}";
const clean = async () => {
  await page.addStyleTag({ content: HIDE_DEV });
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
};

try {
  const phone = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true };
  const desk = { width: 1440, height: 900, deviceScaleFactor: 1 };
  await page.setViewport(phone);
  await page.goto(`${BASE}/masuk`, { waitUntil: "networkidle2" });
  await page.type("#email", "flyer@toko.local");
  await page.type("#password", "flyer-demo-123");
  await page.click('form button[type="submit"]');
  await page.waitForFunction(() => !location.pathname.startsWith("/masuk"), { timeout: 20000 });

  await page.goto(`${BASE}/kasir`, { waitUntil: "networkidle2" });
  await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("main button")].filter(
      (b) => /Rp\s?\d/.test(b.textContent ?? "") && !b.disabled,
    );
    buttons.slice(0, 4).forEach((b) => b.click());
  });
  await new Promise((r) => setTimeout(r, 300));
  await clean();
  await page.screenshot({ path: `${OUT}/phone-kasir.png` });

  for (const [route, file] of [
    ["/transaksi", "phone-transaksi"],
    ["/laporan", "phone-laporan"],
  ]) {
    await page.goto(BASE + route, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 300));
    await clean();
    await page.screenshot({ path: `${OUT}/${file}.png` });
  }

  await page.goto(`${BASE}/`, { waitUntil: "networkidle2" });
  await page.setViewport(desk);
  await new Promise((r) => setTimeout(r, 400));
  await clean();
  await page.screenshot({ path: `${OUT}/desk-dashboard.png` });

  // Flyer: 640x960 CSS px at 2x = 1280x1920.
  const flyer = await browser.newPage();
  await flyer.setViewport({ width: 640, height: 960, deviceScaleFactor: 2 });
  await flyer.goto(`file://${process.cwd().replace(/\\/g, "/")}/marketing/flyer.html`, {
    waitUntil: "networkidle0",
  });
  await flyer.evaluate(() => document.fonts.ready);
  const overflow = await flyer.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    sh: document.documentElement.scrollHeight,
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  if (overflow.sw > overflow.w || overflow.sh > overflow.h) {
    throw new Error(`flyer overflow: ${JSON.stringify(overflow)}`);
  }
  await flyer.screenshot({ path: "marketing/flyer-toko-pintar.png" });

  const png = readFileSync("marketing/flyer-toko-pintar.png");
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  console.log(`marketing-shots ok: shots + flyer ${width}x${height}`);
} finally {
  await browser.close();
}
