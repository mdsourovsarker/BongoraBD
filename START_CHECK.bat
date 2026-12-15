@echo off
setlocal
cd /d "%~dp0"
echo BongoraBD Portable - Existing Data - Keep this window open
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
  echo Python not found. Install Python 3.12 or newer from https://www.python.org/downloads/windows/
  echo Python 3.11 or newer is required. Then run START_CHECK.bat again.
  goto finished
)
%BOOTSTRAP_PYTHON% Setup_Bongora.py
if errorlevel 1 goto finished
"%~dp0.venv\Scripts\python.exe" Portable_Check.py
:finished
echo.
echo Server stopped. Read any error above.
pause
