// Real-browser check of the built site (run scripts/build-site.sh first; `npm run check` does everything).
// The local server puts the real middleware.js and api/region.js in front of _site, the way Vercel does,
// with the visitor's country and IP time zone set per scenario. Checks:
//   1. every game folder is registered in the hall and in scripts/build-site.sh, and every page carries the notice;
//   2. a visitor abroad: a game link goes through the hall, the disclaimer pops up, then every game opens
//      with no missing file, failed request or script error, on desktop and phone;
//   3. a game opened on its own in a new session shows the disclaimer;
//   4. mainland China / Hong Kong / Macau by IP: every page is refused;
//   5. a device in a restricted time zone behind a foreign IP: the region notice, and the games stay refused;
//   6. German and English: nothing is left in Chinese;
//   7. ordinary visitors stay in: an IP placed in another city, a failed VPN lookup, a browser without cookies, a
//      connection that keeps changing country; a tunnel is refused for a while only;
//   8. cloud saves behind a shared address: a code is made in the hall, a save goes up from a game, also after a 429.
// Usage: node scripts/check-site.mjs [--shots <dir>]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
process.env.REGION_SECRET ||= "local-check-secret";
const { default: middleware } = await import("../middleware.js");
const { default: regionApi } = await import("../api/region.js");
const { handle: cloudApi } = await import("../api/cloud.js");
const { fakeRedis } = await import("../tests/fake-redis.mjs");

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
let net = {}; // what is special about the visitor's side: { noCookies, pagesFrom: geo, siteDelay: ms }
let requests = []; // "GET /path" of everything asked, for the checks that count
const { redis } = fakeRedis();
let cloudNow = null; // a fixed time for api/cloud.js, or null for the real one
const server = http.createServer(async (req, res) => {
  try {
    const url = `http://localhost:${server.address().port}${req.url}`;
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const pathname = new URL(url).pathname;
    requests.push(`${req.method} ${pathname}`);
    const from = net.pagesFrom && !pathname.startsWith("/api/") ? net.pagesFrom : geo;
    const headers = new Headers({ ...req.headers, "x-vercel-ip-country": from.country, "x-vercel-ip-timezone": from.timezone, "x-real-ip": "203.0.113.7" });
    if (net.noCookies) headers.delete("cookie");
    if (net.siteDelay) await new Promise((r) => setTimeout(r, net.siteDelay));
    const request = new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
    let answer = pathname.startsWith("/api/region") ? await regionApi(request)
      : pathname.startsWith("/api/cloud") ? await cloudApi(request, { redis, now: cloudNow ?? Date.now() }) : await middleware(request);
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

// ---- 7. ordinary visitors stay in ---------------------------------------------------------------------------
console.log("\nordinary visitors");
const NEW_YORK = { country: "US", timezone: "America/New_York" };
async function visitor(name, { timezoneId = "America/New_York", locale = "en-US" } = {}) {
  net = {}; geo = NEW_YORK; requests = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId, locale });
  const page = await ctx.newPage();
  const shot = async () => { if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `visitor-${name}.png`) }); };
  const accept = async () => { if (await waitNotice(page, "disclaimer")) await page.click("#koscher-notice .koscher-notice-actions button"); else fail(`${name}: no disclaimer`); };
  return { ctx, page, shot, accept };
}
const count = (what) => requests.filter((r) => r === what).length;
{
  const { ctx, page, accept } = await visitor("other-city");
  geo = { country: "US", timezone: "America/Chicago" };
  await page.goto(`${origin}/merge-merz/`);
  await accept();
  await page.waitForURL(`${origin}/merge-merz/`, { timeout: 15000 }).catch(() => fail("IP in another city: not let into the game"));
  geo = { country: "US", timezone: "America/Los_Angeles" };
  const errs = watch(page);
  if ((await page.reload()).status() !== 200 || new URL(page.url()).pathname !== "/merge-merz/") fail("IP in another city: the game closed when the IP moved again");
  await page.waitForTimeout(500);
  for (const e of errs) fail(`IP in another city: ${e}`);
  console.log("  IP placed in other cities: plays on");
  await ctx.close();
}
{
  const { ctx, page, shot } = await visitor("failed-lookup");
  const realFetch = globalThis.fetch;
  process.env.PROXYCHECK_KEY = "local-check";
  globalThis.fetch = async (url, init) => { if (String(url).startsWith("https://proxycheck.io/")) throw new Error("timeout"); return realFetch(url, init); };
  await page.goto(`${origin}/`);
  if (!(await waitNotice(page, "region"))) fail("failed lookup: not refused while the lookup is down");
  if (!(await page.textContent("#koscher-notice")).includes("15 minutes")) fail("failed lookup: the notice does not say what to do");
  await shot();
  delete process.env.PROXYCHECK_KEY;
  globalThis.fetch = realFetch;
  await page.reload();
  if (!(await waitNotice(page, "disclaimer"))) fail("failed lookup: still refused after the lookup came back");
  else console.log("  failed VPN lookup: refused once, in on the next visit");
  await ctx.close();
}
{
  const { ctx, page, shot } = await visitor("no-cookies");
  net = { noCookies: true };
  await ctx.addInitScript(() => sessionStorage.setItem("koscher-disclaimer-accepted", "1"));
  await page.goto(`${origin}/merge-merz/`);
  if (!(await waitNotice(page, "cookies"))) fail("no cookies: the hall does not say so");
  await page.waitForTimeout(3000);
  if (count("GET /") !== 1 || count("GET /merge-merz/") !== 1) fail(`no cookies: sent around (hall ${count("GET /")} times, game ${count("GET /merge-merz/")} times)`);
  await shot();
  console.log("  browser without cookies: told so, not sent around");
  await ctx.close();
}
{
  const { ctx, page } = await visitor("two-countries");
  net = { pagesFrom: { country: "CA", timezone: "America/Toronto" } };
  await ctx.addInitScript(() => sessionStorage.setItem("koscher-disclaimer-accepted", "1"));
  await page.goto(`${origin}/merge-merz/`).catch(() => {});
  await page.waitForSelector("body.ready", { timeout: 20000 }).catch(() => fail("two countries: the hall did not come to rest"));
  await page.waitForTimeout(3000);
  if (count("GET /merge-merz/") > 3) fail(`two countries: sent around ${count("GET /merge-merz/")} times`);
  console.log("  pages and requests from two countries: comes to rest in the hall");
  await ctx.close();
}
{
  const { ctx, page, shot } = await visitor("tunnel");
  net = { siteDelay: 150 };
  await page.route(/^https:\/\/www\.(baidu|qq|bilibili)\.com\//, (r) => r.fulfill({ status: 200, body: "" }));
  await page.goto(`${origin}/`);
  if (!(await waitNotice(page, "region"))) fail("tunnel: not refused");
  const r = await page.goto(`${origin}/`);
  if (r.status() !== 403 || !(await page.textContent("body")).includes("15 minutes")) fail(`tunnel: no pause (HTTP ${r.status()})`);
  await shot();
  const pause = (await ctx.cookies()).find((c) => c.name === "koscher_rg_pause");
  if (!pause || pause.expires - Date.now() / 1000 > 901) fail("tunnel: the pause is not a short one");
  await ctx.clearCookies(); // the browser drops it when it expires
  net = {};
  await page.unrouteAll();
  await page.goto(`${origin}/`);
  if (!(await waitNotice(page, "disclaimer"))) fail("tunnel: still refused after the pause, on an ordinary connection");
  else console.log("  tunnel: refused for 15 minutes, in afterwards on an ordinary connection");
  await ctx.close();
}

// ---- 8. cloud saves behind a shared address -----------------------------------------------------------------
console.log("\ncloud saves");
{
  const { ctx, page, accept } = await visitor("cloud");
  const errs = watch(page);
  // ten others on the same network have just made theirs
  const { overLimit, LIMITS } = await import("../lib/cloud.js");
  cloudNow = 60e3 * 1000 + 59e3; // a second before the minute ends
  for (let i = 0; i < 10; i++) await overLimit(redis, "203.0.113.7", "create", LIMITS.create.max, cloudNow, LIMITS.create.window);
  await page.goto(`${origin}/`);
  await accept();
  await page.waitForSelector("body.ready", { timeout: 15000 });
  await page.click("#cloud-slot button");
  await page.click("#koscher-cloud .kc-main");
  await page.waitForSelector("#koscher-cloud .kc-code", { timeout: 5000 }).catch(() => fail("cloud: no save code behind a shared address"));
  const answers = [];
  page.on("response", (r) => { if (r.request().method() === "PUT") answers.push(r.status()); });
  await page.goto(`${origin}/merge-merz/`, { waitUntil: "load" });
  for (const e of errs.splice(0)) fail(`cloud: ${e}`);
  for (let i = 0; i < LIMITS.rw.max; i++) await overLimit(redis, "203.0.113.7", "rw", LIMITS.rw.max, cloudNow, LIMITS.rw.window);
  await page.evaluate(() => localStorage.setItem("merz_heinz_best", "4321"));
  await page.waitForResponse((r) => r.request().method() === "PUT", { timeout: 8000 }).catch(() => fail("cloud: the save was not sent"));
  cloudNow += 5e3; // the next minute
  await page.waitForResponse((r) => r.request().method() === "PUT" && r.status() === 200, { timeout: 10000 }).catch(() => fail("cloud: the save did not go up after the 429"));
  if (answers.join() !== "429,200") fail(`cloud: expected one 429 and then one save, got ${answers.join()}`);
  const code = await page.evaluate(() => localStorage.getItem("koscher-save-code"));
  const stored = await page.evaluate(async (c) => (await fetch("/api/cloud?game=merge-merz", { headers: { "x-save-code": c } })).json(), code);
  if (stored.data?.merz_heinz_best !== "4321") fail("cloud: the stored save is not the one played");
  console.log("  code made in the hall, save from a game stored after a 429");
  cloudNow = null;
  await ctx.close();
}

await browser.close();
server.close();
if (problems.length) { console.log("\nProblems:\n- " + problems.join("\n- ")); process.exit(1); }
console.log("\nAll checks passed.");
