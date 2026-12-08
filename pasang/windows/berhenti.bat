@echo off
rem Hentikan server sehingga laptop dihidupkan semula (atau mula-semula.bat dijalankan).
net session >nul 2>&1
if errorlevel 1 (
  echo Sila klik kanan fail ini dan pilih "Run as administrator".
  pause
  exit /b 1
)
schtasks /end /tn "ScanPesan" >nul 2>&1
taskkill /f /im node.exe >nul 2>&1
echo Server dihentikan.
pause
