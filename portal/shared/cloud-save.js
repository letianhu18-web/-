/* Cloud saves for every game, keyed by a save code (no accounts). Server: api/cloud.js.
   Loaded first in <head> on every page (scripts/build-site.sh injects it into the games).
   - Each game keeps its own localStorage keys; this only copies the listed ones to and from the cloud.
   - On load: if the cloud has a newer save and this browser has nothing new, the cloud save is written into
     localStorage and the page reloads; if both changed, the player chooses. Local changes upload a few
     seconds after the game writes them, and once more when the page is hidden.
   - The hall shows the "Cloud save" button and panel (#cloud-slot). */
(function () {
  "use strict";
  var LS;
  try { LS = window.localStorage; LS.getItem("x"); } catch (e) { return; }

  var proto = Storage.prototype, rawSet = proto.setItem, rawRemove = proto.removeItem, rawGet = proto.getItem;
  var get = function (k) { return rawGet.call(LS, k); };
  var put = function (k, v) { try { v === null ? rawRemove.call(LS, k) : rawSet.call(LS, k, v); } catch (e) {} };

  var CODE_KEY = "koscher-save-code", STATE_PREFIX = "koscher-cloud:", NOTE_KEY = "koscher-cloud-note";
  var GAMES = {
    "naiwa-tea": { keys: ["naiwa.teashop.v1", "naiwa.teashop.v1.backup", "naiwa.teashop.graphics"], naiwa: true },
    "merge-merz": { keys: ["merz_heinz_best", "merz_muted"] },
    "suika-the-politician": { keys: ["suika_heinz_best", "suika_muted"] },
    "safe-after-school": { keys: ["pinan_record", "pinan_sent", "pinan_snd", "pinan_vo", "pinan_theme"] },
    "student-school-day": { keys: ["student_snd", "student_vo"] },
    "minitrue": { keys: ["minitrue_name", "minitrue_mask", "minitrue_ok", "minitrue_recent", "minitrue_board"] },
    "hall": { keys: ["koscher-lang"] }
  };
  var seg = location.pathname.split("/").filter(Boolean)[0] || "hall";
  var game = seg === "index.html" ? "hall" : seg;
  var conf = GAMES[game];

  // ---- texts (the hall's translation engine skips this UI; it carries its own three languages) ----
  var T = {
    zh: { btn: "☁ 云存档", title: "云存档", intro: "不用注册账号：生成一个存档码，在别的设备上输入同一个码，就能接着玩自己的进度。奶蛙奶茶铺的进度、各游戏的最高分和设置都会同步。", create: "生成我的存档码", have: "我已有存档码", use: "使用", placeholder: "例如 K7QM-3XPA-9TRB-W4HD", your: "你的存档码", keep: "请抄下或截图保存：存档码就是你的钥匙，丢了就找不回存档，也别给别人看。", copy: "复制", copied: "已复制", leave: "这台设备停用云存档", close: "关闭", bad: "存档码不对，请检查后再试。", down: "云存档暂时不可用，稍后再试。", slow: "试得太频繁了，请过几分钟再试。", gate: "访问确认已过期，请刷新首页后再试。", conflictTitle: "云端和这台设备都有新进度", conflictText: "要用哪一份？另一份会被替换。", useCloud: "用云端的", useLocal: "用这台设备的", cloud: "云端", local: "这台设备", loaded: "☁ 已读取云端存档", on: "已开启" },
    de: { btn: "☁ Cloud-Speicher", title: "Cloud-Speicher", intro: "Ohne Konto: Erzeuge einen Speichercode und gib ihn auf einem anderen Gerät ein, um mit deinem Spielstand weiterzuspielen. Synchronisiert werden der Fortschritt im Milchfrosch-Teeladen sowie Bestwerte und Einstellungen der Spiele.", create: "Meinen Speichercode erzeugen", have: "Ich habe schon einen Code", use: "Verwenden", placeholder: "z. B. K7QM-3XPA-9TRB-W4HD", your: "Dein Speichercode", keep: "Schreib ihn auf oder mach einen Screenshot: Der Code ist dein Schlüssel. Ohne ihn ist der Spielstand verloren – zeig ihn niemandem.", copy: "Kopieren", copied: "Kopiert", leave: "Cloud-Speicher auf diesem Gerät beenden", close: "Schließen", bad: "Dieser Code stimmt nicht. Bitte prüfen.", down: "Der Cloud-Speicher ist gerade nicht erreichbar. Bitte später erneut versuchen.", slow: "Zu viele Versuche. Bitte in ein paar Minuten erneut versuchen.", gate: "Die Zugangsprüfung ist abgelaufen. Bitte lade die Startseite neu und versuche es noch einmal.", conflictTitle: "Neuer Fortschritt in der Cloud und auf diesem Gerät", conflictText: "Welchen willst du behalten? Der andere wird ersetzt.", useCloud: "Cloud verwenden", useLocal: "Dieses Gerät verwenden", cloud: "Cloud", local: "Dieses Gerät", loaded: "☁ Spielstand aus der Cloud geladen", on: "Aktiv" },
    en: { btn: "☁ Cloud save", title: "Cloud save", intro: "No account needed: create a save code and enter the same code on another device to keep playing your own progress. Milk Frog Tea Shop progress and every game's best scores and settings are synced.", create: "Create my save code", have: "I already have a code", use: "Use", placeholder: "e.g. K7QM-3XPA-9TRB-W4HD", your: "Your save code", keep: "Write it down or take a screenshot: the code is your key. Lose it and the save is gone – and don't show it to anyone.", copy: "Copy", copied: "Copied", leave: "Stop cloud saving on this device", close: "Close", bad: "That code is not right. Please check it.", down: "Cloud save is unavailable right now. Please try again later.", slow: "Too many tries. Please wait a few minutes.", gate: "Your access check has expired. Please reload the home page and try again.", conflictTitle: "New progress in the cloud and on this device", conflictText: "Which one do you want to keep? The other one will be replaced.", useCloud: "Use the cloud", useLocal: "Use this device", cloud: "Cloud", local: "This device", loaded: "☁ Loaded your cloud save", on: "On" }
  };
  var lang = function () { var l = (window.KoscherI18n && window.KoscherI18n.lang) || get("koscher-lang") || "zh"; return T[l] ? l : "zh"; };
  var t = function (k) { return T[lang()][k]; };

  // ---- local snapshot and sync state ----
  function snapshot() { var o = {}; conf.keys.forEach(function (k) { o[k] = get(k); }); return o; }
  function hasAny(o) { return Object.keys(o).some(function (k) { return o[k] !== null; }); }
  function hashOf(o) {
    var s = JSON.stringify(conf.keys.map(function (k) { return o && o[k] != null ? o[k] : null; })), n = 2166136261;
    for (var i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619);
    return s.length + ":" + (n >>> 0).toString(16);
  }
  function readState() { try { return JSON.parse(get(STATE_PREFIX + game)) || null; } catch (e) { return null; } }
  function writeState(rev, hash) { put(STATE_PREFIX + game, JSON.stringify({ rev: rev, hash: hash })); }
  function clearStates() { Object.keys(GAMES).forEach(function (g) { put(STATE_PREFIX + g, null); }); }

  // ---- network ----
  function api(method, query, body) {
    var headers = { "content-type": "application/json" }, code = get(CODE_KEY);
    if (code) headers["x-save-code"] = code;
    return fetch("/api/cloud" + (query || ""), { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin", keepalive: method === "PUT" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { b.status = r.status; b.retryAfter = Number(r.headers.get("retry-after")) || 0; return b; }); });
  }

  // ---- applying a cloud save ----
  var blocked = false;
  // The tea shop keeps a revision number inside its save and also a copy in IndexedDB; it loads whichever
  // copy has the highest revision. A save from the cloud gets a revision far above both (at least the
  // current time in seconds, which no save made by playing reaches), so it wins.
  function naiwaBump(data) {
    var max = 0;
    conf.keys.concat(Object.keys(data)).forEach(function (k) {
      [get(k), data[k]].forEach(function (v) { try { var r = JSON.parse(v).saveMeta.revision; if (r > max) max = r; } catch (e) {} });
    });
    var out = {};
    Object.keys(data).forEach(function (k) {
      var v = data[k];
      try { var o = JSON.parse(v); if (o && o.saveMeta) { o.saveMeta.revision = Math.max(max + 1000, Math.floor(Date.now() / 1000)); v = JSON.stringify(o); } } catch (e) {}
      out[k] = v;
    });
    return out;
  }
  function applyAndReload(save) {
    var data = save.data || {};
    if (conf.naiwa) data = naiwaBump(data);
    conf.keys.forEach(function (k) { put(k, Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null); });
    writeState(save.rev, hashOf(snapshot()));
    // From here on the old page must not write its own (older) progress back while it unloads.
    blocked = true;
    try { sessionStorage.setItem(NOTE_KEY, "1"); } catch (e) {}
    location.reload();
  }

  // ---- uploading ----
  var timer = null, busy = false;
  function upload(final) {
    clearTimeout(timer); timer = null;
    if (blocked || busy || !get(CODE_KEY) || !conf) return;
    var data = snapshot(), hash = hashOf(data), st = readState();
    if (st && st.hash === hash) return;
    busy = true;
    api("PUT", "?game=" + encodeURIComponent(game), { baseRev: st ? st.rev : 0, data: data }).then(function (r) {
      busy = false;
      if (r.ok) { writeState(r.rev, hash); if (hashOf(snapshot()) !== hash) schedule(); }
      else if (r.status === 409 && !final) resolve(r, data);
      // Too many saves at once (perhaps others on the same network): this one goes up when the server is ready again,
      // a little apart from the others waiting for the same moment. Until then new writes only join it.
      else if (r.status === 429) { clearTimeout(timer); timer = setTimeout(upload, (Math.min(r.retryAfter || 60, 600) + Math.random() * 5) * 1000); }
    }, function () { busy = false; });
  }
  function schedule() { if (!timer) timer = setTimeout(upload, 3000); }

  // The game writes to localStorage as usual; a write to one of its listed keys queues an upload.
  if (conf) {
    var tracked = function (store, key) { return store === LS && conf.keys.indexOf(String(key)) >= 0; };
    proto.setItem = function (key, value) {
      if (blocked && tracked(this, key)) return;
      rawSet.call(this, key, value);
      if (tracked(this, key) && get(CODE_KEY)) schedule();
    };
    proto.removeItem = function (key) {
      if (blocked && tracked(this, key)) return;
      rawRemove.call(this, key);
      if (tracked(this, key) && get(CODE_KEY)) schedule();
    };
    window.addEventListener("pagehide", function () { if (timer) upload(true); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && timer) upload(true); });
  }

  // ---- the first sync when a page opens ----
  function resolve(server, local) {
    var lh = hashOf(local);
    if (server.data && hashOf(server.data) === lh) { writeState(server.rev, lh); return; }
    if (!hasAny(local)) { applyAndReload(server); return; }
    askWhich(server, local).then(function (useCloud) {
      if (useCloud) applyAndReload(server);
      else { writeState(server.rev, ""); upload(); }
    });
  }
  function firstSync() {
    if (!conf || !get(CODE_KEY)) return;
    api("GET", "?game=" + encodeURIComponent(game)).then(function (server) {
      if (server.status !== 200) return;
      var st = readState(), local = snapshot(), lh = hashOf(local);
      var localChanged = st ? st.hash !== lh : hasAny(local);
      var serverChanged = server.rev !== (st ? st.rev : 0);
      if (!serverChanged) { if (localChanged) upload(); return; }
      if (!localChanged && st) { if (server.data && hashOf(server.data) !== lh) applyAndReload(server); else writeState(server.rev, lh); return; }
      resolve(server, local);
    }, function () {});
  }

  // ---- small UI pieces ----
  var CSS = "#koscher-cloud,#koscher-cloud *{box-sizing:border-box}" +
    "#koscher-cloud{width:min(26rem,calc(100% - 2rem));margin:auto;padding:1.4rem;border:3px solid #1d1a2e;border-radius:18px;background:#fffaf0;color:#1d1a2e;box-shadow:8px 8px 0 #1d1a2e;font:15px/1.65 'PingFang SC','Hiragino Sans GB','Microsoft YaHei','Noto Sans SC',system-ui,sans-serif}" +
    "#koscher-cloud::backdrop{background:rgba(40,30,100,.5);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}" +
    "#koscher-cloud h2{margin:0 0 .5rem;font-size:20px;font-weight:900}#koscher-cloud p{margin:.4rem 0}" +
    "#koscher-cloud .kc-code{display:block;margin:.6rem 0;padding:.5rem .7rem;font:900 22px/1.2 ui-monospace,Consolas,monospace;letter-spacing:.06em;text-align:center;background:#ffd23f;border:3px solid #1d1a2e;border-radius:12px;user-select:all}" +
    "#koscher-cloud input{width:100%;margin:.4rem 0;padding:.55rem .7rem;font:700 16px ui-monospace,Consolas,monospace;text-transform:uppercase;border:3px solid #1d1a2e;border-radius:12px;background:#fff}" +
    "#koscher-cloud .kc-row{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.8rem;justify-content:flex-end}" +
    "#koscher-cloud button{min-height:40px;padding:0 1rem;border:3px solid #1d1a2e;border-radius:999px;background:#fffaf0;color:#1d1a2e;font:inherit;font-weight:900;cursor:pointer;box-shadow:3px 3px 0 #1d1a2e}" +
    "#koscher-cloud button.kc-main{background:#ffd23f}#koscher-cloud button:active{transform:translate(2px,2px);box-shadow:1px 1px 0 #1d1a2e}" +
    "#koscher-cloud .kc-err{color:#c2185b;font-weight:700;min-height:1.4em}#koscher-cloud .kc-small{font-size:13px;color:#4a4560}" +
    "#koscher-cloud .kc-pick{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-top:.6rem}#koscher-cloud .kc-pick div{padding:.5rem;border:2px solid #1d1a2e;border-radius:10px;background:#fff;font-size:13px}" +
    "#koscher-cloud-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483647;padding:.45rem 1rem;border:3px solid #1d1a2e;border-radius:999px;background:#ffd23f;color:#1d1a2e;font:900 14px system-ui,sans-serif;box-shadow:4px 4px 0 #1d1a2e}";
  function style() { if (document.getElementById("koscher-cloud-css")) return; var s = document.createElement("style"); s.id = "koscher-cloud-css"; s.textContent = CSS; document.head.appendChild(s); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { k === "text" ? (e.textContent = attrs[k]) : k.slice(0, 2) === "on" ? e.addEventListener(k.slice(2), attrs[k]) : e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function dialog(build) {
    style();
    var old = document.getElementById("koscher-cloud"); if (old) old.remove();
    var d = el("dialog", { id: "koscher-cloud", "data-i18n-skip": "", lang: lang() === "zh" ? "zh-CN" : lang() });
    build(d);
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute("open", "");
    return d;
  }
  function when(ms) { try { return new Date(ms).toLocaleString(); } catch (e) { return ""; } }
  function describe(data) {
    if (conf && conf.naiwa) { try { var s = JSON.parse(data["naiwa.teashop.v1"] || data["naiwa.teashop.v1.backup"]); return "DAY " + s.day; } catch (e) { return ""; } }
    return "";
  }
  function askWhich(server, local) {
    return new Promise(function (done) {
      dialog(function (d) {
        var pick = function (v) { return function () { d.close(); d.remove(); done(v); }; };
        d.append(el("h2", { text: t("conflictTitle") }), el("p", { text: t("conflictText") }),
          el("div", { class: "kc-pick" }, [
            el("div", {}, [el("b", { text: t("cloud") }), el("br"), document.createTextNode(describe(server.data || {}) + " " + when(server.savedAt))]),
            el("div", {}, [el("b", { text: t("local") }), el("br"), document.createTextNode(describe(local))])
          ]),
          el("div", { class: "kc-row" }, [el("button", { text: t("useLocal"), onclick: pick(false) }), el("button", { class: "kc-main", text: t("useCloud"), onclick: pick(true) })]));
        d.addEventListener("cancel", function (e) { e.preventDefault(); });
      });
    });
  }
  function toast(text) {
    style();
    var b = el("div", { id: "koscher-cloud-toast", role: "status", "data-i18n-skip": "", text: text });
    document.body.appendChild(b); setTimeout(function () { b.remove(); }, 3200);
  }

  // ---- the hall's panel ----
  function errorText(r) { return r.status === 429 ? t("slow") : r.status === 403 ? t("gate") : r.status === 503 || r.status === 502 || !r.status ? t("down") : t("bad"); }
  function openPanel() {
    dialog(function (d) {
      var code = get(CODE_KEY), err = el("p", { class: "kc-err", role: "alert" });
      var close = el("button", { text: t("close"), onclick: function () { d.close(); d.remove(); } });
      d.append(el("h2", { text: t("title") }));
      if (code) {
        var copy = el("button", { class: "kc-main", text: t("copy"), onclick: function () { try { navigator.clipboard.writeText(code).then(function () { copy.textContent = t("copied"); }); } catch (e) {} } });
        d.append(el("p", { class: "kc-small", text: t("your") }), el("span", { class: "kc-code", text: code }), el("p", { class: "kc-small", text: t("keep") }),
          el("div", { class: "kc-row" }, [el("button", { text: t("leave"), onclick: function () { put(CODE_KEY, null); clearStates(); d.close(); d.remove(); paintSlot(); } }), copy, close]));
        return;
      }
      var input = el("input", { placeholder: t("placeholder"), autocomplete: "off", spellcheck: "false", "aria-label": t("have") });
      var busyBtn = function (b, fn) { return function () { if (b.disabled) return; b.disabled = true; err.textContent = ""; fn().then(function () { b.disabled = false; }, function () { b.disabled = false; err.textContent = t("down"); }); }; };
      var createBtn = el("button", { class: "kc-main", text: t("create") });
      createBtn.addEventListener("click", busyBtn(createBtn, function () {
        return api("POST", "", { action: "create" }).then(function (r) {
          if (!r.code) { err.textContent = errorText(r); return; }
          put(CODE_KEY, r.code); clearStates(); paintSlot(); openPanel(); firstSync();
        });
      }));
      var useBtn = el("button", { text: t("use") });
      useBtn.addEventListener("click", busyBtn(useBtn, function () {
        var typed = input.value; if (!typed.trim()) return Promise.resolve();
        put(CODE_KEY, typed);
        return api("POST", "", { action: "check" }).then(function (r) {
          if (!r.ok) { put(CODE_KEY, null); err.textContent = errorText(r); return; }
          put(CODE_KEY, r.code); clearStates(); paintSlot(); openPanel(); firstSync();
        });
      }));
      d.append(el("p", { text: t("intro") }), el("div", { class: "kc-row" }, [createBtn]),
        el("p", { class: "kc-small", text: t("have") }), input, err, el("div", { class: "kc-row" }, [close, useBtn]));
    });
  }
  function paintSlot() {
    var slot = document.getElementById("cloud-slot"); if (!slot) return;
    slot.textContent = "";
    var b = el("button", { type: "button", class: "cloud-btn", onclick: openPanel, text: t("btn") + (get(CODE_KEY) ? " · " + t("on") : "") });
    slot.appendChild(b);
  }

  window.KoscherCloud = { open: openPanel, sync: firstSync };
  function ready() {
    try { if (sessionStorage.getItem(NOTE_KEY)) { sessionStorage.removeItem(NOTE_KEY); toast(t("loaded")); } } catch (e) {}
    paintSlot();
    document.addEventListener("koscher-lang", paintSlot);
    firstSync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else ready();
})();
