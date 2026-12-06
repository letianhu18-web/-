// Real-browser check of the built site (run scripts/build-site.sh first).
// Serves _site under /-/ exactly like GitHub Pages, opens the hall and every
// in-site entry, and fails on missing files, failed requests or page errors.
// Usage: node scripts/check-site.mjs [--shots <dir>]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.resolve('_site');
const base = '/-/';
const shotsDir = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const types = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css',
  '.json':'application/json', '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.svg':'image/svg+xml',
  '.glb':'model/gltf-binary', '.mp3':'audio/mpeg', '.wav':'audio/wav', '.ogg':'audio/ogg', '.wasm':'application/wasm', '.txt':'text/plain' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(base)) { res.writeHead(404).end(); return; }
  let file = path.join(root, p.slice(base.length));
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!p.endsWith('/')) { res.writeHead(301, { location: p + '/' }).end(); return; }
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const problems = [];
const ownOrigin = u => u.startsWith(origin);

async function visit(url, label, viewport = { width: 1280, height: 800 }) {
  const page = await browser.newPage({ viewport });
  const errs = [];
  // Browsers block audio before the first tap; that rejection is expected, not a bug.
  page.on('pageerror', e => { if (!/play\(\) failed because the user didn't interact/.test(e.message)) errs.push(`script error: ${e.message}`); });
  page.on('requestfailed', r => { if (ownOrigin(r.url())) errs.push(`request failed: ${r.url().slice(origin.length)}`); });
  page.on('response', r => { if (ownOrigin(r.url()) && r.status() >= 400) errs.push(`HTTP ${r.status()}: ${r.url().slice(origin.length)}`); });
  const resp = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(1500);
  if (!resp || resp.status() >= 400) errs.push(`page HTTP ${resp && resp.status()}`);
  return { page, errs };
}

// 1. Hall
const { page: hall, errs: hallErrs } = await visit(origin + base, 'hall');
const links = await hall.$$eval('a.card', as => as.map(a => ({ href: a.getAttribute('href'), title: a.querySelector('.title').textContent })));
const imgs = await hall.$$eval('a.card img', is => is.map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })));
if (shotsDir) {
  fs.mkdirSync(shotsDir, { recursive: true });
  await hall.screenshot({ path: path.join(shotsDir, 'hall-desktop.png'), fullPage: true });
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await m.goto(origin + base); await m.waitForTimeout(800);
  await m.screenshot({ path: path.join(shotsDir, 'hall-mobile.png'), fullPage: true });
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (overflow) problems.push('hall: horizontal overflow on a 390px phone');
}
for (const e of hallErrs) problems.push(`hall: ${e}`);
for (const i of imgs) if (!i.ok) problems.push(`hall: cover image did not load: ${i.src}`);
console.log(`hall: ${links.length} entries`);

// 2. Every entry
for (const l of links) {
  if (/^https?:/.test(l.href)) { console.log(`  external  ${l.title}  ${l.href}`); continue; }
  const { page, errs } = await visit(new URL(l.href, origin + base).href, l.title);
  const title = await page.title();
  console.log(`  ${errs.length ? 'FAIL' : 'ok  '}      ${l.title}  ${l.href}  (<title>${title}</title>)`);
  for (const e of errs) problems.push(`${l.title}: ${e}`);
  await page.close();
}

await browser.close();
server.close();
if (problems.length) { console.log('\nProblems:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('\nAll checks passed.');
