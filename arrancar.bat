@echo off
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Este PC no tiene Node.js instalado: usa jugar.bat.
  pause
  exit /b
)
if not exist node_modules (
  echo Instalando dependencias la primera vez...
  call npm.cmd install --legacy-peer-deps
)
call npm.cmd run dev
pause
