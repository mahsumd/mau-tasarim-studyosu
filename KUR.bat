@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. Kuruluyor...
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  echo.
  echo Node.js kuruldu. Bu pencereyi kapatip KUR.bat dosyasina yeniden cift tiklayin.
  pause
  exit /b
)
node tools\kur.mjs
echo.
pause
