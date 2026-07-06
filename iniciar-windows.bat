@echo off
REM Doble clic para levantar la app en un servidor local y abrirla en el navegador.
cd /d "%~dp0"

set PORT=8080

echo Iniciando Mi Rutina en http://localhost:%PORT% ...
echo Deja esta ventana abierta mientras uses la app. Cierra la ventana para apagarla.

start "" http://localhost:%PORT%

where python >nul 2>nul
if %ERRORLEVEL%==0 (
    python -m http.server %PORT%
    goto :eof
)

where py >nul 2>nul
if %ERRORLEVEL%==0 (
    py -m http.server %PORT%
    goto :eof
)

where npx >nul 2>nul
if %ERRORLEVEL%==0 (
    npx --yes serve -l %PORT% .
    goto :eof
)

echo No encontre Python ni Node/npx instalados.
echo Instala Python desde https://www.python.org/downloads/ (marca "Add to PATH") e intenta de nuevo.
pause
