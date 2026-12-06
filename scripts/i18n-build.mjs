// Turns the translation lists into dictionaries the pages load:
//   games/<game>/i18n/{zh,de,en}.tsv → _site/<game>/i18n.js
//   portal/i18n/{zh,de,en}.tsv       → _site/_shared/hall-i18n.js
// Each file is one call: KoscherI18n.add({ de: { 中文: "Deutsch" }, en: { … } }).
import fs from "node:fs";
import path from "node:path";
import { readTsv } from "./i18n-extract.mjs";

export function dictionary(dir) {
  const zh = readTsv(path.join(dir, "i18n", "zh.tsv"));
  const out = {};
  for (const lang of ["de", "en"]) {
    const tr = readTsv(path.join(dir, "i18n", `${lang}.tsv`));
    out[lang] = {};
    for (const [id, text] of zh) if (tr.has(id)) out[lang][text] = tr.get(id);
  }
  // a game with its own translation table: the engine knows those texts too, whoever runs first
  const own = path.join(dir, "scripts", "i18n.js");
  if (fs.existsSync(own)) {
    const src = fs.readFileSync(own, "utf8");
    const table = new Function(src.slice(0, src.indexOf("(() => {")) + ";return TRANSLATIONS")();
    for (const [key, v] of Object.entries(table)) for (const lang of ["de", "en"]) if (v[lang] && !/\{\w+\}/.test(key)) out[lang][key] ??= v[lang];
  }
  return out;
}
const write = (file, dict) => fs.writeFileSync(file, `KoscherI18n.add(${JSON.stringify(dict)});\n`);

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const g of fs.readdirSync("games")) {
    if (fs.existsSync(path.join("games", g, "i18n", "zh.tsv")) && fs.existsSync(path.join("_site", g))) write(path.join("_site", g, "i18n.js"), dictionary(path.join("games", g)));
  }
  if (fs.existsSync("portal/i18n/zh.tsv")) write("_site/_shared/hall-i18n.js", dictionary("portal"));
}
