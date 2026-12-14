@echo off
setlocal
cd /d "%~dp0"
if not exist "backend\.env" (
  echo Falta controldepersonal\backend\.env. Revisa INSTRUCCIONES_INTEGRACION.md.
  exit /b 1
)
if not exist "backend\node_modules\.bin\prisma.cmd" goto dependencias
if not exist "frontend\node_modules\.bin\ng.cmd" goto dependencias
if not exist "frontend\dist\frontend\browser\index.html" (
  call npm.cmd --prefix frontend run build
  if errorlevel 1 exit /b 1
)
cd backend
if not exist "dist\server.js" (
  call npm.cmd run build
  if errorlevel 1 exit /b 1
)
echo Control de Personal disponible desde INTEGRA o en http://127.0.0.1:3001/personal-app/
node "%~dp0backend\dist\server.js"
exit /b %ERRORLEVEL%

:dependencias
echo Ejecuta instalar-dependencias.bat desde la raiz de INTEGRA.
exit /b 1
