// Just enough Redis: the commands lib/cloud.js sends, with the compare-and-set script done in JS.
export function fakeRedis() {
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
