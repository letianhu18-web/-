// Cloud saves keyed by a save code (no accounts). The code itself is the only key to a save:
// the database stores a SHA-256 of it, never the code, so a leaked database does not reveal codes.
// Storage is Upstash Redis over its REST API (no npm dependency, works in the Edge runtime).

export const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O, 1/I
export const CODE_GROUPS = 4, CODE_GROUP_LEN = 4; // 16 symbols × 5 bits = 80 bits
export const MAX_SAVE_BYTES = 512 * 1024;
export const SAVE_TTL = 400 * 24 * 3600; // a save not written for ~13 months expires
export const GAMES = new Set(["naiwa-tea", "merge-merz", "suika-the-politician", "safe-after-school", "student-school-day", "minitrue", "hall"]);

export function makeCode(random = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = random(CODE_GROUPS * CODE_GROUP_LEN);
  let s = "";
  for (let i = 0; i < bytes.length; i++) {
    if (i && i % CODE_GROUP_LEN === 0) s += "-";
    s += CODE_ALPHABET[bytes[i] & 31];
  }
  return s;
}

// Accepts what people type: lower case, spaces and missing dashes.
export function normalizeCode(input) {
  const raw = String(input || "").toUpperCase().replace(/[\s-]/g, "");
  if (raw.length !== CODE_GROUPS * CODE_GROUP_LEN) return null;
  for (const c of raw) if (!CODE_ALPHABET.includes(c)) return null;
  return raw.match(new RegExp(`.{${CODE_GROUP_LEN}}`, "g")).join("-");
}

export async function codeId(code) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("koscher-save:" + code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function redisFromEnv(env = process.env, doFetch = fetch) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return async (...command) => {
    const res = await doFetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(command) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new Error(body.error || `redis ${res.status}`);
    return body.result;
  };
}

// Compare-and-set in one step: the write lands only if the stored revision is still the one the
// browser last saw (baseRev); otherwise the current save comes back so the browser can resolve it.
export const CAS_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
local rev = 0
if cur then rev = tonumber(cjson.decode(cur).rev) or 0 end
if rev ~= tonumber(ARGV[1]) then return {0, cur or ''} end
local nxt = rev + 1
local doc = cjson.encode({rev = nxt, savedAt = tonumber(ARGV[3]), data = cjson.decode(ARGV[2])})
redis.call('SET', KEYS[1], doc, 'EX', tonumber(ARGV[4]))
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[4]))
return {1, doc}`;

const saveKey = (id, game) => `ks:${id}:${game}`;
const metaKey = (id) => `ks:${id}`;

export async function createSave(redis, now = Date.now(), make = makeCode) {
  for (let i = 0; i < 5; i++) {
    const code = make();
    const id = await codeId(code);
    if (await redis("SET", metaKey(id), JSON.stringify({ createdAt: now }), "NX", "EX", SAVE_TTL)) return code;
  }
  throw new Error("could not allocate a code");
}

export async function saveExists(redis, code) {
  return (await redis("EXISTS", metaKey(await codeId(code)))) === 1;
}

export async function readSave(redis, code, game) {
  const id = await codeId(code);
  const doc = await redis("GET", saveKey(id, game));
  return doc ? JSON.parse(doc) : { rev: 0, savedAt: 0, data: null };
}

export async function writeSave(redis, code, game, baseRev, data, now = Date.now()) {
  const id = await codeId(code);
  const [ok, doc] = await redis("EVAL", CAS_SCRIPT, 2, saveKey(id, game), metaKey(id), String(baseRev), JSON.stringify(data), String(now), String(SAVE_TTL));
  const parsed = doc ? JSON.parse(doc) : { rev: 0, savedAt: 0, data: null };
  return { ok: ok === 1, save: parsed };
}

// Only flat maps of string values (what localStorage holds), within the size limit.
export function validData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  for (const [k, v] of Object.entries(data)) {
    if (typeof k !== "string" || k.length > 100) return false;
    if (v !== null && typeof v !== "string") return false;
  }
  return new TextEncoder().encode(JSON.stringify(data)).length <= MAX_SAVE_BYTES;
}

// How much is allowed, counted per address or per save code. Many players can share one address (a school, a mobile
// network), so what an address may do leaves room for a whole class; what a single player's games do is held to the
// save code, which nobody else's playing uses up. Guessing stays hopeless at these rates: a code is one of 2^80.
const MINUTE = 60e3;
export const LIMITS = {
  create: { max: 30, window: 10 * MINUTE }, // new codes per address
  check: { max: 60, window: 10 * MINUTE }, // codes tried per address
  save: { max: 60, window: MINUTE }, // reads and writes per save code (a game writes at most about 20 a minute)
  rw: { max: 600, window: MINUTE } // reads and writes per address
};

// Fixed-window limit.
export async function overLimit(redis, who, bucket, max, now = Date.now(), window = MINUTE) {
  const key = `ks-rl:${bucket}:${who}:${Math.floor(now / window)}`;
  const n = await redis("INCR", key);
  if (n === 1) await redis("EXPIRE", key, window / 1000 + 10);
  return n > max;
}

/** Seconds until the current window ends (for Retry-After). */
export const secondsLeft = (window, now = Date.now()) => Math.max(1, Math.ceil((window - (now % window)) / 1000));
