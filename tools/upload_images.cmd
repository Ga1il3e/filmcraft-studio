@echo off
rem Uploads poster images, video thumbnails and 720p review copies so the app can show and play them.
cd /d E:\FilmCraft\Projects
where python >nul 2>&1 && (python _tools\media_sync.py --thumbs --previews) || (py -3 _tools\media_sync.py --thumbs --previews)
echo.
pause
