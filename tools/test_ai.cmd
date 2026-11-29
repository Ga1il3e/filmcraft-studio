@echo off
rem One image from Google AI Studio, to check the key and the model. No database, no Drive needed.
cd /d E:\FilmCraft\Projects\_tools
where python >nul 2>&1 && (python ai_worker.py --test) || (py -3 ai_worker.py --test)
if exist ai_worker_test.png start "" ai_worker_test.png
echo.
pause
