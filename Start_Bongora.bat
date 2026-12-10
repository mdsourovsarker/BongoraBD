@echo off
setlocal
cd /d "%~dp0"
title Bongora Local Launcher
echo =========================================
echo   Bongora - Local Development Server
echo =========================================
echo.

call :marketplace_is_running
if not errorlevel 1 (
  echo Bongora is already running. Reusing the existing server.
  goto marketplace_ready
)

set "BOOTSTRAP_PYTHON="
where py >nul 2>&1
if not errorlevel 1 (
  py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
  if not errorlevel 1 set "BOOTSTRAP_PYTHON=py -3"
)
if not defined BOOTSTRAP_PYTHON (
  where python >nul 2>&1
  if not errorlevel 1 (
    python -c "import sys; sys.exit(0 if sys.version_info >= (3,11) else 1)" >nul 2>&1
    if not errorlevel 1 set "BOOTSTRAP_PYTHON=python"
  )
)
if not defined BOOTSTRAP_PYTHON (
  echo ERROR: Install Python 3.11 or newer, then run this file again.
  echo Python 3.12 is the tested version.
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

echo Starting the Bongora marketplace server...
start "Bongora Marketplace Server" /D "%CD%" "%BONGORA_PYTHON%" backend\server.py serve --port 5500
call :wait_for_marketplace
if errorlevel 1 (
  echo ERROR: Bongora did not start on port 5500.
  echo Check the Bongora Marketplace Server window for details.
  pause
  exit /b 1
)

:marketplace_ready
set "BONGORA_CHATBOT_API_URL=http://127.0.0.1:8000"
set "CHATBOT_SKIP_BROWSER=1"
echo Starting the integrated AI chatbot...
call "%~dp0chatbot\Start Chatbot.bat"
if errorlevel 1 (
  echo WARNING: The chatbot did not start. The chat button may show as offline.
)

echo.
echo Opening Bongora in your browser: http://127.0.0.1:5500/
start "" "http://127.0.0.1:5500/"
echo Keep the marketplace and chatbot server windows open while using Bongora.
exit /b 0

:marketplace_is_running
powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; try { $data=Invoke-RestMethod 'http://127.0.0.1:5500/api/version' -TimeoutSec 2; if ($data.version -and $data.seller_registration -eq 'separate') { exit 0 } } catch {}; exit 1" >nul 2>&1
exit /b %errorlevel%

:wait_for_marketplace
powershell -NoProfile -Command "$ProgressPreference='SilentlyContinue'; $deadline=[DateTime]::UtcNow.AddSeconds(45); do { try { $data=Invoke-RestMethod 'http://127.0.0.1:5500/api/version' -TimeoutSec 2; if ($data.version -and $data.seller_registration -eq 'separate') { exit 0 } } catch {}; Start-Sleep -Seconds 1 } while ([DateTime]::UtcNow -lt $deadline); exit 1" >nul 2>&1
exit /b %errorlevel%
