// GET  /api/region → the current state: { state: "allowed" | "restricted" | "unknown" }.
// POST /api/region { signals } → decide, and hand out a pass (koscher_rg_ok) or a hold (koscher_rg_hold).
// The rules are in lib/region.js; the browser side is portal/shared/region-check.js.
import {
  HOLD_COOKIE, HOLD_TTL, OK_COOKIE, OK_TTL, accessState, connectionOf, cookie, evaluateRegion, makeToken, networkOf
} from "../lib/region.js";

export const config = { runtime: "edge" };

const reply = (body, extra = {}) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...extra }
});

export default async function handler(request) {
  const secret = process.env.REGION_SECRET || "";
  // Without the signing secret no pass can be issued or checked: everyone is refused (fail closed).
  if (!secret) return reply({ state: "restricted", restricted: true, reason: "not-configured" });
  const state = await accessState(request, secret);
  if (request.method !== "POST" || state !== "unknown") return reply({ state, restricted: state !== "allowed" });
  let signals = null;
  try { signals = (await request.json())?.signals ?? null; } catch { signals = null; }
  const conn = connectionOf(request);
  const reason = await evaluateRegion(conn, signals, { proxycheckKey: process.env.PROXYCHECK_KEY || "" });
  if (reason) {
    // A VPN or a restricted-region signal: no pass for 30 days on this browser. A failed lookup only denies this time.
    const extra = reason === "vpn-check-failed" || reason === "no-signals"
      ? {}
      : { "set-cookie": cookie(HOLD_COOKIE, await makeToken(secret, "hold", "x", HOLD_TTL), HOLD_TTL) };
    return reply({ state: "restricted", restricted: true }, extra);
  }
  return reply({ state: "allowed", restricted: false }, { "set-cookie": cookie(OK_COOKIE, await makeToken(secret, "ok", networkOf(conn), OK_TTL), OK_TTL) });
}
