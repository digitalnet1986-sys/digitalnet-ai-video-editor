@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
call Find_Python.bat
if errorlevel 1 (
  echo Run Setup_Windows.bat in this folder first.
  pause
  exit /b 1
)
"%DN_PY%" app.py %*
if errorlevel 1 (
  pause
  exit /b 1
)
