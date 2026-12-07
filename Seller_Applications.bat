@echo off
cd /d "%~dp0"
where py >nul 2>&1
if not errorlevel 1 (py -3 backend\server.py admin list) else (python backend\server.py admin list)
pause
