@echo off
rem FilmCraft sync: archive -> admin database, Google Drive library, and the images the app shows.
rem Double-click, or let Task Scheduler run it (see SETUP.md). Works wherever this folder lives.
cd /d "%~dp0.."
echo ==== %date% %time% >> _tools\sync.log
where python >nul 2>&1 && (set PY=python) || (set PY=py -3)
%PY% _tools\scaffold.py >> _tools\sync.log 2>&1
%PY% _tools\filmcraft_sync.py run >> _tools\sync.log 2>&1
%PY% _tools\media_sync.py --thumbs --previews >> _tools\sync.log 2>&1
%PY% _tools\backup.py >> _tools\sync.log 2>&1
echo Done. See _tools\sync.log
