#!/usr/bin/env bash
# Assembles the GitHub Pages site into _site/.
# This is the one place that decides which URL serves which folder.
# Local preview: bash scripts/build-site.sh && python3 -m http.server -d _site
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf _site
mkdir -p _site

# Hall homepage
cp portal/index.html _site/index.html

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

# Interactive pieces
mkdir -p _site/mothers-day-flower-garden _site/christmas-tree
cp agent/mothers-day-flower-garden/{index.html,script.js,styles.css} _site/mothers-day-flower-garden/
cp -a agent/christmas-tree/. _site/christmas-tree/

touch _site/.nojekyll
