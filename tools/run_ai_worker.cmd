@echo off
rem FilmCraft AI worker: generates queued images/clips/voices with Google AI Studio and saves them to the Drive library.
cd /d E:\FilmCraft\Projects
where python >nul 2>&1 && (python _tools\ai_worker.py --loop >> _tools\ai_worker.log 2>&1) || (py -3 _tools\ai_worker.py --loop >> _tools\ai_worker.log 2>&1)
