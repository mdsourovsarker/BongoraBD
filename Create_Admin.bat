@echo off
setlocal
cd /d "%~dp0"
echo Create an ordinary customer account first using Sign Up.
set /p EMAIL=Enter the email of the account to promote to local Admin:
where py >nul 2>&1
if not errorlevel 1 (py -3 backend\server.py create-admin "%EMAIL%") else (python backend\server.py create-admin "%EMAIL%")
pause
