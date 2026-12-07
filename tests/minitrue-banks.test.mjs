// 真理部 German and English question banks: every banned word sits in its sentence, at the place meant,
// and no sentence holds another banned word of the same bank that the player could not know about.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const BANKS = vm.runInNewContext(fs.readFileSync("games/minitrue/data/questions-i18n.js", "utf8") + ";QUESTIONS_I18N");

for (const [lang, bank] of Object.entries(BANKS)) {
  test(`minitrue ${lang} bank`, () => {
    const words = new Set(bank.flatMap((q) => q[1].flatMap((w) => w.replace(/^\?/, "").split("|"))).map((w) => w.toLowerCase()));
    const dirty = bank.filter((q) => q[1].length), clean = bank.filter((q) => !q[1].length);
    assert.ok(dirty.filter((q) => q[3] === 1 && q[1].length === 1 && q[2] !== "政治").length >= 10, "easy openers");
    assert.ok(dirty.filter((q) => q[2] === "政治").length >= 5 && clean.length >= 6, "political and clean questions");
    for (const [t, k, c, d, w] of bank) {
      assert.ok(typeof t === "string" && Array.isArray(k) && c && d >= 1 && d <= 3 && w > 0, t);
      if (t === "（白纸）") continue;
      const lo = t.toLowerCase();
      const mine = k.flatMap((x) => x.replace(/^\?/, "").split("|")).map((x) => x.toLowerCase());
      for (const v of mine) assert.ok(lo.includes(v), `${lang}: "${v}" not in "${t}"`);
      // each banned word appears once, so its first appearance is the one meant
      for (const v of mine) assert.equal(lo.split(v).length - 1, 1, `${lang}: "${v}" more than once in "${t}"`);
      const others = [...words].filter((v) => !mine.some((m) => m.includes(v) || v.includes(m)) && lo.includes(v));
      assert.deepEqual(others, [], `${lang}: "${t}" also holds banned words`);
    }
  });
}

// every script of the game parses (a stray // once commented out the rest of a one-line function)
test("minitrue scripts parse", () => {
  for (const dir of ["games/minitrue/js", "games/minitrue/data"])
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".js")))
      assert.doesNotThrow(() => new vm.Script(fs.readFileSync(`${dir}/${f}`, "utf8"), { filename: f }), f);
});
