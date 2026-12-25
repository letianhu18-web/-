// Who may open Koscher游戏集合. Shared by middleware.js (every request) and api/region.js (the check).
// Ported from the reference game hall (Yaozhai61/taopao-game-hall: worker/game-access.js) to Vercel.
//
// The site is not offered in mainland China, Hong Kong or Macau (Taiwan is not included).
// Fail closed: game pages need a pass. The hall asks for one with POST /api/region, sending what the browser
// can measure (portal/shared/region-check.js); the server adds what it knows about the connection and decides.
// Signed, HttpOnly cookies carry the answer, in this order:
//   koscher_rg_hold2  the device itself is set to a restricted region: refuses the whole site for 30 days.
//   koscher_rg_ok     a pass, tied to the country Vercel sees for the IP, for 7 days: a connection that comes out in
//                     another country needs a new check. (The IP's time zone is not compared: mobile networks move
//                     between cities of one country all the time.)
//   koscher_rg_pause  the connection looked like a tunnel (a VPN, a split route …): refused, asked again after 15 minutes.
//                     It says nothing about the device, so it never outlives the connection for long.
// The IP's country comes before all of them and is looked at on every request.

export const BLOCKED_COUNTRIES = new Set(["CN", "HK", "MO"]);
export const RESTRICTED_TIME_ZONES = new Set([
  "Asia/Shanghai", "Asia/Chongqing", "Asia/Chungking", "Asia/Harbin", "Asia/Urumqi", "Asia/Kashgar", "PRC",
  "Asia/Hong_Kong", "Hongkong", "Asia/Macau", "Asia/Macao"
]);
export const OK_COOKIE = "koscher_rg_ok";
export const HOLD_COOKIE = "koscher_rg_hold2"; // a new name lifts earlier refusals: the first rules held ordinary visitors too
export const PAUSE_COOKIE = "koscher_rg_pause";
const DAY = 86400;
export const OK_TTL = 7 * DAY;
export const HOLD_TTL = 30 * DAY;
export const PAUSE_TTL = 15 * 60;
const encoder = new TextEncoder();

export const REGION_MESSAGE = "Koscher游戏集合暂未在中国大陆、香港和澳门地区开放。";

/** What Vercel knows about the connection. Missing headers (a local run) read as empty. */
export function connectionOf(request) {
  const h = request.headers;
  const country = (h.get("x-vercel-ip-country") || "").toUpperCase();
  const timezone = h.get("x-vercel-ip-timezone") || "";
  const ip = (h.get("x-real-ip") || (h.get("x-forwarded-for") || "").split(",")[0] || "").trim();
  return { country, timezone, ip };
}

/** Restricted by IP alone: a blocked country, or no country at all (unknown origin, fail closed). */
export function isRestrictedConnection({ country }) {
  return !country || BLOCKED_COUNTRIES.has(country);
}

export function readCookie(request, name) {
  const part = (request.headers.get("cookie") || "").split(";").map((s) => s.trim()).find((s) => s.startsWith(`${name}=`));
  return part ? part.slice(name.length + 1) : "";
}

async function sign(secret, payload) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** A name for something private (an address) that means nothing without the secret. */
export const keyedHash = (secret, text) => sign(secret, `name.${text}`);

/** The network a pass was issued on: country and IP time zone, as Vercel sees them. Only the country has to match later. */
export const networkOf = ({ country, timezone }) => `${country || "NA"}-${timezone || "NA"}`.replace(/[^A-Za-z0-9-]/g, "_").slice(0, 40);

export async function makeToken(secret, kind, bind, ttl, now = Date.now()) {
  const payload = `${kind}.${bind}.${Math.floor(now / 1000) + ttl}`;
  return `${payload}.${await sign(secret, payload)}`;
}

export async function readToken(secret, value, kind, now = Date.now()) {
  const match = /^([a-z]+)\.([A-Za-z0-9_-]{1,40})\.(\d{9,11})\.([A-Za-z0-9_-]{43})$/.exec(value || "");
  if (!secret || !match || match[1] !== kind || Number(match[3]) * 1000 <= now) return null;
  const expected = await sign(secret, `${match[1]}.${match[2]}.${match[3]}`);
  let difference = expected.length ^ match[4].length;
  for (let i = 0; i < expected.length; i += 1) difference |= expected.charCodeAt(i) ^ match[4].charCodeAt(i % match[4].length);
  return difference === 0 ? { bind: match[2] } : null;
}

export const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

