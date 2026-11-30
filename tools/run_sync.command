#!/bin/bash
# FilmCraft sync: archive -> admin database, Google Drive library, and the images the app shows.
# Double-click in Finder, or let launchd run it hourly (install_tasks.command).
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE/.."
PY="$(command -v python3 || command -v python)"
[ -z "$PY" ] && { echo "Python 3 is not installed. Run: brew install python"; exit 1; }
echo "==== $(date)" >> _tools/sync.log
"$PY" _tools/scaffold.py >> _tools/sync.log 2>&1
"$PY" _tools/filmcraft_sync.py run >> _tools/sync.log 2>&1
"$PY" _tools/media_sync.py --thumbs --previews >> _tools/sync.log 2>&1
"$PY" _tools/backup.py >> _tools/sync.log 2>&1
echo "Done. See _tools/sync.log"
