// Who may open Koscher游戏集合. Shared by middleware.js (every request) and api/region.js (the check).
// Ported from the reference game hall (Yaozhai61/taopao-game-hall: worker/game-access.js) to Vercel.
//
// The site is not offered in mainland China, Hong Kong or Macau (Taiwan is not included).
// Fail closed: game pages need a pass. The hall asks for one with POST /api/region, sending what the browser
// can measure (portal/shared/region-check.js); the server adds what it knows about the connection and decides.
// Two signed, HttpOnly cookies carry the answer:
//   koscher_rg_ok    a pass, tied to the country and time zone Vercel sees for the IP, for 7 days:
//                    switching on a VPN usually changes them and the pass no longer counts.
//   koscher_rg_hold  "seen from a restricted region or through a VPN": refuses any new pass for 30 days.

export const BLOCKED_COUNTRIES = new Set(["CN", "HK", "MO"]);
export const RESTRICTED_TIME_ZONES = new Set([
  "Asia/Shanghai", "Asia/Chongqing", "Asia/Chungking", "Asia/Harbin", "Asia/Urumqi", "Asia/Kashgar", "PRC",
  "Asia/Hong_Kong", "Hongkong", "Asia/Macau", "Asia/Macao"
]);
export const OK_COOKIE = "koscher_rg_ok";
export const HOLD_COOKIE = "koscher_rg_hold";
const DAY = 86400;
export const OK_TTL = 7 * DAY;
export const HOLD_TTL = 30 * DAY;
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

/** The network a pass is tied to: country and IP time zone, as Vercel sees them. */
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

/** "allowed" (a valid pass for this network), "restricted" or "unknown" (no pass yet). */
export async function accessState(request, secret) {
  const conn = connectionOf(request);
  if (isRestrictedConnection(conn)) return "restricted";
  if (await readToken(secret, readCookie(request, HOLD_COOKIE), "hold")) return "restricted";
  const pass = await readToken(secret, readCookie(request, OK_COOKIE), "ok");
  return pass && pass.bind === networkOf(conn) ? "allowed" : "unknown";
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

/** Optional: a VPN/proxy lookup at proxycheck.io when PROXYCHECK_KEY is set. Fails closed when it cannot answer. */
async function proxyCheck(ip, key, fetchImpl = fetch) {
  if (!key || !ip) return null;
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
 * The decision for one visitor: null (allowed) or the first reason found. `signals` comes from the browser;
 * a missing or malformed report is itself a reason (the page did not finish its checks).
 */
export async function evaluateRegion(conn, signals, { proxycheckKey = "", fetchImpl } = {}) {
  if (isRestrictedConnection(conn)) return "ip";
  if (!signals || typeof signals !== "object") return "no-signals";
  const timeZone = typeof signals.timeZone === "string" ? signals.timeZone : "";
  if (RESTRICTED_TIME_ZONES.has(timeZone)) return "time-zone";
  // The system language says nothing about where the device is now (people abroad use Chinese too): not a reason.
  // The device clock against the clock where the IP is: a different UTC offset means the traffic leaves elsewhere.
  const clientOffset = Number(signals.utcOffset);
  if (conn.timezone && Number.isFinite(clientOffset)) {
    const ipOffset = utcOffsetOf(conn.timezone);
    if (ipOffset !== null && ipOffset !== clientOffset) return "time-zone-mismatch";
  }
  // WebRTC sometimes shows the address the connection really leaves from; a different one means a tunnel.
  const seen = conn.ip || "";
  const webrtc = Array.isArray(signals.webrtc) ? signals.webrtc.slice(0, 8).map(String) : [];
  const sameFamily = (ip) => ip.includes(":") === seen.includes(":");
  const local = !seen || /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:|::ffff:(?:127|10|192\.168)\.)/i.test(seen);
  if (!local && webrtc.some((ip) => sameFamily(ip) && ip !== seen)) return "webrtc";
  // Round trip to mainland websites: under ~40 ms the device sits in or right next to mainland China,
  // whatever the IP says (split-routing VPN apps send mainland sites around the tunnel). Taiwan is that close too.
  const latency = Number(signals.mainlandRtt);
  if (Number.isFinite(latency) && latency > 0 && latency < 40 && conn.country !== "TW") return "latency";
  return proxyCheck(seen, proxycheckKey, fetchImpl);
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
