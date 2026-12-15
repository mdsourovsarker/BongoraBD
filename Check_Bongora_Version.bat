@echo off
setlocal
cd /d "%~dp0"
echo === BongoraBD local files ===
findstr /C:"data-demo="seller-register"" frontend\become-seller.html
findstr /C:"/api/seller-register" frontend\auth.js
findstr /C:"0.7.2" backend\server.py
echo.
echo === Running server version ===
powershell -NoProfile -Command "try { (Invoke-RestMethod 'http://127.0.0.1:5500/api/version' -TimeoutSec 3) | ConvertTo-Json } catch { Write-Host 'Old server, wrong port, or server stopped.' }"
echo.
echo If version is not 0.7.2, close the OLD server window and restart Start_Bongora.bat.
pause
