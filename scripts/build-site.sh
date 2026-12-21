#!/usr/bin/env bash
# Assembles the GitHub Pages site into _site/.
# This is the one place that decides which URL serves which folder.
# Local preview: bash scripts/build-site.sh && python3 -m http.server -d _site
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf _site
mkdir -p _site

# Hall homepage, and the region check and notices it shares with every game page
cp portal/index.html _site/index.html
mkdir -p _site/covers
cp portal/covers/*.webp _site/covers/
mkdir -p _site/_shared
cp portal/shared/*.js portal/shared/*.css portal/shared/*.webp _site/_shared/

# Games
mkdir -p _site/naiwa-tea
cp -a games/naiwa-tea/. _site/naiwa-tea/

mkdir -p _site/safe-after-school
cp games/safe-after-school/index.html _site/safe-after-school/

mkdir -p _site/suika-the-politician
cp games/suika-the-politician/index.html games/suika-the-politician/preview.webp _site/suika-the-politician/
cp -a games/suika-the-politician/assets games/suika-the-politician/scripts games/suika-the-politician/styles _site/suika-the-politician/

mkdir -p _site/merge-merz
cp games/merge-merz/index.html games/merge-merz/preview.webp _site/merge-merz/
cp -a games/merge-merz/assets games/merge-merz/scripts games/merge-merz/styles _site/merge-merz/

mkdir -p _site/wheat-mountain-trail
cp -a games/wheat-mountain-trail/. _site/wheat-mountain-trail/
rm -f _site/wheat-mountain-trail/README.md

mkdir -p _site/student-school-day
cp games/student-school-day/{index.html,question-bank.js} _site/student-school-day/

mkdir -p _site/super-mario-photo-hero
cp games/super-mario-photo-hero/index.html _site/super-mario-photo-hero/
cp -a games/super-mario-photo-hero/{css,js,sounds,sprites} _site/super-mario-photo-hero/

mkdir -p _site/minitrue
cp games/minitrue/{index.html,style.css} _site/minitrue/
cp -a games/minitrue/{assets,data,js,vendor} _site/minitrue/

mkdir -p _site/skies-between
cp games/skies-between/index.html _site/skies-between/
cp -a games/skies-between/assets _site/skies-between/

# Every game page shows the region notice or the disclaimer when opened on its own (portal/shared/game-notice.js).
for page in _site/*/index.html; do
  case "$page" in _site/_shared/*) continue ;; esac
  grep -q '/_shared/game-notice.js' "$page" && continue
  if grep -qi '</body>' "$page"; then
    perl -0pi -e 's{</body>(?!.*</body>)}{<script type="module" src="/_shared/game-notice.js"></script>\n</body>}is' "$page"
  else
    printf '\n<script type="module" src="/_shared/game-notice.js"></script>\n' >> "$page"
  fi
done

# German and English: every game page loads the translation engine first (portal/shared/i18n.js), then its own
# dictionary, built from games/<game>/i18n/*.tsv (scripts/i18n-build.mjs). The two merge games translate
# themselves (scripts/i18n.js); their dictionary only holds what their own table lacks.
node scripts/i18n-build.mjs
for page in _site/*/index.html; do
  case "$page" in _site/_shared/*) continue ;; esac
  grep -q '/_shared/i18n.js' "$page" && continue
  dict=""
  [ -f "$(dirname "$page")/i18n.js" ] && dict='<script src="i18n.js"></script>'
  perl -0pi -e "s{(<head\\b[^>]*>)}{\$1\n<script src=\"/_shared/i18n.js\"></script>$dict}i" "$page"
done

# Cloud saves: every game page loads the sync script first in <head>, before the game reads or writes its
# saves (portal/shared/cloud-save.js; server in api/cloud.js).
for page in _site/*/index.html; do
  case "$page" in _site/_shared/*) continue ;; esac
  grep -q '/_shared/cloud-save.js' "$page" && continue
  perl -0pi -e 's{(<head\b[^>]*>)}{$1\n<script src="/_shared/cloud-save.js"></script>}i' "$page"
done

touch _site/.nojekyll
