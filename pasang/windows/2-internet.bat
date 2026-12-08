@echo off
setlocal
title Scan ^& Pesan - Sambung ke internet
cd /d "%~dp0..\.."
set "PATH=%PATH%;C:\Program Files\Tailscale"

net session >nul 2>&1
if errorlevel 1 (
  echo  Sila klik kanan fail ini dan pilih "Run as administrator".
  pause
  exit /b 1
)

where tailscale >nul 2>&1
if not errorlevel 1 goto ts_ok
echo.
echo  Tailscale belum dipasang. Halaman muat turun akan dibuka.
echo  1. Pasang Tailscale dan log masuk (boleh guna akaun Google).
echo  2. Kemudian jalankan fail ini semula.
start https://tailscale.com/download/windows
pause
exit /b 1
:ts_ok

echo.
echo  Membuka alamat awam melalui Tailscale Funnel...
echo  Jika keluar link "To enable, visit", buka link itu, tekan Enable, dan tunggu.
echo.
tailscale funnel --bg 3000
if errorlevel 1 (
  echo.
  echo  Funnel belum berjaya. Ikut arahan di atas, kemudian jalankan fail ini semula.
  pause
  exit /b 1
)

for /f "usebackq delims=" %%u in (`powershell -NoProfile -Command "'https://' + (tailscale status --json | ConvertFrom-Json).Self.DNSName.TrimEnd('.')"`) do set "URL=%%u"
if not defined URL set "URL=https://"
if "%URL%"=="https://" (
  echo  Tidak dapat baca alamat Tailscale. Semak "tailscale status".
  pause
  exit /b 1
)
powershell -NoProfile -Command "(Get-Content 'config.env') -replace '^PUBLIC_URL=.*','PUBLIC_URL=%URL%' | Set-Content 'config.env'"
call "%~dp0mula-semula.bat" senyap

echo.
echo  ===== Siap =====
echo  Alamat untuk penonton (dalam QR):  %URL%
echo  Dapur  : %URL%/dapur
echo  Runner : %URL%/runner
echo  Admin  : %URL%/admin
echo.
echo  Cuba buka %URL% di telefon guna data (matikan wifi) untuk pastikan ia jalan.
echo  Lepas itu cetak poster dari Admin, tab "QR & DuitNow".
timeout /t 5 /nobreak >nul
start %URL%/admin
pause
