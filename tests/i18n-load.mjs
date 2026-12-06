// Loads portal/shared/i18n.js (a classic browser script) the way a test needs it: its pure parts.
import fs from "node:fs";
import vm from "node:vm";
export function loadI18n() {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../portal/shared/i18n.js", import.meta.url), "utf8"), { module, URLSearchParams });
  return module.exports;
}
