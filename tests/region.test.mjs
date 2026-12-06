// The region rules (lib/region.js), the gate in front of every request (middleware.js) and /api/region.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.REGION_SECRET = "test-secret-for-region-checks";
const region = await import("../lib/region.js");
const { default: middleware } = await import("../middleware.js");
const { default: api } = await import("../api/region.js");

const req = (path, { country = "DE", timezone = "Europe/Berlin", ip = "203.0.113.7", cookie = "", method = "GET", body } = {}) =>
  new Request(`https://koscher.vercel.app${path}`, {
    method,
    headers: { "x-vercel-ip-country": country, "x-vercel-ip-timezone": timezone, "x-real-ip": ip, cookie, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
const berlin = { timeZone: "Europe/Berlin", utcOffset: region.utcOffsetOf("Europe/Berlin"), webrtc: [], mainlandRtt: null, languages: ["zh-CN"] };
const cookieFrom = (res) => (res.headers.get("set-cookie") || "").split(";")[0];

test("tokens: valid, tampered, expired, wrong kind", async () => {
  const s = "k";
  const t = await region.makeToken(s, "ok", "DE-Europe_Berlin", 60);
  assert.deepEqual(await region.readToken(s, t, "ok"), { bind: "DE-Europe_Berlin" });
  assert.equal(await region.readToken(s, t.replace("DE", "US"), "ok"), null);
  assert.equal(await region.readToken("other", t, "ok"), null);
  assert.equal(await region.readToken(s, t, "hold"), null);
  assert.equal(await region.readToken(s, await region.makeToken(s, "ok", "x", 60, Date.now() - 120e3), "ok"), null);
  assert.equal(await region.readToken("", t, "ok"), null);
});

test("evaluateRegion: each reason", async () => {
  const de = { country: "DE", timezone: "Europe/Berlin", ip: "203.0.113.7" };
  for (const c of ["CN", "HK", "MO", ""]) assert.equal(await region.evaluateRegion({ ...de, country: c }, berlin), "ip");
  assert.equal(await region.evaluateRegion(de, null), "no-signals");
  assert.equal(await region.evaluateRegion(de, { ...berlin, timeZone: "Asia/Shanghai" }), "time-zone");
  assert.equal(await region.evaluateRegion(de, { ...berlin, timeZone: "Asia/Hong_Kong" }), "time-zone");
  assert.equal(await region.evaluateRegion(de, { ...berlin, utcOffset: -480 }), "time-zone-mismatch");
  assert.equal(await region.evaluateRegion(de, { ...berlin, webrtc: ["198.51.100.9"] }), "webrtc");
  assert.equal(await region.evaluateRegion(de, { ...berlin, mainlandRtt: 18 }), "latency");
  assert.equal(await region.evaluateRegion({ country: "TW", timezone: "Asia/Taipei", ip: "203.0.113.7" }, { ...berlin, timeZone: "Asia/Taipei", utcOffset: -480, mainlandRtt: 18 }), null);
  assert.equal(await region.evaluateRegion(de, berlin), null, "a simplified-Chinese system abroad is allowed");
  assert.equal(await region.evaluateRegion(de, berlin, { proxycheckKey: "k", fetchImpl: async () => ({ json: async () => ({ "203.0.113.7": { proxy: "yes" } }) }) }), "vpn");
  assert.equal(await region.evaluateRegion(de, berlin, { proxycheckKey: "k", fetchImpl: async () => { throw new Error("down"); } }), "vpn-check-failed");
});

test("middleware: restricted IPs get the notice on every path, the hall included", async () => {
  for (const country of ["CN", "HK", "MO", ""]) {
    for (const path of ["/", "/naiwa-tea/", "/minitrue/js/game.js"]) {
      const res = await middleware(req(path, { country }));
      assert.equal(res.status, 403, `${country} ${path}`);
    }
  }
  assert.match(await (await middleware(req("/", { country: "CN" }))).text(), /暂未在你所在的地区开放/);
});

test("middleware: without a pass the hall opens, a game page goes through the hall, game files are refused", async () => {
  assert.equal((await middleware(req("/"))).headers.get("x-middleware-next"), "1");
  assert.equal((await middleware(req("/_shared/notice.js"))).headers.get("x-middleware-next"), "1");
  const page = await middleware(req("/naiwa-tea/?x=1"));
  assert.equal(page.status, 302);
  assert.equal(new URL(page.headers.get("location")).searchParams.get("go"), "/naiwa-tea/?x=1");
  assert.equal((await middleware(req("/naiwa-tea/js/app.mjs"))).status, 403);
});

test("api + middleware: a clean visitor gets a pass bound to the network; a VPN switch voids it", async () => {
  const res = await api(req("/api/region", { method: "POST", body: { signals: berlin } }));
  assert.equal((await res.json()).state, "allowed");
  const pass = cookieFrom(res);
  assert.match(pass, /^koscher_rg_ok=/);
  assert.equal((await middleware(req("/naiwa-tea/js/app.mjs", { cookie: pass }))).headers.get("x-middleware-next"), "1");
  assert.equal((await middleware(req("/naiwa-tea/js/app.mjs", { cookie: pass, country: "US", timezone: "America/New_York" }))).status, 403);
  assert.equal((await middleware(req("/", { cookie: pass, country: "HK", timezone: "Asia/Hong_Kong" }))).status, 403);
});

test("api: a restricted signal sets a 30-day hold that refuses the whole site", async () => {
  const res = await api(req("/api/region", { method: "POST", body: { signals: { ...berlin, timeZone: "Asia/Shanghai" } } }));
  assert.equal((await res.json()).state, "restricted");
  const hold = cookieFrom(res);
  assert.match(hold, /^koscher_rg_hold=/);
  assert.equal((await middleware(req("/", { cookie: hold }))).status, 403);
  const again = await api(req("/api/region", { method: "POST", cookie: hold, body: { signals: berlin } }));
  assert.equal((await again.json()).state, "restricted");
});

test("api: missing signals deny without a hold; GET only reports", async () => {
  const res = await api(req("/api/region", { method: "POST", body: {} }));
  assert.equal((await res.json()).state, "restricted");
  assert.equal(res.headers.get("set-cookie"), null);
  const get = await api(req("/api/region"));
  assert.equal((await get.json()).state, "unknown");
  assert.equal(get.headers.get("set-cookie"), null);
});

test("fail closed without the signing secret", async () => {
  const saved = process.env.REGION_SECRET;
  process.env.REGION_SECRET = "";
  try {
    assert.equal((await (await api(req("/api/region", { method: "POST", body: { signals: berlin } }))).json()).state, "restricted");
    assert.equal((await middleware(req("/naiwa-tea/js/app.mjs"))).status, 403);
  } finally {
    process.env.REGION_SECRET = saved;
  }
});
