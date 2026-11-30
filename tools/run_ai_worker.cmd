@echo off
rem FilmCraft AI worker: generates queued clips and voices with Google AI Studio.
rem Images are drawn in Google Flow and are not this worker's job.
cd /d "%~dp0.."
where python >nul 2>&1 && (python _tools\ai_worker.py --loop >> _tools\ai_worker.log 2>&1) || (py -3 _tools\ai_worker.py --loop >> _tools\ai_worker.log 2>&1)
