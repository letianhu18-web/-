// The region rules (lib/region.js), the gate in front of every request (middleware.js) and /api/region.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.REGION_SECRET = "test-secret-for-region-checks";
const region = await import("../lib/region.js");
const { default: middleware } = await import("../middleware.js");
const { default: api, handle } = await import("../api/region.js");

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
  assert.equal(await region.evaluateRegion(de, { ...berlin, mainlandRtt: 18, siteRtt: 190 }), "latency", "mainland sites around the tunnel, this site through it");
  assert.equal(await region.evaluateRegion(de, { ...berlin, mainlandRtt: 18, webrtc: ["198.51.100.9"] }), "combined");
  assert.equal(await region.evaluateRegion({ country: "TW", timezone: "Asia/Taipei", ip: "203.0.113.7" }, { ...berlin, timeZone: "Asia/Taipei", utcOffset: -480, mainlandRtt: 18, siteRtt: 190 }), null);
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
  assert.match(hold, /^koscher_rg_hold2=/);
  assert.match(res.headers.get("set-cookie"), /Max-Age=2592000;/);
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

// ---- Ordinary visitors who used to be refused for 30 days ----------------------------------------------------------
const off = region.utcOffsetOf;
const device = (timeZone, extra = {}) => ({ timeZone, utcOffset: off(timeZone), webrtc: [], mainlandRtt: null, siteRtt: null, languages: ["de"], ...extra });
const post = (signals, conn = {}) => api(req("/api/region", { method: "POST", body: { signals }, ...conn }));
const US = { country: "US", timezone: "America/New_York" };
const CHICAGO = { country: "US", timezone: "America/Chicago" };
const passes = (res) => res.headers.get("x-middleware-next") === "1";

for (const [who, conn, signals] of [
  ["a New York phone whose IP is placed in Chicago", CHICAGO, device("America/New_York")],
  ["a German SIM on roaming in Tokyo", {}, device("Asia/Tokyo")],
  ["a browser that always says UTC", {}, device("Atlantic/Reykjavik")],
  ["a broken clock report", {}, device("Europe/Berlin", { utcOffset: null })],
  ["a Taipei laptop in Berlin", {}, device("Asia/Taipei")],
  ["a provider that sends WebRTC through another shared address", {}, device("Europe/Berlin", { webrtc: ["203.0.99.8"] })],
  ["a company with a second exit in another network", {}, device("Europe/Berlin", { webrtc: ["198.51.100.9"] })],
  ["the same IPv6 address in another spelling", { ip: "2001:db8::1" }, device("Europe/Berlin", { webrtc: ["2001:0DB8:0:0:0:0:0:1"] })],
  ["another IPv6 address of the same line", { ip: "2001:db8:1:2::a" }, device("Europe/Berlin", { webrtc: ["2001:db8:1:3::b"] })],
  ["a visitor in Seoul, close to the mainland", { country: "KR", timezone: "Asia/Seoul" }, device("Asia/Seoul", { mainlandRtt: 35, siteRtt: 30 })],
  ["a mainland site answering from a node nearby", {}, device("Europe/Berlin", { mainlandRtt: 12, siteRtt: 25 })],
  ["the same with a slowish line to this site", {}, device("Europe/Berlin", { mainlandRtt: 12, siteRtt: 60 })]
]) {
  test(`let in: ${who}`, async () => {
    const res = await post(signals, conn);
    assert.equal((await res.json()).state, "allowed");
    assert.match(cookieFrom(res), /^koscher_rg_ok=/);
  });
}

