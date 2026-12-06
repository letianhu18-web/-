// German and English translations: the engine's matching rules, and every translation list complete.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadI18n } from "./i18n-load.mjs";
import { readTsv } from "../scripts/i18n-extract.mjs";
import { extras } from "../scripts/i18n-build.mjs";

const { Translator, pick } = loadI18n();

test("exact texts, templates, glued pieces and punctuation", () => {
  const t = Translator("en");
  t.add({ 开始: "Start", "还差 {0} 🍪": "{0} 🍪 to go", "新印章：": "New stamps: ", 芋泥: "Taro", 草莓: "Strawberry", "{0}再做 {1} 杯": "{1} more {0}" });
  assert.equal(t.translate("  开始 "), "  Start ");
  assert.equal(t.translate("还差 1,234 🍪"), "1,234 🍪 to go");
  assert.equal(t.translate("新印章：草莓、芋泥"), "New stamps: Strawberry, Taro");
  assert.equal(t.translate("芋泥再做 2 杯"), "2 more Taro");
  assert.equal(t.translate("开 始\n"), "开 始\n");
  t.add({ "来源：": "Source:" });
  assert.equal(t.translate("来源："), "Source: ");
  assert.deepEqual([...t.missing], ["开 始"]);
});

test("Chinese is left alone in the Chinese version", () => {
  const t = Translator("zh");
  t.add({ 开始: "Start" });
  assert.equal(t.translate("开始"), "开始");
});

test("the language comes from ?lang=, then the saved choice, then the browser", () => {
  const store = new Map();
  const win = (search, langs) => ({ location: { search }, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, navigator: { languages: langs } });
  assert.equal(pick(win("", ["de-DE", "en"])), "de");
  assert.equal(pick(win("", ["fr-FR"])), "en");
  assert.equal(pick(win("?lang=en", ["de-DE"])), "en");
  assert.equal(pick(win("", ["de-DE"])), "en", "the ?lang= choice is remembered");
});

const dirs = ["portal", ...fs.readdirSync("games").map((g) => path.join("games", g))].filter((d) => fs.existsSync(path.join(d, "i18n", "en.tsv")) || fs.existsSync(path.join(d, "i18n", "de.tsv")));
for (const dir of dirs) {
  test(`${dir}: every text has a German and an English translation`, () => {
    const zh = readTsv(path.join(dir, "i18n", "zh.tsv"));
    for (const lang of ["de", "en"]) {
      const tr = readTsv(path.join(dir, "i18n", `${lang}.tsv`));
      const missing = [...zh.keys()].filter((id) => !tr.has(id));
      assert.deepEqual(missing.map((id) => `${id} ${zh.get(id)}`), [], `${lang}: untranslated`);
      for (const [id, text] of zh) {
        const out = tr.get(id);
        const holes = (s) => (s.match(/\{\d+\}/g) || []).sort().join();
        assert.equal(holes(out), holes(text), `${lang} ${id}: placeholders differ`);
        if (out !== text) assert.ok(!/[㐀-鿿]/.test(out), `${lang} ${id}: still Chinese: ${out}`);
      }
    }
    // sentences the game glues together from pieces at run time ("为" + name + "挑选今天的穿搭。")
    for (const [zh, tr] of extras(dir)) {
      for (const [lang, out] of Object.entries(tr)) {
        assert.ok(out && !/[㐀-鿿]/.test(out), `extra.tsv ${lang}: ${zh}`);
        const holes = (s) => (s.match(/\{\d+\}/g) || []).sort().join();
        assert.equal(holes(out), holes(zh), `extra.tsv ${lang} ${zh}: placeholders differ`);
      }
    }
  });
}
