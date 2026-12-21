// Real-browser check of the built site (run scripts/build-site.sh first; `npm run check` does everything).
// The local server puts the real middleware.js and api/region.js in front of _site, the way Vercel does,
// with the visitor's country and IP time zone set per scenario. Checks:
//   1. every game folder is registered in the hall and in scripts/build-site.sh, and every page carries the notice;
//   2. a visitor abroad: a game link goes through the hall, the disclaimer pops up, then every game opens
//      with no missing file, failed request or script error, on desktop and phone;
//   3. a game opened on its own in a new session shows the disclaimer;
//   4. mainland China / Hong Kong / Macau by IP: every page is refused;
//   5. a device in a restricted time zone behind a foreign IP: the region notice, and the games stay refused.
// Usage: node scripts/check-site.mjs [--shots <dir>]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
process.env.REGION_SECRET ||= "local-check-secret";
const { default: middleware } = await import("../middleware.js");
const { default: regionApi } = await import("../api/region.js");

const root = path.resolve("_site");
const shotsDir = process.argv.includes("--shots") ? process.argv[process.argv.indexOf("--shots") + 1] : null;
const types = { ".csv": "text/csv", ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".txt": "text/plain" };
const problems = [];
const fail = (msg) => { problems.push(msg); console.log(`  FAIL ${msg}`); };

// ---- 1. registration ----------------------------------------------------------------------------------------
const hallSource = fs.readFileSync("portal/index.html", "utf8");
const buildSource = fs.readFileSync("scripts/build-site.sh", "utf8");
for (const dir of fs.readdirSync("games")) {
  if (!fs.statSync(path.join("games", dir)).isDirectory()) continue;
  if (!hallSource.includes(`href: "./${dir}/"`)) fail(`games/${dir} is not listed in the hall (portal/index.html ITEMS)`);
  if (!buildSource.includes(`_site/${dir}`)) fail(`games/${dir} is not published by scripts/build-site.sh`);
}
for (const dir of fs.readdirSync(root)) {
  const page = path.join(root, dir, "index.html");
  if (fs.existsSync(page) && !fs.readFileSync(page, "utf8").includes("/_shared/game-notice.js")) fail(`${dir}/index.html lacks the notice script`);
}
console.log("registration checked");

// ---- local server with the real gate ------------------------------------------------------------------------
let geo = { country: "DE", timezone: "Europe/Berlin" };
const server = http.createServer(async (req, res) => {
  try {
    const url = `http://localhost:${server.address().port}${req.url}`;
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const headers = new Headers({ ...req.headers, "x-vercel-ip-country": geo.country, "x-vercel-ip-timezone": geo.timezone, "x-real-ip": "203.0.113.7" });
    const request = new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const pathname = new URL(url).pathname;
    let answer = pathname.startsWith("/api/region") ? await regionApi(request) : await middleware(request);
    if (answer.headers.get("x-middleware-next") === "1") {
      let file = path.join(root, decodeURIComponent(pathname));
      if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        if (!pathname.endsWith("/")) { res.writeHead(301, { location: pathname + "/" }).end(); return; }
        file = path.join(file, "index.html");
      }
      if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
      return;
    }
    const out = {};
    answer.headers.forEach((v, k) => { out[k] = v; });
    res.writeHead(answer.status, out);
    res.end(Buffer.from(await answer.arrayBuffer()));
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
});
await new Promise((r) => server.listen(0, "localhost", r));
const origin = `http://localhost:${server.address().port}`;
// The server sees the simulated address above, but WebRTC would ask a real STUN server and report this machine's
// own public address, which the region check rightly reads as a tunnel (lib/region.js, "webrtc"). Keep the check
// independent of the network it runs on: the browser does not reveal its address over WebRTC, as many browsers do.
const browser = await chromium.launch({ args: ["--force-webrtc-ip-handling-policy=disable_non_proxied_udp"] });

