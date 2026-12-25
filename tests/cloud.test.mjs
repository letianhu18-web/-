// Cloud saves: lib/cloud.js and api/cloud.js against an in-memory stand-in for Upstash Redis.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeRedis } from "./fake-redis.mjs";

const cloud = await import("../lib/cloud.js");
const region = await import("../lib/region.js");
const { handle } = await import("../api/cloud.js");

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

// ---- limits --------------------------------------------------------------------------------------------------------
const create = async (redis, opt = {}) => handle(await req("POST", "/api/cloud", { ...opt, body: { action: "create" } }), { env, redis, now: opt.now ?? 0 });
const put = async (redis, code, baseRev, opt = {}) => handle(await req("PUT", "/api/cloud?game=naiwa-tea", { ...opt, code, body: { baseRev, data: { a: String(baseRev) } } }), { env, redis, now: opt.now ?? 0 });
const get = async (redis, code, opt = {}) => handle(await req("GET", "/api/cloud?game=naiwa-tea", { ...opt, code }), { env, redis, now: opt.now ?? 0 });

test("api: guessing codes is rate-limited per address, by check and by reading", async () => {
  const { redis } = fakeRedis();
  const guess = async (now, ip) => (await handle(await req("POST", "/api/cloud", { code: cloud.makeCode(), ip, body: { action: "check" } }), { env, redis, now })).status;
  for (let i = 0; i < 60; i++) assert.equal(await guess(5000), 200);
  assert.equal(await guess(5000), 429);
  assert.equal(await guess(599e3), 429, "until the ten minutes are over");
  assert.equal(await guess(5000, "203.0.113.8"), 200, "another address is not affected");
  assert.equal(await guess(600e3), 200);
  let refused = 0;
  for (let i = 0; i < 700; i++) if ((await get(redis, cloud.makeCode())).status === 429) refused++;
  assert.equal(refused, 100);
});

test("api: a class behind one address creates its codes, enters them and plays", async () => {
  const { redis } = fakeRedis();
  const codes = [];
  for (let i = 0; i < 30; i++) codes.push((await (await create(redis)).json()).code);
  assert.ok(codes.every(Boolean));
  for (const code of codes) assert.equal((await (await handle(await req("POST", "/api/cloud", { code, body: { action: "check" } }), { env, redis, now: 0 })).json()).ok, true);
  // the tea shop at its busiest: a save every 3 seconds, for each of them
  for (let k = 0; k < 19; k++) for (const code of codes) assert.equal((await put(redis, code, k, { now: k * 3000 })).status, 200);
});

test("api: one player going wild is stopped at the code, the others on the network play on", async () => {
  const { redis } = fakeRedis();
  const wild = await cloud.createSave(redis), calm = await cloud.createSave(redis);
  const seen = [];
  for (let i = 0; i < 100; i++) seen.push((await get(redis, wild)).status);
  assert.deepEqual([seen.filter((s) => s === 200).length, seen.filter((s) => s === 429).length], [60, 40]);
  assert.equal((await get(redis, wild, { ip: "203.0.113.99" })).status, 429, "another address does not help");
  assert.equal((await put(redis, calm, 0)).status, 200);
  assert.equal((await get(redis, wild, { now: 60e3 })).status, 200, "over with the minute, however often it was tried");
});

test("api: one address is stopped too, whatever codes it uses, and cannot collect codes without end", async () => {
  const { redis } = fakeRedis();
  const codes = await Promise.all(Array.from({ length: 20 }, () => cloud.createSave(redis)));
  const flood = await Promise.all(Array.from({ length: 1000 }, (_, i) => get(redis, codes[i % 20])));
  assert.equal(flood.filter((r) => r.status === 200).length, 600);
  const made = await Promise.all(Array.from({ length: 100 }, () => create(redis)));
  assert.equal(made.filter((r) => r.status === 200).length, 30);
});

test("api: 429 says when to come back, and every counter expires", async () => {
  const ttl = new Map(), { redis: plain } = fakeRedis();
  const redis = async (cmd, ...args) => { if (cmd === "EXPIRE") ttl.set(args[0], args[1]); return plain(cmd, ...args); };
  for (let i = 0; i < 30; i++) await create(redis, { now: 90e3 });
  const res = await create(redis, { now: 90e3 });
  assert.deepEqual([res.status, res.headers.get("retry-after"), await res.json()], [429, "510", { error: "slow-down" }]);
  const code = await cloud.createSave(redis);
  for (let i = 0; i < 60; i++) await get(redis, code, { now: 90e3 });
  assert.equal((await get(redis, code, { now: 90e3 })).headers.get("retry-after"), "30");
  const counters = [...ttl].map(([k, t]) => [k.split(":")[1], t]);
  assert.deepEqual(Object.fromEntries(counters), { create: 610, rw: 70, save: 70 });
});

test("api: without an address header, strangers do not share one count", async () => {
  const { redis } = fakeRedis();
  const from = async (ttl) => {
    const r = await req("POST", "/api/cloud", { body: { action: "create" }, pass: false });
    r.headers.delete("x-real-ip");
    r.headers.set("cookie", `${region.OK_COOKIE}=${await region.makeToken(SECRET, "ok", "DE-Europe_Berlin", ttl)}`);
    return (await handle(r, { env, redis, now: 0 })).status;
  };
  for (let i = 0; i < 30; i++) assert.equal(await from(1000), 200);
  assert.equal(await from(1000), 429);
  assert.equal(await from(2000), 200);
});
