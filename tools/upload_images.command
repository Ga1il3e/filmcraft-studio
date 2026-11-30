#!/bin/bash
# Uploads poster images, video thumbnails and 720p review copies so the app can show and play them.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE/.."
PY="$(command -v python3 || command -v python)"
[ -z "$PY" ] && { echo "Python 3 is not installed. Run: brew install python"; exit 1; }
"$PY" _tools/media_sync.py --thumbs --previews
echo
read -n 1 -s -r -p "Press any key to close."
