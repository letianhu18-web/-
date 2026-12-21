// Collects every piece of Chinese text in a game's source into games/<game>/i18n/zh.tsv (id <TAB> text),
// the list the German and English translations (de.tsv, en.tsv: id <TAB> text) are written against.
// Template literals become templates: `还差 ${n} 🍪` → "还差 {0} 🍪". HTML inside strings is split at the tags.
// Ids are a hash of the text, so re-running keeps existing translations matched; texts no longer in the
// source are dropped from zh.tsv, new ones are added (and show up as missing in the check).
// Usage: node scripts/i18n-extract.mjs <game-dir> [files…]   (default: the game's .html/.js/.mjs, minus vendor/tests)
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import crypto from "node:crypto";

const HAN = /[㐀-鿿豈-﫿]/;
export const idOf = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 10);
export const norm = (s) => s.trim().replace(/\s+/g, " ");

function decodeEscapes(s) {
  return s.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g, (_, e) => {
    if (e[0] === "u") return String.fromCodePoint(parseInt(e[1] === "{" ? e.slice(2, -1) : e.slice(1), 16));
    if (e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: "\n", t: "\t", r: "", b: "", f: "", v: "", 0: "\0", "\n": "" }[e] ?? e;
  });
}
const ENT = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&middot;": "·", "&times;": "×" };
const decodeEntities = (s) => s.replace(/&[a-z]+;|&#\d+;/g, (e) => ENT[e] ?? (e.startsWith("&#") ? String.fromCharCode(+e.slice(2, -1)) : e));

// Split a string (that may hold HTML) at the tags; keep the pieces with Chinese.
function pieces(s, out) {
  for (const part of s.split(/<[^>]*>/)) {
    const p = norm(decodeEntities(part));
    if (HAN.test(p)) out.add(p);
  }
  // attribute values inside the HTML
  for (const m of s.matchAll(/\b(?:placeholder|title|aria-label|alt|data-tip)\s*=\s*(["'])(.*?)\1/g)) if (HAN.test(m[2])) out.add(norm(decodeEntities(m[2])));
}

// A small JavaScript scanner: comments, strings, template literals (nested), regex literals.
export function scanJs(src, out) {
  let i = 0, prev = "";
  const n = src.length;
  function template() { // at the char after `
    let text = "", k = 0;
    while (i < n && src[i] !== "`") {
      if (src[i] === "\\") { text += src.slice(i, i + 2); i += 2; continue; }
      if (src[i] === "$" && src[i + 1] === "{") {
        i += 2; let depth = 1; const start = i;
        while (i < n && depth) {
          const c = src[i];
          if (c === "{") depth++;
          else if (c === "}") { depth--; if (!depth) break; }
          else if (c === "`" || c === "'" || c === '"') { const save = i; i++; if (c === "`") template(); else str(c); i = i; continue; }
          else if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
          else if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i + 2) + 2; continue; }
          i++;
        }
        scanJs(src.slice(start, i), out);
        i++; text += `{${k++}}`; continue;
      }
      text += src[i++];
    }
    i++;
    const decoded = decodeEscapes(text);
    if (HAN.test(decoded)) pieces(decoded, out);
  }
  function str(q) { // at the char after the quote
    let text = "";
    while (i < n && src[i] !== q) { if (src[i] === "\\") { text += src.slice(i, i + 2); i += 2; continue; } if (src[i] === "\n") break; text += src[i++]; }
    i++;
    const decoded = decodeEscapes(text);
    if (HAN.test(decoded)) pieces(decoded, out);
  }
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? n : e + 2; continue; }
    if (c === "'" || c === '"') { i++; str(c); prev = "x"; continue; }
    if (c === "`") { i++; template(); prev = "x"; continue; }
    if (c === "/" && (prev === "" || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || /\b(return|typeof|case|in|of)$/.test(src.slice(Math.max(0, i - 8), i).trimEnd()))) {
      i++; let cls = false;
      while (i < n) { const d = src[i]; if (d === "\\") { i += 2; continue; } if (d === "[") cls = true; else if (d === "]") cls = false; else if (d === "/" && !cls) break; else if (d === "\n") break; i++; }
      i++; while (/[a-z]/i.test(src[i] || "")) i++; prev = "x"; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
}

export function scanHtml(src, out) {
  // inline scripts as JavaScript, the rest as markup
  const rest = src.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, js) => { scanJs(js, out); return " "; })
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
  pieces(rest, out);
  for (const m of rest.matchAll(/<title>([\s\S]*?)<\/title>/gi)) if (HAN.test(m[1])) out.add(norm(m[1]));
  for (const m of rest.matchAll(/<meta[^>]+content=(["'])(.*?)\1/gi)) if (HAN.test(m[2])) out.add(norm(decodeEntities(m[2])));
}

export function readTsv(file) {
  const map = new Map();
  if (!fs.existsSync(file)) return map;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const t = line.indexOf("\t");
    if (t > 0) map.set(line.slice(0, t), line.slice(t + 1).replace(/\\n/g, "\n").replace(/\\t/g, "\t"));
  }
  return map;
}
export const tsvLine = (id, s) => id + "\t" + s.replace(/\t/g, "\\t").replace(/\n/g, "\\n");

function listFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "vendor", "tests", "i18n", "scripts-dev"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p));
    else if (/\.(html|m?js)$/.test(e.name) && !/\.min\.js$|bundle\.mjs$/.test(e.name)) out.push(p);
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  const files = process.argv.length > 3 ? process.argv.slice(3) : listFiles(dir);
  const found = new Set();
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    if (f.endsWith(".html")) scanHtml(src, found); else scanJs(src, found);
  }
  // Games with their own translation table (scripts/i18n.js, TRANSLATIONS) only need what that table lacks.
  const own = path.join(dir, "scripts", "i18n.js");
  if (fs.existsSync(own)) {
    const src = fs.readFileSync(own, "utf8");
    const table = new Function(src.slice(0, src.indexOf("(() => {")) + ";return TRANSLATIONS")();
    for (const k of Object.keys(table)) found.delete(norm(k));
  }
  for (const s of [...found]) if (/\[data-[\w-]+=/.test(s)) found.delete(s); // CSS selectors, not text
  const list = [...found].sort();
  fs.mkdirSync(path.join(dir, "i18n"), { recursive: true });
  fs.writeFileSync(path.join(dir, "i18n", "zh.tsv"), list.map((s) => tsvLine(idOf(s), s)).join("\n") + "\n");
  const chars = list.reduce((a, s) => a + (s.match(/[㐀-鿿]/g) || []).length, 0);
  console.log(`${dir}: ${list.length} texts, ${chars} Chinese characters, from ${files.length} files`);
}
