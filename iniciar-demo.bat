@echo off
title Coffee's POS - Demo local con Brevo y iPad
color 0A
chcp 65001 >nul
cls

echo ===================================================================
echo              COFFEE'S POS - DEMO LOCAL (UNIFICADO)
echo ===================================================================
echo.
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;C:\Program Files\Docker\Docker\resources\bin;%PATH%"

echo [1/5] Verificando Docker...
docker ps >nul 2>&1
if %errorlevel% equ 0 goto docker_listo
echo [INFO] Abriendo Docker Desktop...
start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
set intentos=0
:esperar_docker
timeout /t 3 /nobreak >nul
docker ps >nul 2>&1
if %errorlevel% equ 0 goto docker_listo
set /a intentos+=1
if %intentos% geq 20 goto docker_fallo
goto esperar_docker

:docker_fallo
color 0C
echo [ERROR] Docker no respondio. Abre Docker Desktop y vuelve a ejecutar.
pause
exit /b 1

:docker_listo
echo [2/5] Preparando PostgreSQL y migraciones...
cd backend
call npm.cmd run db:up
if errorlevel 1 goto error_db
call node --env-file=.env.docker node_modules/prisma/build/index.js migrate deploy
if errorlevel 1 goto error_db
cd ..

echo [3/5] Iniciando Backend API y Worker...
start "Backend API (3000)" cmd /k "title Backend API && cd /d %~dp0backend && node --env-file=.env --env-file=.env.docker --import tsx --watch src/server.ts"
timeout /t 4 /nobreak >nul
start "Worker de correo y expiraciones" cmd /k "title Worker && cd /d %~dp0backend && node --env-file=.env --env-file=.env.docker --import tsx src/worker/main.ts"

echo [4/5] Iniciando Frontend unificado...
start "Frontend unificado (5173)" cmd /k "title Frontend unificado && cd /d %~dp0frontend\unified && npm.cmd run dev"

echo [5/5] Preparando tunel HTTPS para iPad...
set "NGROK_DOMAIN="
if exist "%~dp0tunel-config.bat" call "%~dp0tunel-config.bat"
where ngrok >nul 2>&1
if %errorlevel% neq 0 goto sin_ngrok
if defined NGROK_DOMAIN (
    start "Tunel ngrok" cmd /k "title Tunel ngrok && ngrok http 5173 --domain=%NGROK_DOMAIN%"
) else (
    start "Tunel ngrok" cmd /k "title Tunel ngrok && ngrok http 5173"
)
goto listo

:sin_ngrok
echo [AVISO] ngrok no esta instalado. La demo funciona en localhost,
echo         pero el iPad necesita el tunel HTTPS y la camara no estara disponible.

:listo
cls
color 0B
echo ===================================================================
echo                         DEMO EN EJECUCION
echo ===================================================================
echo.
echo  Computadora:  http://localhost:5173
echo  API local:    http://localhost:3000/api/v1/health
echo.
echo  iPad:
echo   1. Copia la URL https://... que muestra la ventana de ngrok.
echo   2. Abre esa URL en Safari.
echo   3. Inicia sesion y prueba el lector QR del POS.
echo   4. Si la camara falla, usa la entrada manual del codigo.
echo.
echo  Brevo:
echo   - Configura BREVO_API_KEY, MAIL_FROM y OUTBOX_ENCRYPTION_KEY en backend\.env
echo   - Prueba: cd backend ^&^& npm.cmd run mail:test -- tu-correo@ejemplo.com
echo.
echo  No cierres las ventanas mientras dure la demostracion.
echo ===================================================================
pause
exit /b 0

:error_db
color 0C
echo [ERROR] No se pudo preparar PostgreSQL. Revisa Docker y backend\.env.
pause
exit /b 1
