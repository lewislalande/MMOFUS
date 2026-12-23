@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Installe d'abord Node.js : https://nodejs.org & pause & exit /b 1)
call npm install --no-audit --no-fund || (pause & exit /b 1)
set MMOFUS_OUVRIR=1
call npm start
pause
