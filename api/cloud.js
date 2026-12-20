// Cloud saves (no accounts: a save code is the key). The browser side is portal/shared/cloud-save.js.
//   POST /api/cloud {action:"create"}                 → { code }
//   POST /api/cloud {action:"check"}  + x-save-code   → { ok }
//   GET  /api/cloud?game=<id>         + x-save-code   → { rev, savedAt, data }
//   PUT  /api/cloud?game=<id>         + x-save-code, body { baseRev, data }
//        → { ok:true, rev, savedAt }  or 409 { ok:false, rev, savedAt, data } when another device saved first
// Like the games, it needs the region pass (lib/region.js).
import { accessState, connectionOf } from "../lib/region.js";
import { GAMES, createSave, normalizeCode, overLimit, readSave, redisFromEnv, saveExists, validData, writeSave } from "../lib/cloud.js";

export const config = { runtime: "edge" };

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" }
});

export async function handle(request, { env = process.env, redis = redisFromEnv(env), now = Date.now() } = {}) {
  const state = await accessState(request, env.REGION_SECRET || "");
  if (state !== "allowed") return json({ error: "region" }, 403);
  if (!redis) return json({ error: "not-configured" }, 503);

  const url = new URL(request.url);
  const who = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || connectionOf(request).country || "unknown";
  try {
    if (request.method === "POST") {
      let body = {};
      try { body = await request.json(); } catch {}
      if (body.action === "create") {
        if (await overLimit(redis, who, "create", 5, now)) return json({ error: "slow-down" }, 429);
        return json({ code: await createSave(redis, now) });
      }
      if (body.action === "check") {
        if (await overLimit(redis, who, "check", 10, now)) return json({ error: "slow-down" }, 429);
        const code = normalizeCode(request.headers.get("x-save-code"));
        return json({ ok: !!code && await saveExists(redis, code), code });
      }
      return json({ error: "bad-request" }, 400);
    }

    const game = url.searchParams.get("game");
    const code = normalizeCode(request.headers.get("x-save-code"));
    if (!GAMES.has(game) || !code) return json({ error: "bad-request" }, 400);
    if (await overLimit(redis, who, "rw", 120, now)) return json({ error: "slow-down" }, 429);
    if (!(await saveExists(redis, code))) return json({ error: "unknown-code" }, 404);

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
