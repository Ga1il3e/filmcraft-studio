#!/bin/bash
# FilmCraft AI worker: generates queued clips and voices with Google AI Studio.
# Images are drawn in Google Flow and are not this worker's job.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$HERE/.."
PY="$(command -v python3 || command -v python)"
[ -z "$PY" ] && { echo "Python 3 is not installed. Run: brew install python"; exit 1; }
exec "$PY" _tools/ai_worker.py --loop >> _tools/ai_worker.log 2>&1