/** "allowed" (a valid pass for this country), "restricted", "paused" (refused for a few minutes) or "unknown" (no pass yet). */
export async function accessState(request, secret) {
  const conn = connectionOf(request);
  if (isRestrictedConnection(conn)) return "restricted";
  if (await readToken(secret, readCookie(request, HOLD_COOKIE), "hold")) return "restricted";
  const pass = await readToken(secret, readCookie(request, OK_COOKIE), "ok");
  if (pass && pass.bind.split("-")[0] === conn.country) return "allowed";
  return (await readToken(secret, readCookie(request, PAUSE_COOKIE), "pause")) ? "paused" : "unknown";
}

export function utcOffsetOf(timeZone, at = new Date()) {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value || "";
    const match = /GMT(?:([+-])(\d{1,2}):?(\d{2})?)?/.exec(name);
    if (!match) return null;
    if (!match[1]) return 0;
    return (match[1] === "-" ? 1 : -1) * (Number(match[2]) * 60 + Number(match[3] || 0)); // same sign as Date#getTimezoneOffset
  } catch {
    return null;
  }
}

/**
 * The network part of an address, for comparing two of them: the first 16 bits of an IPv4, the first 48 of an IPv6
 * (any spelling), or null when it is neither. A provider's shared addresses and an IPv6 device's changing ones stay inside it.
 */
export function addressPrefix(ip) {
  const text = String(ip || "").trim().replace(/^::ffff:(?=\d+\.)/i, "");
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(text)) return `4:${text.split(".").slice(0, 2).join(".")}`;
  if (!text.includes(":")) return null;
  let full;
  try { full = new URL(`http://[${text}]/`).hostname.slice(1, -1); } catch { return null; } // the URL parser writes every IPv6 one way
  const [head, tail] = full.split("::").map((part) => (part ? part.split(":") : []));
  const groups = tail ? [...head, ...Array(8 - head.length - tail.length).fill("0"), ...tail] : head;
  return `6:${groups.slice(0, 3).join(":")}`;
}

/**
 * Optional: a VPN/proxy lookup at proxycheck.io when PROXYCHECK_KEY is set. Fails closed when it cannot answer.
 * `cache` (api/region.js) remembers answers and limits how often one address can cause a lookup, so the daily quota
 * cannot be used up from one place; a failure is never remembered.
 */
async function proxyCheck(ip, key, fetchImpl = fetch, cache = null) {
  if (!key || !ip) return null;
  const known = await cache?.get(ip);
  if (known) return known === "clean" ? null : known;
  if (cache && !(await cache.mayAsk(ip))) return "vpn-check-failed";
  const verdict = await askProxyCheck(ip, key, fetchImpl);
  if (verdict !== "vpn-check-failed") await cache?.set(ip, verdict || "clean");
  return verdict;
}

async function askProxyCheck(ip, key, fetchImpl) {
  try {
    const response = await fetchImpl(`https://proxycheck.io/v2/${encodeURIComponent(ip)}?key=${encodeURIComponent(key)}&vpn=3&risk=1`, { signal: AbortSignal.timeout(2500) });
    const entry = (await response.json())?.[ip];
    if (!entry) return "vpn-check-failed";
    if (entry.proxy === "yes" || entry.vpn === "yes" || /^(vpn|tor|socks|http|compromised|inference)/i.test(String(entry.type || ""))) return "vpn";
    if (BLOCKED_COUNTRIES.has(String(entry.isocode || "").toUpperCase())) return "ip";
    return null;
  } catch {
    return "vpn-check-failed";
  }
}

/**
 * What a refusal leaves behind in the browser. Only the device's own time zone speaks about the device: 30 days ("hold").
 * The other findings are about the connection of this moment: a few minutes ("pause"). A check that could not be
 * finished leaves nothing (null): it refuses this once and the next visit asks again.
 */
export function memoryOf(reason) {
  if (reason === "time-zone") return "hold";
  return reason === "vpn-check-failed" || reason === "no-signals" ? null : "pause";
}

const UTC8 = -480; // Date#getTimezoneOffset() of mainland China, Hong Kong and Macau
const NEAR_MAINLAND_MS = 40; // a mainland website answers this fast only in or next to mainland China – or from a CDN node abroad
const DETOUR_MS = 60; // … but then this site answers about as fast. Much slower means it is reached through a tunnel

/**
 * The decision for one visitor: null (allowed) or the first reason found. `signals` comes from the browser;
 * a missing or malformed report is itself a reason (the page did not finish its checks).
 *
 * Some measurements are ordinary for ordinary people (a phone on roaming, a provider that shares addresses, a
 * traveller's clock). Such a hint refuses nobody by itself; two different ones together do ("combined").
 */
