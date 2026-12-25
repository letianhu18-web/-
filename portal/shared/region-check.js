// Whether a visitor may open Koscher游戏集合. Ported from the reference game hall (Yaozhai61/taopao-game-hall).
// The site is not offered in mainland China, Hong Kong or Macau; Taiwan is not included.
//
// Fail closed. The server decides (api/region.js, rules in lib/region.js) and remembers its answer in signed cookies;
// until it has said yes, the games stay locked and their files answer 403 (middleware.js). A VPN hides the IP, so the browser reports what a VPN
// does not change, and the server weighs it together with the connection it sees:
//   - the device time zone, and the clock's UTC offset against the IP's time zone (the system language is sent
//     but refuses nobody: people abroad use simplified Chinese too);
//   - the public address WebRTC reveals, which differs from the HTTP address behind a tunnel;
//   - the round trip to three mainland websites: split-routing VPN apps send those around the tunnel,
//     so a device in mainland China still reaches them in a few milliseconds, while this site (measured the same
//     way) takes the long way through the tunnel. A CDN node abroad answers fast too, but then so does this site.
// When any of this cannot be measured the signal is simply left out; when the server cannot be asked, the answer is no.
//
// Used by the hall (portal/index.html) and by every game page (portal/shared/game-notice.js).

export const RESTRICTED_TIME_ZONES = new Set([
  "Asia/Shanghai", "Asia/Chongqing", "Asia/Chungking", "Asia/Harbin", "Asia/Urumqi", "Asia/Kashgar", "PRC",
  "Asia/Hong_Kong", "Hongkong", "Asia/Macau", "Asia/Macao"
]);

export const HOLD_KEY = "koscher-region-hold-2"; // a new name lifts earlier refusals: the first version kept every refusal, even a failed lookup
// Developers: localStorage.setItem("koscher-region-preview", "restricted") previews the refusal on this browser.
export const PREVIEW_KEY = "koscher-region-preview";
const HOLD_MS = 30 * 24 * 3600e3;
const FORWARD_KEY = "koscher-forwarded"; // sessionStorage: the last game the hall forwarded to
const SITE_PROBE = "/_shared/notice.css"; // a small file every visitor may load
const MAINLAND_PROBES = ["https://www.baidu.com/favicon.ico", "https://www.qq.com/favicon.ico", "https://www.bilibili.com/favicon.ico"];

/** The region subtag of a language tag (zh-CN, zh-Hant-HK, yue-HK), or "" when it names none. */
export function languageRegion(tag) {
  const parts = String(tag || "").split(/[-_]/).slice(1);
  const region = parts.find((part) => /^[a-z]{2}$/i.test(part) || /^\d{3}$/.test(part));
  return region ? region.toUpperCase() : "";
}

/** What the device itself suggests, without asking the server: "time-zone" or null. */
export function deviceHint({ timeZone = "" } = {}) {
  if (RESTRICTED_TIME_ZONES.has(timeZone)) return "time-zone";
  return null;
}

/** Whether a remembered "this device was refused" is still fresh. */
export function holdIsFresh(value, now = Date.now()) {
  const at = Number(value);
  return Number.isFinite(at) && at <= now && now - at < HOLD_MS;
}

function storage(win) {
  try { return win.localStorage; } catch { return null; }
}

function readDevice(win) {
  let timeZone = "";
  try { timeZone = win.Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { /* no Intl time zone */ }
  const nav = win.navigator || {};
  const languages = Array.isArray(nav.languages) && nav.languages.length ? [...nav.languages] : [nav.language].filter(Boolean);
  return { timeZone, languages, utcOffset: new win.Date().getTimezoneOffset() };
}

/** Synchronous part of the check, for pages that cannot wait: the preview switch, the remembered refusal, the device hints. */
export function localRestriction(win = globalThis) {
  const store = storage(win);
  if (store?.getItem(PREVIEW_KEY) === "restricted") return "preview";
  if (holdIsFresh(store?.getItem(HOLD_KEY))) return "remembered";
  return deviceHint(readDevice(win));
}

/** Public addresses WebRTC learns from a STUN server (empty when the browser hides them). */
function webrtcAddresses(win, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const Peer = win.RTCPeerConnection;
    if (typeof Peer !== "function") { resolve([]); return; }
    const found = new Set();
    let peer;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try { peer?.close(); } catch { /* closed */ }
      resolve([...found]);
    };
    try {
      peer = new Peer({ iceServers: [{ urls: "stun:stun.cloudflare.com:3478" }] });
      peer.createDataChannel("probe");
      peer.onicecandidate = (event) => {
        const match = / (\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{3,}) \d+ typ srflx/i.exec(event.candidate?.candidate || "");
        if (match) found.add(match[1]);
        if (!event.candidate) finish();
      };
      peer.createOffer().then((offer) => peer.setLocalDescription(offer)).catch(finish);
      win.setTimeout(finish, timeoutMs);
    } catch {
      finish();
    }
  });
}

