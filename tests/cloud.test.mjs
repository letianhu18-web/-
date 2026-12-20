// Cloud saves: lib/cloud.js and api/cloud.js against an in-memory stand-in for Upstash Redis.
import { test } from "node:test";
import assert from "node:assert/strict";

const cloud = await import("../lib/cloud.js");
const region = await import("../lib/region.js");
const { handle } = await import("../api/cloud.js");

// Just enough Redis: the commands lib/cloud.js sends, with the compare-and-set script done in JS.
function fakeRedis() {
  const db = new Map();
  const redis = async (cmd, ...args) => {
    switch (cmd) {
      case "SET": { const [k, v, ...opt] = args; if (opt.includes("NX") && db.has(k)) return null; db.set(k, v); return "OK"; }
      case "GET": return db.get(args[0]) ?? null;
      case "EXISTS": return db.has(args[0]) ? 1 : 0;
      case "INCR": { const n = Number(db.get(args[0]) || 0) + 1; db.set(args[0], String(n)); return n; }
      case "EXPIRE": return 1;
      case "EVAL": {
        const [, , key, , baseRev, data, now] = args;
        const cur = db.get(key); const rev = cur ? JSON.parse(cur).rev : 0;
        if (rev !== Number(baseRev)) return [0, cur || ""];
        const doc = JSON.stringify({ rev: rev + 1, savedAt: Number(now), data: JSON.parse(data) });
        db.set(key, doc); return [1, doc];
      }
      default: throw new Error("unexpected " + cmd);
    }
  };
  return { redis, db };
}

const SECRET = "test-secret";
const env = { REGION_SECRET: SECRET };
async function req(method, path, { code, body, pass = true, ip = "203.0.113.7" } = {}) {
  const headers = { "x-vercel-ip-country": "DE", "x-vercel-ip-timezone": "Europe/Berlin", "x-real-ip": ip };
  if (pass) headers.cookie = `${region.OK_COOKIE}=${await region.makeToken(SECRET, "ok", "DE-Europe_Berlin", 60)}`;
  if (code) headers["x-save-code"] = code;
  if (body) headers["content-type"] = "application/json";
  return new Request("https://koscher.vercel.app" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
}

test("codes: 16 symbols in four groups, typed forms are accepted, junk is refused", () => {
  const code = cloud.makeCode();
  assert.match(code, /^[2-9A-HJ-NP-Z]{4}(-[2-9A-HJ-NP-Z]{4}){3}$/);
  assert.equal(cloud.normalizeCode(code.toLowerCase().replace(/-/g, " ")), code);
  assert.equal(cloud.normalizeCode("ABCD-EFGH-JKMN-PQR"), null);
  assert.equal(cloud.normalizeCode("ABCD-EFGH-JKMN-PQR0"), null, "0 is not in the alphabet");
  assert.equal(cloud.normalizeCode(null), null);
});

test("the database never holds the code itself", async () => {
  const { redis, db } = fakeRedis();
  const code = await cloud.createSave(redis);
  await cloud.writeSave(redis, code, "naiwa-tea", 0, { a: "1" });
  for (const k of db.keys()) assert.ok(!k.includes(code) && !k.includes(code.replace(/-/g, "")));
});

test("save data: flat string maps within the size limit only", () => {
  assert.ok(cloud.validData({ a: "1", b: null }));
  assert.ok(!cloud.validData([]));
  assert.ok(!cloud.validData({ a: 1 }));
  assert.ok(!cloud.validData({ a: { b: "c" } }));
  assert.ok(!cloud.validData({ a: "x".repeat(cloud.MAX_SAVE_BYTES) }));
});

test("api: create, read, write, and a stale write comes back as 409 with the newer save", async () => {
  const { redis } = fakeRedis();
  const created = await (await handle(await req("POST", "/api/cloud", { body: { action: "create" } }), { env, redis })).json();
  const code = created.code;
  assert.ok(cloud.normalizeCode(code));

  const check = await (await handle(await req("POST", "/api/cloud", { code: code.toLowerCase(), body: { action: "check" } }), { env, redis })).json();
  assert.deepEqual([check.ok, check.code], [true, code]);

  let r = await handle(await req("GET", "/api/cloud?game=naiwa-tea", { code }), { env, redis });
  assert.deepEqual(await r.json(), { rev: 0, savedAt: 0, data: null });

  r = await handle(await req("PUT", "/api/cloud?game=naiwa-tea", { code, body: { baseRev: 0, data: { k: "day 3" } } }), { env, redis, now: 1000 });
  assert.deepEqual(await r.json(), { ok: true, rev: 1, savedAt: 1000 });

  // A second device that still thinks the save is at revision 0 is told about revision 1.
  r = await handle(await req("PUT", "/api/cloud?game=naiwa-tea", { code, body: { baseRev: 0, data: { k: "day 9" } } }), { env, redis });
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), { ok: false, rev: 1, savedAt: 1000, data: { k: "day 3" } });

  r = await handle(await req("GET", "/api/cloud?game=naiwa-tea", { code }), { env, redis });
  assert.deepEqual((await r.json()).data, { k: "day 3" });
});

test("api: unknown codes, unknown games, no region pass, no storage", async () => {
  const { redis } = fakeRedis();
  const stranger = cloud.makeCode();
  assert.equal((await handle(await req("GET", "/api/cloud?game=naiwa-tea", { code: stranger }), { env, redis })).status, 404);
  const check = await (await handle(await req("POST", "/api/cloud", { code: stranger, body: { action: "check" } }), { env, redis })).json();
  assert.equal(check.ok, false);
  const code = await cloud.createSave(redis);
  assert.equal((await handle(await req("GET", "/api/cloud?game=not-a-game", { code }), { env, redis })).status, 400);
  assert.equal((await handle(await req("GET", "/api/cloud?game=naiwa-tea", { code, pass: false }), { env, redis })).status, 403);
  assert.equal((await handle(await req("GET", "/api/cloud?game=naiwa-tea", { code }), { env, redis: null })).status, 503);
});

test("api: guessing codes is rate-limited per address", async () => {
  const { redis } = fakeRedis();
  let last;
  for (let i = 0; i < 11; i++) last = await handle(await req("POST", "/api/cloud", { code: cloud.makeCode(), body: { action: "check" } }), { env, redis, now: 5000 });
  assert.equal(last.status, 429);
});
