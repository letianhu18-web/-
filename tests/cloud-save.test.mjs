// The browser side of cloud saves (portal/shared/cloud-save.js): what happens when the server asks to slow down.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../portal/shared/cloud-save.js", import.meta.url), "utf8");

function page(answer) {
  class Storage {
    #map = new Map();
    getItem(k) { return this.#map.get(String(k)) ?? null; }
    setItem(k, v) { this.#map.set(String(k), String(v)); }
    removeItem(k) { this.#map.delete(String(k)); }
  }
  const timers = new Map(), puts = [], on = {};
  let id = 0;
  const localStorage = new Storage();
  localStorage.setItem("koscher-save-code", "K7QM-3XPA-9TRB-W4HD");
  const win = {
    Storage, localStorage, sessionStorage: new Storage(), location: { pathname: "/merge-merz/" }, Promise, JSON, Math, Date, Number,
    document: { readyState: "loading", visibilityState: "visible", addEventListener: (k, f) => { on[k] = f; } },
    addEventListener: (k, f) => { on[k] = f; },
    setTimeout: (f, ms) => { timers.set(++id, { f, ms }); return id; }, clearTimeout: (i) => { timers.delete(i); },
    fetch: async (url, init) => { puts.push(JSON.parse(init.body).data); return answer(puts.length); }
  };
  win.window = win;
  vm.runInNewContext(source, win);
  const settle = () => new Promise((r) => setImmediate(r));
  const fire = async () => { const [i, t] = [...timers][0]; timers.delete(i); t.f(); await settle(); await settle(); };
  return { localStorage, timers, puts, on, fire, settle };
}
const slow = (headers = {}) => new Response(JSON.stringify({ error: "slow-down" }), { status: 429, headers });
const saved = (rev) => new Response(JSON.stringify({ ok: true, rev, savedAt: 1 }));

test("a save refused with 429 goes up by itself once the server is ready, with the newest progress", async () => {
  const p = page((n) => (n === 1 ? slow({ "retry-after": "40" }) : saved(1)));
  p.localStorage.setItem("merz_heinz_best", "100");
  await p.fire();
  assert.equal(p.timers.size, 1);
  const { ms } = [...p.timers.values()][0];
  assert.ok(ms >= 40e3 && ms <= 45e3, `waits ${ms} ms`);
  for (const best of ["200", "300"]) p.localStorage.setItem("merz_heinz_best", best);
  assert.deepEqual([p.timers.size, p.puts.length], [1, 1], "playing on does not hammer the server");
  await p.fire();
  assert.deepEqual([p.puts.length, p.puts[1].merz_heinz_best, p.timers.size], [2, "300", 0]);
});

test("without Retry-After it waits a minute; when the page is hidden it tries once and keeps waiting", async () => {
  const p = page(() => slow());
  p.localStorage.setItem("merz_heinz_best", "100");
  await p.fire();
  assert.ok([...p.timers.values()][0].ms >= 60e3);
  p.on.pagehide();
  await p.settle(); await p.settle();
  assert.deepEqual([p.puts.length, p.timers.size], [2, 1]);
});

test("an ordinary save is uploaded once", async () => {
  const p = page((n) => saved(n));
  p.localStorage.setItem("merz_heinz_best", "100");
  await p.fire();
  assert.deepEqual([p.puts.length, p.timers.size, p.localStorage.getItem("koscher-cloud:merge-merz").includes('"rev":1')], [1, 0, true]);
});
