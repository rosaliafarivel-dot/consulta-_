@echo off
setlocal
set "INTEGRA_ROOT=%~dp0"

where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo No se encontro npm. Instala Node.js y vuelve a intentarlo.
  pause
  exit /b 1
)
where ionic.cmd >nul 2>&1
if errorlevel 1 (
  echo No se encontro Ionic CLI. Instalalo con: npm install -g @ionic/cli
  pause
  exit /b 1
)

if not exist "%INTEGRA_ROOT%backend\package.json" (
  echo No se encontro el backend en "%INTEGRA_ROOT%backend".
  pause
  exit /b 1
)
if not exist "%INTEGRA_ROOT%frontend\package.json" (
  echo No se encontro el frontend en "%INTEGRA_ROOT%frontend".
  pause
  exit /b 1
)
if not exist "%INTEGRA_ROOT%backend\node_modules\.bin\nodemon.cmd" (
  echo Faltan dependencias del backend. Ejecuta instalar-dependencias.bat.
  pause
  exit /b 1
)
if not exist "%INTEGRA_ROOT%frontend\node_modules\.bin\ng.cmd" (
  echo Faltan dependencias del frontend. Ejecuta instalar-dependencias.bat.
  pause
  exit /b 1
)
if not exist "%INTEGRA_ROOT%backend\.env" (
  echo Falta backend\.env. Configura la conexion de PostgreSQL antes de iniciar.
  pause
  exit /b 1
)

if exist "%INTEGRA_ROOT%controldepersonal\backend\.env" (
  start "INTEGRA Control de Personal" /D "%INTEGRA_ROOT%controldepersonal" cmd /k "call INICIAR_SISTEMA.bat"
)

start "INTEGRA Backend" /D "%INTEGRA_ROOT%backend" cmd /k "npm run dev"
start "INTEGRA Frontend" /D "%INTEGRA_ROOT%frontend" cmd /k "ionic serve"

echo INTEGRA se esta iniciando. Revisa las ventanas del backend y frontend.
endlocal
