@echo off
setlocal
set "INSTALL_DIR=%LOCALAPPDATA%\LMD Sistemas\Printer Helper"
set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"

if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"
copy /Y "LMDPrinterHelper.exe" "%INSTALL_DIR%\LMDPrinterHelper.exe" >nul
copy /Y "send-raw.ps1" "%INSTALL_DIR%\send-raw.ps1" >nul
copy /Y "start-helper.vbs" "%INSTALL_DIR%\start-helper.vbs" >nul
if not exist "%INSTALL_DIR%\.env" copy /Y "helper.env" "%INSTALL_DIR%\.env" >nul
copy /Y "start-helper.vbs" "%STARTUP_DIR%\LMD Printer Helper.vbs" >nul

wscript.exe "%INSTALL_DIR%\start-helper.vbs"
start "" "http://127.0.0.1:3210/health"
exit /b 0
