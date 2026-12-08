@echo off
rem Dijalankan oleh Task Scheduler. Mula semula server sendiri jika ia terhenti.
cd /d "%~dp0..\.."
if not exist data mkdir data
set "PATH=%PATH%;C:\Program Files\nodejs"
:loop
echo [%date% %time%] Server mula >> data\server.log
node --env-file=config.env server\index.js >> data\server.log 2>&1
echo [%date% %time%] Server berhenti, mula semula dalam 5 saat >> data\server.log
timeout /t 5 /nobreak >nul
goto loop
