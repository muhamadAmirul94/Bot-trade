@echo off
rem Mula semula server (contoh: selepas tukar config.env).
net session >nul 2>&1
if errorlevel 1 (
  echo Sila klik kanan fail ini dan pilih "Run as administrator".
  pause
  exit /b 1
)
schtasks /end /tn "ScanPesan" >nul 2>&1
taskkill /f /im node.exe >nul 2>&1
timeout /t 2 /nobreak >nul
schtasks /run /tn "ScanPesan" >nul
if not "%~1"=="senyap" (
  echo Server dimulakan semula. Tunggu 5 saat dan buka http://localhost:3000/admin
  timeout /t 5 /nobreak >nul
  start http://localhost:3000/admin
)
