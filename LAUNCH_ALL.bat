@echo off
echo ==========================================
echo   SINCHANA CLINIC — Launching All Pages
echo ==========================================
echo.

set "DIR=%~dp0"

echo Opening Hub and all clinic pages in Chrome...

powershell -command "Start-Process 'chrome' -ArgumentList ('file:///' + [uri]::EscapeUriString('%DIR%hub.html').Replace('\','/'))"
timeout /t 1 /nobreak >nul
powershell -command "Start-Process 'chrome' -ArgumentList ('file:///' + [uri]::EscapeUriString('%DIR%index.html').Replace('\','/'))"
timeout /t 1 /nobreak >nul
powershell -command "Start-Process 'chrome' -ArgumentList ('file:///' + [uri]::EscapeUriString('%DIR%queue.html').Replace('\','/'))"
timeout /t 1 /nobreak >nul
powershell -command "Start-Process 'chrome' -ArgumentList ('file:///' + [uri]::EscapeUriString('%DIR%doctor.html').Replace('\','/'))"
timeout /t 1 /nobreak >nul
powershell -command "Start-Process 'chrome' -ArgumentList ('file:///' + [uri]::EscapeUriString('%DIR%medicine.html').Replace('\','/'))"
timeout /t 1 /nobreak >nul
powershell -command "Start-Process 'chrome' -ArgumentList ('file:///' + [uri]::EscapeUriString('%DIR%admin.html').Replace('\','/'))"

echo.
echo All pages launched!
echo.
echo   hub.html       : Main Dashboard (Open All button)
echo   index.html     : Patient Registration
echo   queue.html     : Live Queue Display
echo   doctor.html    : Doctor Portal  (PIN: 0905)
echo   medicine.html  : Medicine Counter
echo   admin.html     : Admin Panel    (PIN: 0905)
echo.
pause
