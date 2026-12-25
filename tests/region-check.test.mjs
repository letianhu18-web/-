// The browser side of the region check (portal/shared/region-check.js) in a small stand-in for a browser, talking to
// the real api/region.js: what is remembered, what is asked again, and what is measured.
import { test } from "node:test";
import assert from "node:assert/strict";

const SECRET = "test-secret-for-region-checks";
const region = await import("../lib/region.js");
const { handle } = await import("../api/region.js");

const DE = { country: "DE", timezone: "Europe/Berlin" };
const mapStorage = (map) => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, String(v)); }, removeItem: (k) => { map.delete(k); } });
const browser = () => ({ local: new Map(), session: new Map(), cookies: new Map() });

// One page load. `rtt(url)` is how long a request to a site takes (null: it fails); the clock is simulated: requests
// that run side by side end in the order of their times.
let loads = 0;
async function open(b, { conn = DE, zone = "Europe/Berlin", secret = SECRET, lookup, offline = false, keepsCookies = true, rtt = () => null } = {}) {
  let clock = 0;
  const asked = [], waiting = [];
  const answerIn = (ms) => new Promise((resolve) => {
    waiting.push({ at: clock + ms, resolve });
    if (waiting.length === 1) setImmediate(function next() {
      waiting.sort((a, b) => a.at - b.at);
      const first = waiting[0];
      clock = first.at;
      first.resolve(new Response(""));
      setImmediate(() => { waiting.splice(waiting.indexOf(first), 1); if (waiting.length) next(); });
    });
  });
  const win = {
    localStorage: mapStorage(b.local), sessionStorage: mapStorage(b.session),
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: zone }) }) },
    Date: class { getTimezoneOffset() { return region.utcOffsetOf(zone); } },
    navigator: { languages: ["de"] }, performance: { now: () => clock }, AbortController, setTimeout: () => 0, clearTimeout: () => {},
    fetch: async (url, init = {}) => {
      if (!url.startsWith("/api/")) {
        const ms = rtt(url.split("?")[0]);
        if (ms === null) throw new TypeError("no answer");
        return answerIn(ms);
      }
      if (offline) throw new TypeError("offline");
      asked.push(init.method || "GET");
      const cookie = [...b.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
      const headers = { "x-vercel-ip-country": conn.country, "x-vercel-ip-timezone": conn.timezone, "x-real-ip": "203.0.113.7", cookie };
      const res = await handle(new Request("https://koscher.vercel.app" + url, { method: init.method, headers, body: init.body }),
        { env: { REGION_SECRET: secret, PROXYCHECK_KEY: lookup ? "k" : "" }, redis: null, fetchImpl: lookup });
      const set = (res.headers.get("set-cookie") || "").split(";")[0], eq = set.indexOf("=");
      if (set && keepsCookies) b.cookies.set(set.slice(0, eq), set.slice(eq + 1));
      return res;
    }
  };
  const mod = await import(`../portal/shared/region-check.js?load=${++loads}`);
  return { ...(await mod.checkRegion(win)), asked, onGamePage: mod.localRestriction(win), mod, win };
}
const down = async () => { throw new Error("timeout"); };

test("a clean visitor gets in, and the pass is used from then on", async () => {
  const b = browser();
  const first = await open(b);
  assert.deepEqual([first.restricted, first.state, first.asked], [false, "allowed", ["GET", "POST", "GET"]]);
  const second = await open(b);
  assert.deepEqual([second.state, second.asked], ["allowed", ["GET"]]);
});

for (const [what, broken] of [
  ["a VPN lookup that timed out", { lookup: down }],
  ["a used-up lookup quota", { lookup: async () => Response.json({ status: "denied" }) }],
  ["a missing signing secret", { secret: "" }],
  ["a server that could not be reached", { offline: true }]
]) {
  test(`${what} refuses this once; the next visit gets in`, async () => {
    const b = browser();
    const first = await open(b, broken);
    assert.deepEqual([first.restricted, first.retry], [true, true]);
    assert.deepEqual([b.local.size, b.cookies.size], [0, 0], "nothing is remembered");
    assert.equal((await open(b)).state, "allowed");
  });
}

test("a failure in one tab or on another network leaves an existing pass alone, in the hall and on game pages", async () => {
  const b = browser();
  await open(b);
  assert.equal((await open(b, { conn: { country: "AT", timezone: "Europe/Vienna" }, lookup: down })).restricted, true);
  const back = await open(b);
  assert.deepEqual([back.state, back.onGamePage], ["allowed", null]);
});

test("a device in a restricted time zone is remembered, also when its cookies are gone", async () => {
  const b = browser();
  const first = await open(b, { zone: "Asia/Shanghai", conn: { country: "US", timezone: "America/Los_Angeles" } });
  assert.deepEqual([first.restricted, first.retry], [true, false]);
  assert.equal(b.local.size, 1);
  b.cookies.clear();
  const second = await open(b);
  assert.deepEqual([second.restricted, second.asked, second.onGamePage], [true, ["GET"], "remembered"]);
});

test("refusals kept by the first version no longer count", async () => {
  const b = browser();
  b.local.set("koscher-region-hold", String(Date.now()));
  assert.deepEqual([(await open(b)).state, (await open(b)).onGamePage], ["allowed", null]);
});

test("a tunnel: refused for now, not kept in the browser's storage, over with the pause", async () => {
  const b = browser();
  const split = { rtt: (url) => (url.startsWith("https:") ? 15 : 200) };
  const first = await open(b, split);
  assert.deepEqual([first.restricted, first.retry, b.local.size, [...b.cookies.keys()]], [true, true, 0, [region.PAUSE_COOKIE]]);
  const during = await open(b);
  assert.deepEqual([during.restricted, during.retry, during.asked], [true, true, ["GET"]]);
  b.cookies.set(region.PAUSE_COOKIE, await region.makeToken(SECRET, "pause", "x", 1, Date.now() - 5000));
  assert.equal((await open(b)).state, "allowed");
});

test("this site's round trip is measured beside the mainland one", async () => {
  const { mod, win } = await open(browser(), { rtt: (url) => (url.startsWith("https:") ? 15 : 200) });
  const signals = await mod.collectSignals(win);
  assert.deepEqual([signals.siteRtt, signals.mainlandRtt], [200, 15]);
  assert.equal((await open(browser(), { rtt: () => 15 })).state, "allowed", "everything nearby");
  assert.equal((await open(browser(), { rtt: (url) => (url.startsWith("https:") ? null : 15) })).state, "allowed", "mainland sites blocked");
});

test("a browser that does not keep the pass is told so instead of being sent around", async () => {
  const answer = await open(browser(), { keepsCookies: false });
  assert.deepEqual([answer.restricted, answer.state], [false, "no-cookie"]);
});

test("the hall forwards to the same game at most twice a minute", async () => {
  const { mayForward } = await import("../portal/shared/region-check.js");
  const win = { sessionStorage: mapStorage(new Map()) };
  assert.deepEqual([0, 1e3, 2e3, 3e3].map((t) => mayForward("/a/", win, t)), [true, true, false, false]);
  assert.equal(mayForward("/b/", win, 4e3), true, "another game");
  assert.equal(mayForward("/b/", win, 70e3), true);
  assert.equal(mayForward("/b/", win, 140e3), true, "later again");
  assert.equal(mayForward("/a/", { get sessionStorage() { throw new Error("blocked"); } }), true);
});
