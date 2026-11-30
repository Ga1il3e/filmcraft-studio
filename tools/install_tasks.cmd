@echo off
rem Registers the two FilmCraft background jobs in Windows Task Scheduler and runs them once now.
rem Safe to run again.
schtasks /Create /TN "FilmCraft sync" /TR "E:\FilmCraft\Projects\_tools\run_sync.cmd" /SC HOURLY /F
schtasks /Create /TN "FilmCraft AI worker" /TR "E:\FilmCraft\Projects\_tools\run_ai_worker.cmd" /SC ONLOGON /F
schtasks /Run /TN "FilmCraft sync"
schtasks /Run /TN "FilmCraft AI worker"
schtasks /Query /TN "FilmCraft sync" /FO LIST | findstr /C:"TaskName" /C:"Status" /C:"Next Run" > "E:\FilmCraft\Projects\_tools\tasks.status.txt"
schtasks /Query /TN "FilmCraft AI worker" /FO LIST | findstr /C:"TaskName" /C:"Status" /C:"Next Run" >> "E:\FilmCraft\Projects\_tools\tasks.status.txt"
echo.
echo Both jobs registered and started. Posters, thumbnails and review copies
echo appear in the app over the next few minutes.
pause
