@echo off
title TrustLens launcher
cd /d "%~dp0"
echo ============================================
echo    TrustLens launcher
echo ============================================
echo Folder: %CD%
echo.

echo %CD% | find /I "\Temp\" >nul
if not errorlevel 1 (
  echo [!] You opened this file from inside the ZIP.
  echo     Right-click TrustLens.zip, choose "Extract All", open the extracted TrustLens folder
  echo     and double-click START-TrustLens.bat there.
  goto :end
)

if not exist "backend\package.json" (
  echo [!] backend folder not found. Keep START-TrustLens.bat inside the TrustLens folder.
  goto :end
)

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js is not installed.
  echo     Install the LTS version from https://nodejs.org , restart the computer, then run this file again.
  start "" https://nodejs.org
  goto :end
)
for /f "delims=" %%v in ('node -v') do echo Node.js %%v found.

if not exist "backend\.env" copy "backend\.env.example" "backend\.env" >nul

if not exist "backend\node_modules" (
  echo.
  echo Installing backend packages, please wait ^(first time only^)...
  pushd backend
  call npm install
  popd
)
if not exist "frontend\node_modules" (
  echo.
  echo Installing frontend packages, please wait ^(first time only^)...
  pushd frontend
  call npm install
  popd
)

echo.
echo Starting backend and frontend in two new windows. KEEP THEM OPEN.
start "TrustLens backend - keep open" /D "%~dp0backend" cmd /k npm run dev
start "TrustLens frontend - keep open" /D "%~dp0frontend" cmd /k npm run dev

echo Waiting for TrustLens to start...
timeout /t 10 /nobreak >nul
start "" http://localhost:5173
echo.
echo Dashboard opened at http://localhost:5173  (refresh if it says "refused to connect")

:end
echo.
pause
