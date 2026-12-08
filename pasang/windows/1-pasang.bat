@echo off
setlocal
title Scan ^& Pesan - Pasang
cd /d "%~dp0..\.."
set "ROOT=%CD%"

net session >nul 2>&1
if errorlevel 1 (
  echo.
  echo  Sila klik kanan fail ini dan pilih "Run as administrator".
  echo.
  pause
  exit /b 1
)

echo.
echo  ===== Scan ^& Pesan: pasang di laptop =====
echo  Folder: %ROOT%
echo.

rem ---------- 1. Node.js ----------
where node >nul 2>&1
if not errorlevel 1 goto node_ok
echo  [1/5] Memasang Node.js (perlu internet, 1-3 minit)...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
set "PATH=%PATH%;C:\Program Files\nodejs"
where node >nul 2>&1
if not errorlevel 1 goto node_ok
echo.
echo  Node.js gagal dipasang. Muat turun versi LTS dari https://nodejs.org
echo  pasang, kemudian jalankan fail ini semula.
start https://nodejs.org
pause
exit /b 1
:node_ok
echo  [1/5] Node.js sedia ada.

rem ---------- 2. Komponen ----------
echo  [2/5] Memasang komponen sistem...
call npm ci --omit=dev --no-audit --no-fund
if errorlevel 1 (
  echo  Gagal memasang komponen. Semak sambungan internet dan cuba lagi.
  pause
  exit /b 1
)

rem ---------- 3. PIN ----------
if exist config.env goto config_ok
echo.
echo  [3/5] Tetapkan PIN (nombor sahaja, 4-6 digit). Simpan baik-baik.
:ask_admin
set "ADMIN_PIN="
set /p "ADMIN_PIN=  PIN admin (pengurus): "
echo %ADMIN_PIN%| findstr /r "^[0-9][0-9][0-9][0-9][0-9]*$" >nul || (echo   PIN mesti sekurang-kurangnya 4 nombor. & goto ask_admin)
:ask_staff
set "STAFF_PIN="
set /p "STAFF_PIN=  PIN staff (dapur dan runner): "
echo %STAFF_PIN%| findstr /r "^[0-9][0-9][0-9][0-9][0-9]*$" >nul || (echo   PIN mesti sekurang-kurangnya 4 nombor. & goto ask_staff)
if "%STAFF_PIN%"=="%ADMIN_PIN%" (echo   PIN staff mesti lain daripada PIN admin. & goto ask_staff)
> config.env echo PORT=3000
>> config.env echo ADMIN_PIN=%ADMIN_PIN%
>> config.env echo STAFF_PIN=%STAFF_PIN%
>> config.env echo PUBLIC_URL=
>> config.env echo TZ=Asia/Kuala_Lumpur
>> config.env echo BACKUP_KEEP_DAYS=14
:config_ok
echo  [3/5] Tetapan disimpan dalam config.env

rem ---------- 4. Laptop jangan tidur ----------
echo  [4/5] Laptop tidak akan tidur bila dicas, dan tutup skrin tidak mematikannya...
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT
rem Matikan "Fast startup" supaya sistem sentiasa mula semula dengan betul.
powercfg /hibernate off
netsh advfirewall firewall delete rule name="ScanPesan" >nul 2>&1
netsh advfirewall firewall add rule name="ScanPesan" dir=in action=allow protocol=TCP localport=3000 >nul

rem ---------- 5. Mula sendiri bila laptop hidup ----------
echo  [5/5] Sistem akan mula sendiri setiap kali laptop dihidupkan...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0pasang-tugas.ps1" -Root "%ROOT%"
if errorlevel 1 (
  echo  Gagal daftar tugas automatik.
  pause
  exit /b 1
)
call "%~dp0mula-semula.bat" senyap

echo.
echo  ===== Siap =====
echo  Sistem sedang berjalan di http://localhost:3000
echo  Langkah seterusnya: jalankan 2-internet.bat supaya telefon penonton boleh capai.
echo.
start http://localhost:3000/admin
pause
