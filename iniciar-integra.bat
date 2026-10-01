@echo off
setlocal
set "ROOT=%~dp0"

if not exist "%ROOT%backend\package.json" (
  echo No se encontro el backend en "%ROOT%backend".
  pause
  exit /b 1
)
if not exist "%ROOT%frontend\package.json" (
  echo No se encontro el frontend en "%ROOT%frontend".
  pause
  exit /b 1
)
if not exist "%ROOT%backend\node_modules\.bin\prisma.cmd" (
  echo Faltan dependencias del backend. Ejecuta instalar-dependencias.bat.
  pause
  exit /b 1
)
if not exist "%ROOT%frontend\node_modules\.bin\ng.cmd" (
  echo Faltan dependencias del frontend. Ejecuta instalar-dependencias.bat.
  pause
  exit /b 1
)
if not exist "%ROOT%backend\.env" (
  echo Falta backend\.env. Configura la conexion de PostgreSQL antes de iniciar.
  pause
  exit /b 1
)

netstat -ano -p tcp | findstr /R /C:":3011 .*LISTENING" >nul
if errorlevel 1 (
  start "INTEGRA Backend - puerto 3011" /D "%ROOT%backend" cmd /k npm start
) else (
  echo Puerto 3011 ocupado; se omite iniciar el backend para evitar EADDRINUSE.
)

netstat -ano -p tcp | findstr /R /C:":4211 .*LISTENING" >nul
if errorlevel 1 (
  start "INTEGRA Frontend - puerto 4211" /D "%ROOT%frontend" cmd /k npm start
) else (
  echo Puerto 4211 ocupado; se omite iniciar el frontend duplicado.
)

echo INTEGRA se esta iniciando. Revisa las ventanas del backend y frontend.
endlocal