/** The best round trip to one address in ms, or Infinity when it did not answer twice. */
async function bestRoundTrip(win, url, attempts, deadline) {
  let best = Infinity;
  for (let attempt = 0; attempt < attempts && win.performance.now() < deadline; attempt += 1) {
    const controller = new win.AbortController();
    const timer = win.setTimeout(() => controller.abort(), Math.max(50, deadline - win.performance.now()));
    const started = win.performance.now();
    try {
      await win.fetch(`${url}?r=${Math.random().toString(36).slice(2)}`, { mode: "no-cors", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal });
      // The first attempt also pays DNS and TLS; later ones reuse the connection and measure one round trip.
      if (attempt > 0) best = Math.min(best, win.performance.now() - started);
    } catch {
      break;
    } finally {
      win.clearTimeout(timer);
    }
  }
  return best;
}

/** Second-lowest of the best round trips to three mainland sites, in ms, or null when fewer than two answered. */
async function mainlandRoundTrip(win, budgetMs = 2600) {
  const deadline = win.performance.now() + budgetMs;
  const times = (await Promise.all(MAINLAND_PROBES.map((url) => bestRoundTrip(win, url, 3, deadline)))).filter(Number.isFinite).sort((a, b) => a - b);
  return times.length >= 2 ? Math.round(times[1]) : null;
}

/** The best round trip to this site, in ms, or null when it could not be measured. */
async function siteRoundTrip(win, budgetMs = 2600) {
  const best = await bestRoundTrip(win, SITE_PROBE, 5, win.performance.now() + budgetMs);
  return Number.isFinite(best) ? Math.max(1, Math.round(best)) : null;
}

/** Everything the browser reports to POST /api/region. */
export async function collectSignals(win = globalThis) {
  const device = readDevice(win);
  const [webrtc, mainlandRtt, siteRtt] = await Promise.all([webrtcAddresses(win), mainlandRoundTrip(win), siteRoundTrip(win)]);
  return { ...device, webrtc, mainlandRtt, siteRtt };
}

async function askServer(win, init) {
  const response = await win.fetch("/api/region", { cache: "no-store", credentials: "same-origin", ...init });
  if (!response.ok) throw new Error(`region ${response.status}`);
  return response.json();
}

let pending = null;

/**
 * The verdict for this page: { restricted, state }, state being "allowed", "restricted" (with `retry` when asking again
 * later can change it) or "no-cookie" (allowed, but the browser did not keep the pass, so no game page would open).
 * Asked once per page load; every caller shares the answer.
 */
export function checkRegion(win = globalThis) {
  if (!pending) pending = decide(win);
  return pending;
}

async function decide(win) {
  const store = storage(win);
  if (store?.getItem(PREVIEW_KEY) === "restricted") return { restricted: true, state: "restricted" };
  try {
    let answer = await askServer(win);
    if (answer.state === "unknown") {
      if (holdIsFresh(store?.getItem(HOLD_KEY))) return { restricted: true, state: "restricted" };
      const signals = await collectSignals(win);
      answer = await askServer(win, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ signals }) });
      if (answer.state === "allowed") {
        // Did the pass stick? Without it the game page would send the visitor back here, again and again.
        const kept = await askServer(win).then((now) => now.state !== "unknown", () => true);
        if (!kept) return { restricted: false, state: "no-cookie" };
      }
    }
    if (answer.state === "allowed") {
      try { store?.removeItem(HOLD_KEY); } catch { /* nothing remembered here */ }
      return { restricted: false, state: "allowed" };
    }
    // Only what the server says is about the device is kept; anything else is asked again on the next visit.
    if (answer.remember) try { store?.setItem(HOLD_KEY, String(Date.now())); } catch { /* not remembered here; the server remembers */ }
    return { restricted: true, state: "restricted", retry: !!answer.retry };
  } catch { /* the server could not be asked: no, this time */ }
  return { restricted: true, state: "restricted", retry: true };
}

/**
 * Whether the hall may forward to `path` on its own: at most twice a minute. A pass that does not count for the game
 * page (a connection that keeps changing country) then ends in the hall instead of an endless back and forth.
 */
export function mayForward(path, win = globalThis, now = Date.now()) {
  try {
    const last = JSON.parse(win.sessionStorage.getItem(FORWARD_KEY) || "null");
    const tries = last && last.path === path && now - last.at < 60e3 ? last.tries + 1 : 1;
    win.sessionStorage.setItem(FORWARD_KEY, JSON.stringify({ path, tries, at: now }));
    return tries <= 2;
  } catch {
    return true;
  }
}