test("still refused: what does point to a restricted region", async () => {
  const de = { country: "DE", timezone: "Europe/Berlin", ip: "203.0.113.7" };
  const reason = (signals, conn = de) => region.evaluateRegion(conn, signals);
  for (const zone of region.RESTRICTED_TIME_ZONES) assert.equal(await reason(device(zone)), "time-zone", zone);
  for (const timeZone of ["Europe/Berlin", "", "Etc/GMT-8", "not a zone"]) assert.equal(await reason(device("Europe/Berlin", { timeZone, utcOffset: -480 })), "time-zone-mismatch", `China's time under the name "${timeZone}"`);
  assert.equal(await reason(device("Asia/Tokyo", { mainlandRtt: 15, siteRtt: 80 }), { ...de, country: "JP", timezone: "Asia/Tokyo" }), "latency");
  // two different hints together
  assert.equal(await reason(device("Asia/Taipei", { webrtc: ["198.51.100.9"] })), "combined");
  assert.equal(await reason(device("Asia/Singapore", { mainlandRtt: 20 })), "combined");
  assert.equal(await reason(device("Europe/Berlin", { mainlandRtt: 20, webrtc: ["198.51.100.9"] })), "combined");
  assert.equal(await reason(device("Europe/Berlin", { mainlandRtt: 15, siteRtt: 60, webrtc: ["198.51.100.9"] })), "combined", "a short detour is a hint");
  assert.equal(await reason(device("Europe/Berlin", { mainlandRtt: 15, siteRtt: 25, webrtc: ["198.51.100.9"] })), null, "everything nearby is none");
  // the same hint twice is still one hint
  assert.equal(await reason(device("Europe/Berlin", { webrtc: ["198.51.100.9", "192.0.2.4"] })), null);
});

test("a restricted IP is refused with any cookies and any report", async () => {
  const pass = cookieFrom(await post(berlin));
  for (const country of ["CN", "HK", "MO", ""]) {
    assert.equal((await middleware(req("/", { country, cookie: pass }))).status, 403, country);
    const res = await post(berlin, { country, cookie: pass });
    assert.equal((await res.json()).state, "restricted", country);
    assert.equal(res.headers.get("set-cookie"), null, country);
  }
});

test("a pause: refused everywhere, not asked again at once, over after 15 minutes", async () => {
  const tunnel = device("Europe/Berlin", { mainlandRtt: 18, siteRtt: 190 });
  const res = await post(tunnel);
  const answer = await res.json();
  assert.deepEqual([answer.state, answer.retry, answer.remember], ["restricted", true, undefined]);
  assert.match(res.headers.get("set-cookie"), /^koscher_rg_pause=.*Max-Age=900;/);
  const pause = cookieFrom(res);
  for (const path of ["/", "/naiwa-tea/", "/naiwa-tea/js/app.mjs"]) assert.equal((await middleware(req(path, { cookie: pause }))).status, 403, path);
  assert.match(await (await middleware(req("/", { cookie: pause }))).text(), /15 分钟.*in about 15 minutes.*15 Minuten/s);
  assert.equal((await (await post(berlin, { cookie: pause })).json()).state, "restricted", "a new report does not shorten it");
  const old = `${region.PAUSE_COOKIE}=${await region.makeToken(process.env.REGION_SECRET, "pause", "x", region.PAUSE_TTL, Date.now() - region.PAUSE_TTL * 1000)}`;
  assert.ok(passes(await middleware(req("/", { cookie: old }))));
  assert.equal((await (await post(berlin, { cookie: old })).json()).state, "allowed");
  // nobody can make one up, or use one kind of cookie for another
  assert.ok(passes(await middleware(req("/", { cookie: `${region.HOLD_COOKIE}=${pause.split("=")[1]}` }))));
  assert.equal((await middleware(req("/naiwa-tea/js/app.mjs", { cookie: `${region.OK_COOKIE}=${pause.split("=")[1]}` }))).status, 403);
});

test("a pass survives an IP that moves within the country, and a pause picked up elsewhere; a hold beats it", async () => {
  const pass = cookieFrom(await post(device("America/New_York"), US));
  for (const conn of [US, CHICAGO, { country: "US", timezone: "" }]) assert.ok(passes(await middleware(req("/naiwa-tea/js/app.mjs", { cookie: pass, ...conn }))), conn.timezone);
  assert.equal((await middleware(req("/naiwa-tea/js/app.mjs", { cookie: pass }))).status, 403, "another country needs a new check");
  const pause = cookieFrom(await post(device("America/New_York", { mainlandRtt: 18, siteRtt: 190 })));
  assert.equal((await middleware(req("/", { cookie: `${pass}; ${pause}` }))).status, 403, "paused where the pass does not count");
  assert.ok(passes(await middleware(req("/naiwa-tea/js/app.mjs", { cookie: `${pass}; ${pause}`, ...US }))));
  const hold = cookieFrom(await post(device("Asia/Shanghai")));
  assert.equal((await middleware(req("/", { cookie: `${pass}; ${hold}`, ...US }))).status, 403);
});

