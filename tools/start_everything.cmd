@echo off
setlocal
title FilmCraft - start everything
cd /d E:\FilmCraft\Projects
echo ==========================================================
echo  FilmCraft: registering background jobs and starting them
echo ==========================================================
echo.

echo [1/4] Hourly sync task...
schtasks /Create /TN "FilmCraft sync" /TR "E:\FilmCraft\Projects\_tools\run_sync.cmd" /SC HOURLY /F
if errorlevel 1 (echo    ^>^> COULD NOT REGISTER. Right-click this file and "Run as administrator".) else (echo    ok)
echo.

echo [2/4] AI worker task (starts at logon)...
schtasks /Create /TN "FilmCraft AI worker" /TR "E:\FilmCraft\Projects\_tools\run_ai_worker.cmd" /SC ONLOGON /RL LIMITED /F
if errorlevel 1 (echo    ^>^> NOT REGISTERED - the worker still starts below, but will not restart by itself. Re-run as administrator to fix.) else (echo    ok)
echo.

echo [3/4] Starting the AI worker now, in its own window...
start "FilmCraft AI worker" cmd /c "E:\FilmCraft\Projects\_tools\run_ai_worker.cmd"
echo    started - it checks for queued jobs every minute
echo    log: E:\FilmCraft\Projects\_tools\ai_worker.log
echo.

echo [4/4] Running the sync now (archive -^> database -^> images). This takes a few minutes
echo       the first time, because it builds a thumbnail and a review copy per video.
echo.
where python >nul 2>&1 && (set PY=python) || (set PY=py -3)
%PY% _tools\filmcraft_sync.py run
echo.
%PY% _tools\media_sync.py --thumbs --previews
echo.
echo ==========================================================
echo  Done. Open the app and check Daily posters and Videos.
echo  If anything above says FAILED, copy these lines to Claude.
echo ==========================================================
pause
