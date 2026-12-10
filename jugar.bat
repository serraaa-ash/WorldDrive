@echo off
cd /d "%~dp0"
rem WorldDrive: busca un Node portatil (cualquier carpeta node-v...-win-x64) aqui o en al-volante; si no, el instalado
set "NODEDIR="
for /d %%D in ("%~dp0node-v*-win-x64" "%~dp0..\al-volante\node-v*-win-x64" "%~dp0..\..\al-volante\node-v*-win-x64") do if exist "%%~D\node.exe" if not defined NODEDIR set "NODEDIR=%%~D"
if defined NODEDIR (set "PATH=%NODEDIR%;%PATH%") else (
  where node >nul 2>nul || (echo No encuentro Node. Descarga el .zip "Windows Binary" de nodejs.org y descomprimelo dentro de esta carpeta. & pause & exit /b)
)
echo Usando Node: & node -v
if not exist node_modules for %%M in ("..\al-volante\node_modules" "..\..\al-volante\node_modules") do if exist "%%~M\vite" if not exist node_modules (
  echo Copiando las librerias de al-volante, tarda un poco la primera vez...
  xcopy "%%~M" "node_modules\" /E /I /Q /Y >nul
)
if not exist node_modules call npm.cmd install --legacy-peer-deps
call npm.cmd run dev
pause
