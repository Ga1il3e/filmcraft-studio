@echo off
rem FilmCraft sync: archive -> admin database + Google Drive library. Safe to run any time.
rem Double-click, or let Task Scheduler run it (see SETUP.md).
cd /d E:\FilmCraft\Projects
echo ==== %date% %time% >> _tools\sync.log
where python >nul 2>&1 && (python _tools\filmcraft_sync.py run >> _tools\sync.log 2>&1) || (py -3 _tools\filmcraft_sync.py run >> _tools\sync.log 2>&1)
echo Done. See E:\FilmCraft\Projects\_tools\sync.log
