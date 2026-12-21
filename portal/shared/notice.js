// The two notices of Koscher游戏集合, shared by the hall and every game page:
//   "disclaimer" — shown once per browser session; "我知道了" closes it.
//   "region"     — the site is not offered here; it cannot be closed and nothing behind it is playable.
export const DISCLAIMER_KEY = "koscher-disclaimer-accepted";

// The notices in the three languages of the site; the language comes from /_shared/i18n.js (KoscherI18n.lang).
const NOTICES = {
  zh: {
    disclaimer: {
      kicker: "游戏须知",
      title: "免责声明",
      text: [
        "本站为个人非商业作品合集，所有游戏仅供娱乐。",
        "部分游戏包含虚构、戏仿和网络梗图内容，游戏中的人物、情节与素材不代表任何真实个人或机构的立场，也不代表其认可。",
        "部分游戏改编自开源项目或使用了第三方素材，版权归原作者和相应权利人所有，出处见首页底部「外部资源与许可」。",
        "本站暂未在中国大陆、香港和澳门地区开放。继续即表示你已阅读并同意以上说明。"
      ],
      action: "我知道了，进入"
    },
    region: {
      kicker: "访问须知",
      title: "暂未在你所在的地区开放",
      text: ["Koscher游戏集合暂未在中国大陆、香港和澳门地区开放。", "Koscher Games is not available in your region."],
      action: null
    }
  },
  de: {
    disclaimer: {
      kicker: "Hinweise zum Spiel",
      title: "Haftungsausschluss",
      text: [
        "Diese Seite ist eine private, nicht kommerzielle Sammlung. Alle Spiele dienen nur der Unterhaltung.",
        "Einige Spiele enthalten Fiktion, Parodie und Internet-Memes. Figuren, Handlungen und Materialien geben nicht die Haltung realer Personen oder Institutionen wieder und werden von ihnen nicht unterstützt.",
        "Einige Spiele beruhen auf Open-Source-Projekten oder nutzen Material Dritter. Die Rechte liegen bei den Urhebern und Rechteinhabern; die Quellen stehen unten auf der Startseite unter „Externe Quellen und Lizenzen“.",
        "Die Seite ist in Festlandchina, Hongkong und Macau nicht verfügbar. Wer fortfährt, bestätigt, diese Hinweise gelesen zu haben und ihnen zuzustimmen."
      ],
      action: "Verstanden, weiter"
    },
    region: {
      kicker: "Zugang",
      title: "In deiner Region nicht verfügbar",
      text: ["Koscher Spiele ist in Festlandchina, Hongkong und Macau nicht verfügbar.", "Koscher Games is not available in your region."],
      action: null
    }
  },
  en: {
    disclaimer: {
      kicker: "Before you play",
      title: "Disclaimer",
      text: [
        "This site is a personal, non-commercial collection. All games are for entertainment only.",
        "Some games contain fiction, parody and internet memes. Their characters, stories and material do not represent the views of any real person or organisation, nor imply their endorsement.",
        "Some games are adapted from open-source projects or use third-party material. Rights remain with the original authors and rights holders; sources are listed at the bottom of the home page under “External resources and licences”.",
        "The site is not available in mainland China, Hong Kong or Macau. By continuing you confirm that you have read and agree to the above."
      ],
      action: "Got it, let me in"
    },
    region: {
      kicker: "Access",
      title: "Not available in your region",
      text: ["Koscher Games is not available in mainland China, Hong Kong or Macau.", "Koscher Spiele ist in deiner Region nicht verfügbar."],
      action: null
    }
  }
};
const SITE = { zh: "Koscher游戏集合", de: "Koscher Spiele", en: "Koscher Games" };
export const LANG_NAMES = [["zh", "中文"], ["de", "Deutsch"], ["en", "English"]];
const langOf = (win) => (win.KoscherI18n && NOTICES[win.KoscherI18n.lang] ? win.KoscherI18n.lang : "zh");

export function disclaimerAccepted(win = window) {
  try { return win.sessionStorage.getItem(DISCLAIMER_KEY) === "1"; } catch { return false; }
}

function ensureStyles(doc) {
  if (doc.getElementById("koscher-notice-css")) return;
  const link = doc.createElement("link");
  link.id = "koscher-notice-css";
  link.rel = "stylesheet";
  link.href = "/_shared/notice.css";
  doc.head.append(link);
}

/** Shows a notice. Resolves when the disclaimer is accepted; the region notice never resolves. */
export function showNotice(kind, { doc = document, win = window } = {}) {
  ensureStyles(doc);
  doc.getElementById("koscher-notice")?.remove();
  const lang = langOf(win);
  const notice = NOTICES[lang][kind];
  const dialog = doc.createElement("dialog");
  dialog.id = "koscher-notice";
  dialog.dataset.notice = kind;
  // the hall picks one of its two art styles; a game page on its own picks one here
  dialog.dataset.art = doc.documentElement?.dataset?.art || (Math.random() < 0.5 ? "cel" : "pencil");
  dialog.setAttribute("data-i18n-skip", "");
  dialog.lang = lang === "zh" ? "zh-CN" : lang;
  dialog.setAttribute("aria-labelledby", "koscher-notice-heading");
  dialog.innerHTML = `
    <form method="dialog">
      <p class="koscher-notice-kicker">${SITE[lang]} · ${notice.kicker}</p>
      <h2 id="koscher-notice-heading"></h2>
      <div class="koscher-notice-body"></div>
      <div class="koscher-notice-actions"></div>
    </form>`;
  dialog.querySelector("h2").textContent = notice.title;
  const body = dialog.querySelector(".koscher-notice-body");
  for (const line of notice.text) {
    const p = doc.createElement("p");
    p.className = "koscher-notice-text";
    p.textContent = line;
    body.append(p);
  }
  // Esc closes neither notice: the disclaimer needs an answer, the region notice has none.
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  doc.body.append(dialog);
  if (!notice.action) {
    dialog.showModal();
    return new Promise(() => {});
  }
  // the language can be chosen right here, before anything else
  if (win.KoscherI18n) {
    const row = doc.createElement("div");
    row.className = "koscher-notice-langs";
    for (const [code, name] of LANG_NAMES) {
      const b = doc.createElement("button");
      b.type = "button";
      b.lang = code === "zh" ? "zh-CN" : code;
      b.textContent = name;
      b.setAttribute("aria-pressed", String(code === lang));
      b.addEventListener("click", () => { if (code !== lang) win.KoscherI18n.set(code); });
      row.append(b);
    }
    dialog.querySelector("form").prepend(row);
  }
  const button = doc.createElement("button");
  button.type = "submit";
  button.autofocus = true;
  button.textContent = notice.action;
  dialog.querySelector(".koscher-notice-actions").append(button);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      try { win.sessionStorage.setItem(DISCLAIMER_KEY, "1"); } catch { /* asked again next time */ }
      dialog.remove();
      resolve();
    }, { once: true });
  });
}
