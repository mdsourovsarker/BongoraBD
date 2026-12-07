@echo off
cd /d "%~dp0"
python -c "import Safe_Update; Safe_Update.backup()"
pause
