// E2E demo recorder: login -> dashboard -> kasir -> payment sheet -> laporan.
// Output: marketing/e2e-demo.mp4 + marketing/e2e-demo.gif (via ffmpeg).
// Run: node tests/ui/e2e-demo.mjs  (needs `npm run dev`, Chrome, ffmpeg on PATH)
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CHROME =
  process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EMAIL = process.env.E2E_EMAIL ?? "pemilik.uji@toko.local";
const PASSWORD = process.env.E2E_PASSWORD ?? "PemilikUji#2026";
const FPS = 12;
const FRAMES = "C:\\Users\\feris\\AppData\\Local\\Temp\\opencode\\e2e-frames";
const OUT = "marketing";

rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  protocolTimeout: 20000,
  args: ["--no-sandbox", "--hide-scrollbars"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

await page.evaluateOnNewDocument(() => {
  const boot = () => {
    const style = document.createElement("style");
    style.textContent =
      "nextjs-portal{display:none!important}html{scroll-behavior:smooth}" +
      ".e2e-cursor{position:fixed;z-index:2147483647;left:-40px;top:-40px;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(79,70,229,.92);border:2.5px solid #fff;box-shadow:0 2px 10px rgba(17,24,39,.45);pointer-events:none;transition:left .28s cubic-bezier(.2,.7,.3,1),top .28s cubic-bezier(.2,.7,.3,1),transform .1s ease}" +
      ".e2e-cursor.down{transform:scale(.72)}" +
      ".e2e-cap{position:fixed;z-index:2147483646;left:18px;bottom:18px;padding:8px 14px 8px 10px;border-radius:999px;background:rgba(17,24,39,.88);color:#fff;font:600 13px/1.2 'Segoe UI',system-ui,sans-serif;letter-spacing:.01em;display:flex;align-items:center;gap:8px;box-shadow:0 6px 18px rgba(17,24,39,.28);pointer-events:none}" +
      ".e2e-cap b{display:inline-flex;width:20px;height:20px;border-radius:50%;background:#4f46e5;align-items:center;justify-content:center;font-size:11px}" +
      ".e2e-cap span{transition:opacity .2s}";
    document.head.appendChild(style);
    const cur = document.createElement("div");
    cur.className = "e2e-cursor";
    document.body.appendChild(cur);
    const cap = document.createElement("div");
    cap.className = "e2e-cap";
    cap.innerHTML = "<b>1</b><span>Login dua panel</span>";
    document.body.appendChild(cap);
    window.__cursorTo = (x, y, down) => {
      cur.style.left = `${x}px`;
      cur.style.top = `${y}px`;
      cur.classList.toggle("down", Boolean(down));
    };
    window.__caption = (n, text) => {
      cap.querySelector("b").textContent = String(n);
      cap.querySelector("span").textContent = text;
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
});

let frames = 0;
let recording = false;
let recPromise = null;
let shotError = null;
const t0 = Date.now();
const log = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

async function recordLoop() {
  const start = Date.now();
  let local = 0;
  while (recording) {
    try {
      const buf = await page.screenshot({ type: "jpeg", quality: 82 });
      writeFileSync(`${FRAMES}/frame-${String(frames).padStart(5, "0")}.jpg`, buf);
      frames++;
      local++;
    } catch (e) {
      shotError = e;
    }
    const wait = start + local * (1000 / FPS) - Date.now();
    if (wait > 0) await sleep(wait);
  }
}

function startRec() {
  if (recPromise) return;
  recording = true;
  recPromise = recordLoop().finally(() => { recPromise = null; });
}

async function pauseRec() {
  recording = false;
  if (recPromise) await recPromise;
}

const cursorTo = (x, y, down = false) => page.evaluate((a, b, c) => window.__cursorTo(a, b, c), x, y, down);
const caption = (n, text) => page.evaluate((a, b) => window.__caption(a, b), n, text);
const centerOf = async (handle) => {
  const box = await handle.boundingBox();
  if (!box) throw new Error("element not visible");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function clickHandle(handle, hold = 90) {
  const p = await centerOf(handle);
  await cursorTo(p.x, p.y);
  await sleep(300);
  await cursorTo(p.x, p.y, true);
  await sleep(hold);
  await handle.click();
  await cursorTo(p.x, p.y, false);
}

async function clickSelector(selector, hold = 90) {
  const handle = await page.$(selector);
  if (!handle) throw new Error(`missing ${selector}`);
  await clickHandle(handle, hold);
  await handle.dispose();
}

async function clickButtonByText(text, hold = 90) {
  const handles = await page.$$("button");
  for (const h of handles) {
    const t = await h.evaluate((el) => el.textContent ?? "");
    if (t.includes(text) && (await h.evaluate((el) => !el.disabled))) {
      await clickHandle(h, hold);
      return;
    }
  }
  throw new Error(`button not found: ${text}`);
}

try {
  // 1. Login page
  await page.goto(`${BASE}/masuk`, { waitUntil: "networkidle2" });
  startRec();
  await sleep(1500);

  await clickSelector("#email");
  await page.type("#email", EMAIL, { delay: 28 });
  await sleep(250);
  await clickSelector("#password");
  await page.type("#password", PASSWORD, { delay: 34 });
  await sleep(400);
  const toggle = await page.$('button[aria-controls="password"]');
  await clickHandle(toggle);
  await sleep(700);
  await clickHandle(toggle);
  await sleep(350);
  await toggle.dispose();

  // 2. Dashboard -> Kasir
  await pauseRec();
  const submit = await page.$('form button[type="submit"]');
  await clickHandle(submit);
  await submit.dispose();
  await page.waitForFunction(() => !location.pathname.startsWith("/masuk"), { timeout: 30000 });
  await page.waitForSelector('a[href="/kasir"]', { timeout: 20000 });
  await sleep(400);
  startRec();
  await caption(2, "Dashboard");
  await sleep(1600);
  await caption(3, "Kasir — pilih produk");
  await pauseRec();
  await clickSelector('a[href="/kasir"]');
  await page.waitForFunction(() => location.pathname === "/kasir", { timeout: 20000 });
  await page.waitForSelector("main button", { timeout: 20000 });
  await sleep(400);
  startRec();
  await sleep(1200);

  // 3. Add four products
  const tiles = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("main button")].filter(
      (b) => /Rp\s?\d/.test(b.textContent ?? "") && !b.disabled,
    );
    return buttons.slice(0, 4).map((b) => {
      const r = b.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
  });
  for (const p of tiles) {
    await cursorTo(p.x, p.y);
    await sleep(280);
    await cursorTo(p.x, p.y, true);
    await sleep(90);
    await page.mouse.click(p.x, p.y);
    await cursorTo(p.x, p.y, false);
    await sleep(420);
  }
  await sleep(500);

  // 4. Payment sheet (cash + change) then close without saving
  await caption(4, "Pembayaran tunai & kembalian");
  await clickButtonByText("Bayar");
  await page.waitForSelector("#bayar-tender", { timeout: 15000 });
  await sleep(700);
  await clickButtonByText("100.000");
  await sleep(1700);
  await page.keyboard.press("Escape");
  await sleep(800);
  log(`kasir done, frames=${frames}`);

  // 5. Laporan
  await pauseRec();
  await page.goto(`${BASE}/laporan`, { waitUntil: "networkidle2" });
  await page.waitForFunction(
    () => document.body.innerText.includes("Top produk") && document.body.innerText.includes("Metode pembayaran"),
    { timeout: 30000 },
  );
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await caption(5, "Laporan otomatis");
  await sleep(300);
  startRec();
  await sleep(2200);

  log(`all steps done, frames=${frames}`);
  await pauseRec();
  log(`recorder stopped, frames=${frames}, err=${shotError ?? "none"}`);
  if (frames < 30) throw new Error(`too few frames: ${frames} (${shotError ?? "no error"})`);

  // 6. Encode
  const mp4 = `${OUT}/e2e-demo.mp4`;
  const gif = `${OUT}/e2e-demo.gif`;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${FRAMES}/frame-%05d.jpg`,
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "23", "-preset", "medium",
    "-movflags", "+faststart", mp4,
  ]);
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-framerate", String(FPS), "-i", `${FRAMES}/frame-%05d.jpg`,
    "-vf", "fps=10,scale=720:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=160:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
    "-loop", "0", gif,
  ]);
  console.log(`e2e-demo ok: ${frames} frames (~${(frames / FPS).toFixed(1)}s) -> ${mp4}, ${gif}`);
} finally {
  await pauseRec();
  await browser.close();
}
