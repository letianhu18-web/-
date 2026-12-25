// Cloud saves (no accounts: a save code is the key). The browser side is portal/shared/cloud-save.js.
//   POST /api/cloud {action:"create"}                 → { code }
//   POST /api/cloud {action:"check"}  + x-save-code   → { ok }
//   GET  /api/cloud?game=<id>         + x-save-code   → { rev, savedAt, data }
//   PUT  /api/cloud?game=<id>         + x-save-code, body { baseRev, data }
//        → { ok:true, rev, savedAt }  or 409 { ok:false, rev, savedAt, data } when another device saved first
// Too many requests: 429 { error:"slow-down" } with Retry-After (the limits are in lib/cloud.js).
// Like the games, it needs the region pass (lib/region.js).
import { OK_COOKIE, accessState, connectionOf, readCookie } from "../lib/region.js";
import { GAMES, LIMITS, codeId, createSave, normalizeCode, overLimit, readSave, redisFromEnv, saveExists, secondsLeft, validData, writeSave } from "../lib/cloud.js";

export const config = { runtime: "edge" };

const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", ...extra }
});

export async function handle(request, { env = process.env, redis = redisFromEnv(env), now = Date.now() } = {}) {
  const state = await accessState(request, env.REGION_SECRET || "");
  if (state !== "allowed") return json({ error: "region" }, 403);
  if (!redis) return json({ error: "not-configured" }, 503);

  const url = new URL(request.url);
  // Vercel always names the address. Should it be missing, the pass stands in for it: never one count for a whole country.
  const who = connectionOf(request).ip || `pass-${(await codeId(readCookie(request, OK_COOKIE))).slice(0, 24)}`;
  const tooMany = (bucket, id = who) => overLimit(redis, id, bucket, LIMITS[bucket].max, now, LIMITS[bucket].window);
  const slowDown = (bucket) => json({ error: "slow-down" }, 429, { "retry-after": String(secondsLeft(LIMITS[bucket].window, now)) });
  try {
    if (request.method === "POST") {
      let body = {};
      try { body = await request.json(); } catch {}
      if (body.action === "create") {
        if (await tooMany("create")) return slowDown("create");
        return json({ code: await createSave(redis, now) });
      }
      if (body.action === "check") {
        if (await tooMany("check")) return slowDown("check");
        const code = normalizeCode(request.headers.get("x-save-code"));
        return json({ ok: !!code && await saveExists(redis, code), code });
      }
      return json({ error: "bad-request" }, 400);
    }

    const game = url.searchParams.get("game");
    const code = normalizeCode(request.headers.get("x-save-code"));
    if (!GAMES.has(game) || !code) return json({ error: "bad-request" }, 400);
    if (await tooMany("rw")) return slowDown("rw");
    if (!(await saveExists(redis, code))) return json({ error: "unknown-code" }, 404);
    if (await tooMany("save", await codeId(code))) return slowDown("save");

    if (request.method === "GET") return json(await readSave(redis, code, game));
    if (request.method === "PUT") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "bad-request" }, 400); }
      const baseRev = Number(body?.baseRev);
      if (!Number.isSafeInteger(baseRev) || baseRev < 0 || !validData(body?.data)) return json({ error: "bad-request" }, 400);
      const { ok, save } = await writeSave(redis, code, game, baseRev, body.data, now);
      return ok ? json({ ok: true, rev: save.rev, savedAt: save.savedAt }) : json({ ok: false, ...save }, 409);
    }
    return json({ error: "method" }, 405);
  } catch {
    return json({ error: "storage" }, 502);
  }
}

export default (request) => handle(request);
