// The two notices of Koscher游戏集合, shared by the hall and every game page:
//   "disclaimer" — shown once per browser session; "我知道了" closes it.
//   "region"     — the site is not offered here; it cannot be closed and nothing behind it is playable.
export const DISCLAIMER_KEY = "koscher-disclaimer-accepted";

const NOTICES = {
  disclaimer: {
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
    title: "暂未在你所在的地区开放",
    text: ["Koscher游戏集合暂未在中国大陆、香港和澳门地区开放。", "Koscher Games is not available in your region."],
    action: null
  }
};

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
  const notice = NOTICES[kind];
  const dialog = doc.createElement("dialog");
  dialog.id = "koscher-notice";
  dialog.dataset.notice = kind;
  dialog.setAttribute("aria-labelledby", "koscher-notice-heading");
  dialog.innerHTML = `
    <form method="dialog">
      <p class="koscher-notice-kicker">Koscher游戏集合 · ${kind === "region" ? "访问须知" : "游戏须知"}</p>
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
