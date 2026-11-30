@echo off
rem FilmCraft sync: archive -> admin database, Google Drive library, and the images the app shows.
rem Double-click, or let Task Scheduler run it (see SETUP.md).
cd /d E:\FilmCraft\Projects
echo ==== %date% %time% >> _tools\sync.log
where python >nul 2>&1 && (set PY=python) || (set PY=py -3)
%PY% _tools\filmcraft_sync.py run >> _tools\sync.log 2>&1
%PY% _tools\media_sync.py --thumbs --previews >> _tools\sync.log 2>&1
echo Done. See E:\FilmCraft\Projects\_tools\sync.log