function watch(page) {
  const errs = [];
  // Browsers block audio before the first tap; that rejection is expected, not a bug.
  page.on("pageerror", (e) => { if (!/play\(\) failed because the user didn't interact/.test(e.message)) errs.push(`script error: ${e.message}`); });
  page.on("requestfailed", (r) => { if (r.url().startsWith(origin) && !/ERR_ABORTED/.test(r.failure()?.errorText || "")) errs.push(`request failed: ${r.url().slice(origin.length)}`); });
  page.on("response", (r) => { if (r.url().startsWith(origin) && r.status() >= 400) errs.push(`HTTP ${r.status()}: ${r.url().slice(origin.length)}`); });
  return errs;
}
const notice = (page) => page.evaluate(() => document.querySelector("#koscher-notice[open]")?.dataset.notice || null);
const waitNotice = (page, kind) => page.waitForSelector(`#koscher-notice[open][data-notice="${kind}"]`, { timeout: 12000 }).then(() => true, () => false);

// ---- 2. a visitor abroad ------------------------------------------------------------------------------------
for (const vp of [{ name: "desktop", viewport: { width: 1280, height: 800 } }, { name: "phone", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
  console.log(`\nabroad (DE), ${vp.name}`);
  geo = { country: "DE", timezoneId: "Europe/Berlin", timezone: "Europe/Berlin" };
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, timezoneId: "Europe/Berlin", locale: "zh-CN" });
  const page = await ctx.newPage();
  const errs = watch(page);
  // A shared game link without a pass: through the hall, the disclaimer, then on to the game.
  await page.goto(`${origin}/naiwa-tea/`);
  if (!new URL(page.url()).searchParams.get("go")) fail(`${vp.name}: a game link without a pass did not go through the hall`);
  if (!(await waitNotice(page, "disclaimer"))) fail(`${vp.name}: the disclaimer did not pop up on the hall`);
  if (await page.evaluate(() => document.body.classList.contains("ready"))) fail(`${vp.name}: games were unlocked before the disclaimer was accepted`);
  if (shotsDir && vp.name === "phone") { fs.mkdirSync(shotsDir, { recursive: true }); await page.screenshot({ path: path.join(shotsDir, "disclaimer-phone.png") }); }
  await page.click("#koscher-notice .koscher-notice-actions button");
  await page.waitForURL(`${origin}/naiwa-tea/`, { timeout: 15000 }).catch(() => fail(`${vp.name}: not forwarded to the game after the disclaimer`));
  await page.waitForTimeout(800);
  if (await notice(page)) fail(`${vp.name}: the game page asked again after the hall`);
  for (const e of errs.splice(0)) fail(`${vp.name} first visit: ${e}`);

  await page.goto(`${origin}/`);
  await page.waitForSelector("body.ready", { timeout: 15000 }).catch(() => fail(`${vp.name}: the hall did not unlock`));
  await page.waitForFunction(() => [...document.querySelectorAll("a.card img")].every((i) => i.complete), null, { timeout: 15000 }).catch(() => {});
  const links = await page.$$eval("a.card", (as) => as.map((a) => ({ href: a.getAttribute("href"), title: a.querySelector(".title").textContent })));
  const imgs = await page.$$eval("a.card img", (is) => is.map((i) => ({ src: i.getAttribute("src"), ok: i.complete && i.naturalWidth > 0 })));
  for (const i of imgs) if (!i.ok) fail(`${vp.name} hall: cover image did not load: ${i.src}`);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail(`${vp.name} hall: horizontal overflow`);
  if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `hall-${vp.name}.png`), fullPage: true });
  console.log(`  hall: ${links.length} games`);
  for (const l of links) {
    if (/^https?:/.test(l.href)) { console.log(`  external  ${l.title}`); continue; }
    const before = errs.length;
    await page.goto(new URL(l.href, `${origin}/`).href, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(1500);
    if (await notice(page)) fail(`${vp.name} ${l.title}: a notice covered the game`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail(`${vp.name} ${l.title}: horizontal overflow`);
    const mine = errs.splice(before);
    for (const e of mine) fail(`${vp.name} ${l.title}: ${e}`);
    console.log(`  ${mine.length ? "FAIL" : "ok  "}      ${l.title}  (${await page.title()})`);
  }
  // ---- 3. a game opened on its own in a new session ----
  const fresh = await ctx.newPage();
  await fresh.goto(`${origin}/merge-merz/`);
  if (!(await waitNotice(fresh, "disclaimer"))) fail(`${vp.name}: a game opened in a new session showed no disclaimer`);
  else console.log("  new session on a game page: disclaimer shown");
  await ctx.close();
}

// ---- 4. restricted by IP ------------------------------------------------------------------------------------
console.log("\nrestricted by IP");
for (const [country, timezone] of [["CN", "Asia/Shanghai"], ["HK", "Asia/Hong_Kong"], ["MO", "Asia/Macau"]]) {
  geo = { country, timezone };
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  for (const p of ["/", "/minitrue/"]) {
    const r = await page.goto(origin + p);
    const text = await page.textContent("body");
    if (r.status() !== 403 || !text.includes("暂未在你所在的地区开放")) fail(`${country} ${p}: not refused (HTTP ${r.status()})`);
  }
  console.log(`  ${country}: refused`);
  await ctx.close();
}

// ---- 5. a device in China behind a foreign IP (a VPN) -------------------------------------------------------
console.log("\nrestricted by device time zone behind a foreign IP");
geo = { country: "US", timezone: "America/Los_Angeles" };
{
  const ctx = await browser.newContext({ timezoneId: "Asia/Shanghai", locale: "zh-CN" });
  const page = await ctx.newPage();
  await page.goto(`${origin}/`);
  if (!(await waitNotice(page, "region"))) fail("VPN: the hall did not show the region notice");
  if (await page.evaluate(() => document.body.classList.contains("ready"))) fail("VPN: games unlocked");
  if (shotsDir) await page.screenshot({ path: path.join(shotsDir, "region-notice.png") });
  const r = await page.goto(`${origin}/minitrue/`);
  if (r.status() !== 403) fail(`VPN: game page answered HTTP ${r.status()} after the refusal`);
  console.log("  region notice shown; games refused");
  await ctx.close();
}

// ---- 6. German and English --------------------------------------------------------------------------------
// The hall, the disclaimer and every translated game (one with games/<game>/i18n/de.tsv and en.tsv, or its own
// switch): no Chinese may be left on screen, and the engine may not have met a text it could not translate.
const translated = fs.readdirSync("games").filter((g) => ["de", "en"].every((l) => fs.existsSync(path.join("games", g, "i18n", `${l}.tsv`))));
function visibleChinese() {
  const out = [];
  const it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    const el = n.parentElement;
    if (!/[㐀-鿿]/.test(n.nodeValue) || el.closest("[data-i18n-skip],script,style,[lang^=zh]")) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: false })) continue;
    out.push(n.nodeValue.trim().slice(0, 60));
  }
  if (/[㐀-鿿]/.test(document.title)) out.push("title: " + document.title);
  return out.concat([...(window.KoscherI18n?.missing || [])].map((s) => "untranslated: " + s.slice(0, 60)));
}
geo = { country: "DE", timezone: "Europe/Berlin" };
for (const lang of ["de", "en"]) {
  console.log(`\nlanguage: ${lang}`);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: "Europe/Berlin", locale: lang === "de" ? "de-DE" : "en-GB" });
  const page = await ctx.newPage();
  const errs = watch(page);
  await page.goto(`${origin}/`);
  if (!(await waitNotice(page, "disclaimer"))) fail(`${lang}: no disclaimer`);
  const before = await page.evaluate(() => [document.querySelector("#koscher-notice h2").textContent, document.documentElement.lang]);
  if (/[㐀-鿿]/.test(before[0]) || before[1] !== lang) fail(`${lang}: disclaimer or page not in ${lang}: ${before.join(" / ")}`);
  if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `disclaimer-${lang}.png`) });
  await page.click("#koscher-notice .koscher-notice-actions button");
  await page.waitForSelector("body.ready", { timeout: 15000 }).catch(() => fail(`${lang}: the hall did not unlock`));
  for (const s of await page.evaluate(visibleChinese)) fail(`${lang} hall: ${s}`);
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail(`${lang} hall: horizontal overflow`);
  if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `hall-${lang}.png`), fullPage: true });
  console.log("  hall: checked");
  for (const g of translated) {
    const before = errs.length;
    await page.goto(`${origin}/${g}/`, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(2000);
    for (const s of await page.evaluate(visibleChinese)) fail(`${lang} ${g}: ${s}`);
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) fail(`${lang} ${g}: horizontal overflow`);
    for (const e of errs.splice(before)) fail(`${lang} ${g}: ${e}`);
    if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `${g}-${lang}.png`) });
    console.log(`  ${g}: checked`);
  }
  // the choice sticks: switching on the hall changes it everywhere
  await page.goto(`${origin}/`);
  await page.click(`#langs button[lang="zh-CN"]`);
  await page.waitForLoadState("load");
  if ((await page.evaluate(() => window.KoscherI18n.lang)) !== "zh") fail(`${lang}: switching back to Chinese did not stick`);
  await ctx.close();
}

await browser.close();
server.close();
if (problems.length) { console.log("\nProblems:\n- " + problems.join("\n- ")); process.exit(1); }
console.log("\nAll checks passed.");
