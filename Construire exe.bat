@echo off
rem Construit dist\Webrtc_Call.exe. Il faut Node.js LTS et Internet.
setlocal
set "B=%TEMP%\webrtc-exe"
where npm >nul 2>nul || (echo Installe d'abord Node.js LTS : https://nodejs.org/ & pause & exit /b 1)
if exist "%B%" rmdir /s /q "%B%"
robocopy "%~dp0desktop" "%B%" /e /xd node_modules dist server >nul
robocopy "%~dp0public" "%B%\server\public" /e >nul
copy /y "%~dp0*.js" "%B%\server\" >nul
copy /y "%~dp0package.json" "%B%\server\" >nul
copy /y "%~dp0package-lock.json" "%B%\server\" >nul
pushd "%B%\server" || goto erreur
call npm ci --omit=dev || goto erreur
popd
echo Telechargement de cloudflared...
curl -fL -o "%B%\cloudflared.exe" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe || goto erreur
pushd "%B%" || goto erreur
call npm install || goto erreur
call npm run build || goto erreur
popd
if not exist "%~dp0dist" mkdir "%~dp0dist"
copy /y "%B%\dist\Webrtc_Call.exe" "%~dp0dist\" >nul || goto erreur
echo.
echo Termine : dist\Webrtc_Call.exe
explorer "%~dp0dist"
pause
exit /b 0
:erreur
echo.
echo La construction a echoue : copie le message ci-dessus.
pause
exit /b 1
