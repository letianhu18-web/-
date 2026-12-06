// Added to every game page by scripts/build-site.sh. Opened from the hall, the visitor has already passed the
// region check and accepted the disclaimer, so the page stays quiet. Opened on its own (a bookmark, a shared link):
// in mainland China, Hong Kong or Macau the region notice covers the page (the server has normally refused it
// already); elsewhere the disclaimer is shown once per browser session.
import { localRestriction } from "/_shared/region-check.js";
import { disclaimerAccepted, showNotice } from "/_shared/notice.js";

if (localRestriction(window)) showNotice("region");
else if (!disclaimerAccepted()) showNotice("disclaimer");