test("refusals under the first rules no longer count; passes from before still do", async () => {
  const secret = process.env.REGION_SECRET;
  const old = `koscher_rg_hold=${await region.makeToken(secret, "hold", "x", region.HOLD_TTL)}`;
  assert.ok(passes(await middleware(req("/", { cookie: old }))));
  assert.equal((await (await post(device("Asia/Shanghai"), { cookie: old })).json()).state, "restricted", "checked again, and refused again for a reason that stands");
  assert.ok(passes(await middleware(req("/naiwa-tea/js/app.mjs", { cookie: `koscher_rg_ok=${await region.makeToken(secret, "ok", "DE-Europe_Berlin", 60)}` }))));
});

test("ten thousand file requests with a pass: none refused", async () => {
  const cookie = cookieFrom(await post(berlin));
  const answers = await Promise.all(Array.from({ length: 10000 }, () => middleware(req("/naiwa-tea/js/app.mjs", { cookie }))));
  assert.ok(answers.every(passes));
});

// ---- The optional VPN lookup ---------------------------------------------------------------------------------------
function lookups(answer) {
  const db = new Map(), asked = [];
  const redis = async (cmd, key, ...rest) => {
    if (cmd === "GET") return db.get(key) ?? null;
    if (cmd === "SET") { db.set(key, rest[0]); return "OK"; }
    if (cmd === "INCR") { db.set(key, (db.get(key) || 0) + 1); return db.get(key); }
    if (cmd === "EXPIRE") return 1;
    throw new Error("unexpected " + cmd);
  };
  const env = { REGION_SECRET: process.env.REGION_SECRET, PROXYCHECK_KEY: "k" };
  const ask = async (opt = {}) => {
    const { ip = "203.0.113.7", store = redis, now } = opt;
    const fetchImpl = async () => { asked.push(ip); return Response.json(await answer(ip)); };
    return handle(req("/api/region", { method: "POST", ip, body: { signals: berlin } }), { env, redis: store, fetchImpl, ...(now ? { now } : {}) });
  };
  return { ask, asked, db };
}
const clean = (ip) => ({ [ip]: { proxy: "no", type: "Residential" } });

test("lookup: one answer serves a whole address, and the address itself is not stored", async () => {
  const { ask, asked, db } = lookups(clean);
  for (let i = 0; i < 50; i++) assert.equal((await (await ask()).json()).state, "allowed");
  assert.equal(asked.length, 1);
  await ask({ ip: "203.0.113.8" });
  assert.equal(asked.length, 2, "another address is asked for itself");
  assert.ok(![...db.keys()].some((k) => k.includes("203.0.113")));
});

test("lookup: a VPN is refused every time, with a pause and not a hold", async () => {
  const { ask, asked } = lookups((ip) => ({ [ip]: { proxy: "yes", type: "VPN" } }));
  for (let i = 0; i < 3; i++) {
    const res = await ask();
    assert.equal((await res.json()).state, "restricted");
    assert.match(cookieFrom(res), /^koscher_rg_pause=/);
  }
  assert.equal(asked.length, 1);
});

test("lookup: a failure or a used-up quota refuses this once and is over when the service is back", async () => {
  let up = false;
  const { ask } = lookups((ip) => (up ? clean(ip) : { status: "denied" }));
  const res = await ask();
  const answer = await res.json();
  assert.deepEqual([answer.state, answer.retry, answer.remember, res.headers.get("set-cookie")], ["restricted", true, undefined, null]);
  up = true;
  assert.equal((await (await ask()).json()).state, "allowed");
});

test("lookup: one address cannot use up the quota, even all at once while no answer is known", async () => {
  const { ask, asked } = lookups(() => ({ status: "denied" }));
  await Promise.all(Array.from({ length: 200 }, () => ask({ now: 60e3 })));
  assert.equal(asked.length, 20);
  await ask({ now: 120e3 });
  assert.equal(asked.length, 21, "a minute later it is asked again");
});

test("lookup: works without the database, and when the database is down or hangs", async () => {
  for (const store of [null, async () => { throw new Error("down"); }, () => new Promise(() => {})]) {
    const { ask, asked } = lookups(clean);
    assert.equal((await (await ask({ store })).json()).state, "allowed");
    assert.equal(asked.length, 1);
  }
});
