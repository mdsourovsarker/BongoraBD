@echo off
setlocal
cd /d "%~dp0"
echo =========================================
echo   Bongora - Local Development Server
echo =========================================
echo.

set "BOOTSTRAP_PYTHON="
where py >nul 2>&1
if not errorlevel 1 (
  py -3.12 -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
  if not errorlevel 1 set "BOOTSTRAP_PYTHON=py -3.12"
  if not defined BOOTSTRAP_PYTHON (
    py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
    if not errorlevel 1 set "BOOTSTRAP_PYTHON=py -3"
  )
)
if not defined BOOTSTRAP_PYTHON (
  where python >nul 2>&1
  if not errorlevel 1 (
    python -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
    if not errorlevel 1 set "BOOTSTRAP_PYTHON=python"
  )
)
if not defined BOOTSTRAP_PYTHON (
  echo ERROR: Install Python 3.12 from https://www.python.org/downloads/windows/
  echo Python 3.11 or newer is required. Then run this file again.
  pause
  exit /b 1
)

echo Preparing Bongora's project-local Python environment...
%BOOTSTRAP_PYTHON% Setup_Bongora.py
if errorlevel 1 (
  echo ERROR: Bongora setup failed. Check the message above and try again.
  pause
  exit /b 1
)
set "BONGORA_PYTHON=%CD%\.venv\Scripts\python.exe"

set "BONGORA_CHATBOT_API_URL=http://127.0.0.1:8000"
set "CHATBOT_SKIP_BROWSER=1"
echo Starting the integrated AI chatbot...
call "%~dp0chatbot\Start Chatbot.bat"
if errorlevel 1 (
  echo WARNING: The chatbot did not start. The chat button may show as offline.
)
set "CHATBOT_SKIP_BROWSER="
echo.
echo Open http://127.0.0.1:5500/ in Chrome
"%BONGORA_PYTHON%" backend\server.py serve --port 5500
echo.
echo Server stopped or could not start.
pause
