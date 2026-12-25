// GET  /api/region → the current state: { state: "allowed" | "restricted" | "unknown" }.
// POST /api/region { signals } → decide, and hand out a pass (koscher_rg_ok), a hold (koscher_rg_hold2) or a pause (koscher_rg_pause).
// A refusal also says { retry: true } when asking again later can change the answer, and { remember: true } when the
// browser should keep it (only together with a hold).
// The rules are in lib/region.js; the browser side is portal/shared/region-check.js.
import {
  HOLD_COOKIE, HOLD_TTL, OK_COOKIE, OK_TTL, PAUSE_COOKIE, PAUSE_TTL, accessState, connectionOf, cookie, evaluateRegion, keyedHash, makeToken, memoryOf, networkOf
} from "../lib/region.js";
import { overLimit, redisFromEnv } from "../lib/cloud.js";

export const config = { runtime: "edge" };

const LOOKUP_TTL = 6 * 3600; // how long a proxycheck.io answer for an address is good for
const LOOKUPS_PER_MINUTE = 20; // for one address, while no answer is known yet

const reply = (body, extra = {}) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...extra }
});

/**
 * Remembers proxycheck.io answers in the cloud-save database, under a keyed hash: the address itself is not stored.
 * When the database is slow or down, the lookup simply happens as if nothing were remembered.
 */
function lookupCache(redis, secret, now) {
  if (!redis) return null;
  const soon = (promise, otherwise) => {
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, 800, otherwise); });
    return Promise.race([promise.catch(() => otherwise), late]).finally(() => clearTimeout(timer));
  };
  const idOf = (ip) => keyedHash(secret, `ip.${ip}`);
  return {
    get: async (ip) => soon(redis("GET", `ks-vpn:${await idOf(ip)}`), null),
    set: async (ip, verdict) => soon(redis("SET", `ks-vpn:${await idOf(ip)}`, verdict, "EX", LOOKUP_TTL), null),
    mayAsk: async (ip) => !(await soon(overLimit(redis, await idOf(ip), "vpn", LOOKUPS_PER_MINUTE, now), false))
  };
}

export async function handle(request, { env = process.env, redis = redisFromEnv(env), now = Date.now(), fetchImpl } = {}) {
  const secret = env.REGION_SECRET || "";
  // Without the signing secret no pass can be issued or checked: everyone is refused (fail closed).
  if (!secret) return reply({ state: "restricted", restricted: true, retry: true, reason: "not-configured" });
  const state = await accessState(request, secret);
  if (state === "paused") return reply({ state: "restricted", restricted: true, retry: true });
  if (request.method !== "POST" || state !== "unknown") return reply({ state, restricted: state !== "allowed" });
  let signals = null;
  try { signals = (await request.json())?.signals ?? null; } catch { signals = null; }
  const conn = connectionOf(request);
  const proxycheckKey = env.PROXYCHECK_KEY || "";
  const reason = await evaluateRegion(conn, signals, { proxycheckKey, fetchImpl, cache: proxycheckKey ? lookupCache(redis, secret, now) : null });
  const issue = async (name, kind, bind, ttl) => ({ "set-cookie": cookie(name, await makeToken(secret, kind, bind, ttl), ttl) });
  if (!reason) return reply({ state: "allowed", restricted: false }, await issue(OK_COOKIE, "ok", networkOf(conn), OK_TTL));
  const memory = memoryOf(reason);
  if (memory === "hold") return reply({ state: "restricted", restricted: true, remember: true }, await issue(HOLD_COOKIE, "hold", "x", HOLD_TTL));
  return reply({ state: "restricted", restricted: true, retry: true }, memory === "pause" ? await issue(PAUSE_COOKIE, "pause", "x", PAUSE_TTL) : {});
}

// Named one by one, so they are read the same way as in middleware.js.
export default (request) => handle(request, { env: { ...process.env, REGION_SECRET: process.env.REGION_SECRET, PROXYCHECK_KEY: process.env.PROXYCHECK_KEY } });
