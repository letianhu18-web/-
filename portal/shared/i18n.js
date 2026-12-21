// Koscher游戏集合 · translation engine for the German and English versions.
// Loaded first in <head> (classic script). The site language lives in localStorage "koscher-lang"
// (zh | de | en), chosen on the hall; ?lang=de in the address sets it too. First visit: the browser's language.
//
// Games keep their Chinese source. Each game ships a dictionary (Chinese → de/en), and this script translates
// what reaches the screen: text nodes, a few attributes, the page title, text drawn on <canvas>, alert/confirm/prompt.
//   - exact match first;
//   - then templates: "还差 {0} 🍪" matches "还差 1,234 🍪"; captured parts are translated too;
//   - then known pieces inside a longer text, longest first (for strings glued together with +);
//   - leftover Chinese punctuation becomes Latin punctuation.
// Anything still Chinese is recorded in KoscherI18n.missing (the site check fails on it).
// <… data-i18n-skip> keeps a subtree as it is (players' names, the 真理部 document); on a <canvas>, the text drawn on it
// (shop signs in a 3D street).
(function (root) {
  "use strict";
  const LANGS = ["zh", "de", "en"];
  const KEY = "koscher-lang";
  const HAN = /[㐀-鿿豈-﫿]/;
  const HAN_ALL = /[㐀-鿿豈-﫿]/g;
  const PUNCT = [["，", ", "], ["。", ". "], ["、", ", "], ["：", ": "], ["；", "; "], ["！", "! "], ["？", "? "],
    ["（", " ("], ["）", ") "], ["「", "“"], ["」", "”"], ["『", "“"], ["』", "”"], ["《", "“"], ["》", "”"],
    ["“", "“"], ["”", "”"], ["…", "…"], ["—", "—"], ["～", "~"], ["·", "·"], ["　", " "]];

  function pick(win) {
    try {
      const q = new URLSearchParams(win.location.search).get("lang");
      if (LANGS.includes(q)) { win.localStorage.setItem(KEY, q); return q; }
    } catch (_) { /* no storage: fall through */ }
    try { const s = win.localStorage.getItem(KEY); if (LANGS.includes(s)) return s; } catch (_) { /* ignore */ }
    const prefs = (win.navigator && (win.navigator.languages || [win.navigator.language])) || [];
    for (const p of prefs) { const l = String(p || "").toLowerCase().split(/[-_]/)[0]; if (LANGS.includes(l)) return l; }
    return "en";
  }

  // A dictionary: { "中文": "translation", "还差 {0} 🍪": "{0} 🍪 to go" }
  function Translator(lang) {
    const exact = new Map(), patterns = [], pieces = [];
    const cache = new Map();
    let piecesSorted = true;
    const missing = new Set();
    const norm = (s) => s.trim().replace(/\s+/g, " ");
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    function add(dict) {
      for (const [zh, out] of Object.entries(dict || {})) {
        if (typeof out !== "string" || !zh) continue;
        const key = norm(zh);
        if (/\{\d+\}/.test(key)) {
          const order = [];
          const src = esc(key).replace(/\\\{(\d+)\\\}/g, (_, n) => { order.push(+n); return "([\\s\\S]*?)"; });
          patterns.push({ re: new RegExp("^" + src + "$"), order, out: out.trim(), len: key.length });
          // A template's links or tags split it into several text nodes: "…會議。（" + <a> + "）". Its fixed
          // head and tail become pieces when the translation keeps the same placeholder at that end.
          const head = key.match(/^([^{]*)\{(\d+)\}/), headOut = out.trim().match(/^([^{]*)\{(\d+)\}/);
          if (head && headOut && head[2] === headOut[2] && (head[1].match(HAN_ALL) || []).length >= 6) pieces.push([head[1].trim(), headOut[1].trim()]);
          const tail = key.match(/\{(\d+)\}([^}]*)$/), tailOut = out.trim().match(/\{(\d+)\}([^}]*)$/);
          if (tail && tailOut && tail[1] === tailOut[1] && (tail[2].match(HAN_ALL) || []).length >= 6) pieces.push([tail[2].trim(), tailOut[2].trim()]);
          piecesSorted = false;
        } else {
          exact.set(key, out.trim());
          if (HAN.test(key)) { pieces.push([key, out]); piecesSorted = false; }
        }
      }
      patterns.sort((a, b) => b.len - a.len);
      cache.clear();
    }
    // A template only counts when everything it captured could be translated too: "{0}中" must not swallow
    // "08:08 · 被一張匿名檢舉打中", which the glued pieces translate whole. A partial result is the last resort.
    function core(s, depth) {
      if (exact.has(s)) return { out: exact.get(s), ok: true };
      let partial = null;
      for (const p of patterns) {
        const m = p.re.exec(s);
        if (!m) continue;
        const parts = m.slice(1);
        const out = p.out.replace(/\{(\d+)\}/g, (_, n) => {
          const v = parts[p.order.indexOf(+n)] ?? "";
          return HAN.test(v) && depth < 4 ? translate(v, depth + 1, true) : v;
        });
        if (!HAN.test(out)) return { out, ok: true };
        partial = partial || out;
      }
      return partial == null ? null : { out: partial, ok: false };
    }
    function glued(s) {
      // pieces glued together: replace known pieces, longest first
      if (!piecesSorted) { pieces.sort((a, b) => b[0].length - a[0].length); piecesSorted = true; }
      // \u0001…\u0002 mark a replaced piece, so neighbouring words get a space between them
      let out = s;
      for (const [zh, tr] of pieces) if (out.includes(zh)) out = out.split(zh).join("\u0001" + tr + "\u0002");
      for (const [zh, tr] of PUNCT) out = out.split(zh).join(tr);
      return out.replace(/\u0002\u0001/g, " ").replace(/\u0002(?=[\p{L}\p{N}])/gu, " ").replace(/([\p{L}\p{N}])\u0001/gu, "$1 ")
        .replace(/[\u0001\u0002]/g, "").replace(/ {2,}/g, " ").replace(/ ([,.;:!?)])/g, "$1").trim();
    }
    function translate(text, depth = 0, quiet = false) {
      if (lang === "zh" || text == null) return text;
      const str = String(text);
      if (!HAN.test(str)) return str;
      if (cache.has(str)) return cache.get(str);
      const lead = str.match(/^\s*/)[0], tail = str.slice(lead.length).match(/\s*$/)[0];
      const s = norm(str);
      const hit = core(s, depth);
      let out = hit && hit.out;
      if (!hit || !hit.ok) {
        const g = glued(s);
        if (!hit || !HAN.test(g)) out = g;
        if (HAN.test(out) && !quiet) missing.add(s);
      }
      // "来源：" or "…报道。" runs straight into the next element; its Latin colon needs the space the Chinese one had
      if (/[：，；。！？]$/.test(s) && /[:;,.!?]$/.test(out) && !tail) out += " ";
      // The games' Chinese fonts draw curly quotes, apostrophes and "…" full width ("don ’ t"): use the plain ones
      out = out.replace(/[‘’]/g, "'").replace(/[“”„]/g, '"').replace(/…/g, "...");
      const res = lead + out + tail;
      if (cache.size > 5000) cache.clear();
      cache.set(str, res);
      return res;
    }
    return { add, translate, missing };
  }

  const api = { LANGS, KEY, HAN, pick, Translator };
  if (typeof module === "object" && module.exports) { module.exports = api; return; }

  const win = root;
  const lang = pick(win);
  const tr = Translator(lang);
  const ATTRS = ["placeholder", "title", "aria-label", "alt", "data-tip"];
  const seen = new WeakMap();
  function skip(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !el || !!el.closest("[data-i18n-skip],script,style,textarea");
  }
  function doText(node) {
    const v = node.nodeValue;
    if (!v || !HAN.test(v) || seen.get(node) === v || skip(node)) return;
    const out = tr.translate(v);
    seen.set(node, out);
    if (out !== v) node.nodeValue = out;
  }
  function doEl(el) {
    if (el.closest && el.closest("[data-i18n-skip]")) return;
    for (const a of ATTRS) {
      const v = el.getAttribute && el.getAttribute(a);
      if (!v || !HAN.test(v)) continue;
      const out = tr.translate(v);
      if (out !== v) el.setAttribute(a, out); // writing the same value would notify the observer again, forever
    }
    if (el.tagName === "INPUT" && /^(button|submit|reset)$/i.test(el.type) && HAN.test(el.value)) {
      const out = tr.translate(el.value);
      if (out !== el.value) el.value = out;
    }
  }
  function walk(rootNode) {
    if (rootNode.nodeType === 3) return doText(rootNode);
    if (rootNode.nodeType !== 1 && rootNode.nodeType !== 9 && rootNode.nodeType !== 11) return;
    if (rootNode.nodeType === 1) doEl(rootNode);
    const it = (rootNode.ownerDocument || rootNode).createTreeWalker(rootNode, 5 /* element | text */);
    for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeType === 3 ? doText(n) : doEl(n);
  }
  let started = false;
  function start() {
    if (started || lang === "zh") return;
    started = true;
    const doc = win.document;
    doc.documentElement.lang = lang;
    walk(doc.documentElement);
    new win.MutationObserver((list) => {
      for (const m of list) {
        if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doEl(m.target);
        else m.addedNodes.forEach(walk);
      }
    }).observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat("value") });
  }
  if (lang !== "zh") {
    // text drawn on canvas and the browser's own dialogs
    const C = win.CanvasRenderingContext2D && win.CanvasRenderingContext2D.prototype;
    if (C) for (const fn of ["fillText", "strokeText", "measureText"]) {
      const orig = C[fn];
      C[fn] = function (text, ...rest) { return orig.call(this, this.canvas && this.canvas.hasAttribute && this.canvas.hasAttribute("data-i18n-skip") ? text : tr.translate(text), ...rest); };
    }
    for (const fn of ["alert", "confirm", "prompt"]) {
      const orig = win[fn];
      if (orig) win[fn] = function (msg, ...rest) { return orig.call(win, tr.translate(msg), ...rest); };
    }
    if (win.document.documentElement) start();
    else win.document.addEventListener("readystatechange", start, { once: true });
  }
  // number and time formats for the games (1,000 / 1.000)
  win.KOSCHER_LOCALE = { zh: "zh-CN", de: "de-DE", en: "en-GB" }[lang];
  win.KoscherI18n = {
    lang, translate: tr.translate, missing: tr.missing,
    add(dict) { tr.add(dict && (dict[lang] || {})); if (started) walk(win.document.documentElement); },
    set(next) { if (!LANGS.includes(next)) return; try { win.localStorage.setItem(KEY, next); } catch (_) { /* ignore */ } win.location.reload(); },
  };
})(typeof window !== "undefined" ? window : globalThis);
