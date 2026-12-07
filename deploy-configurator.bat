@echo off
title boxxtool Camper Configurator (Deploy)
cd /d "%~dp0"

if not exist node_modules call npm install

echo Baue und veroeffentliche auf https://box.server24-7.net ...
call npm run deploy
echo.
pause
