@echo off
title GB HotDog POS Server
cd /d "%~dp0"

echo ==================================================
echo   GB HotDog - Khoi dong May Chu Ban Hang (POS)
echo ==================================================

if not exist "client\dist\index.html" (
  echo [1/2] Dang build giao dien Frontend...
  call npm --prefix client run build
  if errorlevel 1 (
    echo Loi khi build frontend!
    pause
    exit /b 1
  )
)

echo [2/2] Dang khoi dong Server tren cong 3005 (0.0.0.0)...
set NODE_ENV=production
node server/src/index.js
pause