export async function evaluateRegion(conn, signals, { proxycheckKey = "", fetchImpl, cache } = {}) {
  if (isRestrictedConnection(conn)) return "ip";
  if (!signals || typeof signals !== "object") return "no-signals";
  const timeZone = typeof signals.timeZone === "string" ? signals.timeZone : "";
  if (RESTRICTED_TIME_ZONES.has(timeZone)) return "time-zone";
  // The system language says nothing about where the device is now (people abroad use Chinese too): not a reason.
  const hints = new Set();
  // A clock on China's time (UTC+8) behind an IP that is not. Any other difference (New York and Chicago, a roaming
  // phone, a browser that always says UTC) does not point to a restricted region.
  const ipOffset = conn.timezone ? utcOffsetOf(conn.timezone) : null;
  if (signals.utcOffset === UTC8 && ipOffset !== null && ipOffset !== UTC8) {
    // The zone's name was changed or hidden, the clock was not:
    if (timeZone.startsWith("Etc/") || utcOffsetOf(timeZone) !== UTC8) return "time-zone-mismatch";
    hints.add("clock"); // Taipei, Singapore, Manila, Perth … keep the same time
  }
  // WebRTC sometimes shows the address the connection really leaves from; another network can mean a tunnel, but also
  // a provider or company that sends the two through different exits.
  const seen = conn.ip || "";
  const local = !seen || /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:|::ffff:(?:127|10|192\.168)\.)/i.test(seen);
  const from = local ? null : addressPrefix(seen);
  const webrtc = Array.isArray(signals.webrtc) ? signals.webrtc.slice(0, 8).map(addressPrefix) : [];
  if (from && webrtc.some((other) => other && other[0] === from[0] && other !== from)) hints.add("webrtc");
  // Round trip to mainland websites against the round trip to this site: split-routing VPN apps send mainland sites
  // around the tunnel, so those answer at once while this site takes the long way. Taiwan is close by nature.
  const latency = Number(signals.mainlandRtt);
  if (Number.isFinite(latency) && latency > 0 && latency < NEAR_MAINLAND_MS && conn.country !== "TW") {
    const own = typeof signals.siteRtt === "number" && signals.siteRtt > 0 ? signals.siteRtt : null;
    if (own !== null && own - latency >= DETOUR_MS) return "latency";
    if (own === null || own >= NEAR_MAINLAND_MS) hints.add("latency"); // not measured, or a shorter detour (or just a slow line)
  }
  if (hints.size >= 2) return "combined";
  return proxyCheck(seen, proxycheckKey, fetchImpl, cache);
}

// The page a visitor from a restricted region gets instead of any page of the site.
export const restrictedPage = `<!doctype html>
<html lang="zh-Hans">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>暂未在你所在的地区开放</title>
<style>
  html { min-height: 100%; background: radial-gradient(900px 500px at 10% -10%, #3a2a7a55, transparent 60%), #0f1020; }
  body { display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1rem; box-sizing: border-box;
    font: 15px/1.7 "PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif; color: #f3f3ff; }
  main { width: min(28rem, 100%); box-sizing: border-box; padding: 1.75rem; border: 1px solid #2f3366; border-radius: 22px; background: #191b33;
    box-shadow: 0 28px 70px -18px #000a; }
  .kicker { margin: 0; color: #ffcf4a; font-size: 12px; font-weight: 800; letter-spacing: .13em; }
  h1 { margin: .45rem 0 0; font-size: 22px; line-height: 1.3; }
  p { margin: .75rem 0 0; color: #a7a9d6; }
</style>
<main>
  <p class="kicker">Koscher游戏集合 · 访问须知</p>
  <h1>暂未在你所在的地区开放</h1>
  <p>${REGION_MESSAGE}</p>
  <p lang="en">Koscher Games is not available in your region.</p>
  <p lang="de">Koscher Spiele ist in deiner Region nicht verfügbar.</p>
</main>
</html>`;

// The same page during a pause: someone elsewhere learns what to do about it.
export const pausedPage = restrictedPage.replace("</main>", `  <p>如果你不在上述地区：这可能是 VPN 或代理造成的，关闭后约 15 分钟再打开本站。</p>
  <p lang="en">If you are somewhere else, a VPN or proxy may be the cause: turn it off and open the site again in about 15 minutes.</p>
  <p lang="de">Wenn du woanders bist, kann ein VPN oder Proxy der Grund sein: Schalte es aus und öffne die Seite in etwa 15 Minuten noch einmal.</p>
</main>`);
