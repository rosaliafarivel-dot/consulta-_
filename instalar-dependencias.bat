@echo off
setlocal
set "ROOT=%~dp0"

where npm >nul 2>&1
if errorlevel 1 (
  echo No se encontro npm. Instala Node.js y vuelve a intentarlo.
  pause
  exit /b 1
)

if not exist "%ROOT%backend\node_modules\.bin\prisma.cmd" (
  echo Instalando dependencias del backend...
  pushd "%ROOT%backend"
  call npm ci
  if errorlevel 1 goto error
  popd
)

if not exist "%ROOT%frontend\node_modules\.bin\ng.cmd" (
  echo Instalando dependencias del frontend...
  pushd "%ROOT%frontend"
  call npm ci
  if errorlevel 1 goto error
  popd
)

echo Generando Prisma Client...
pushd "%ROOT%backend"
call npm run prisma:generate
if errorlevel 1 goto error
popd

echo Preparando Control de Personal...
pushd "%ROOT%controldepersonal\backend"
call npm ci
if errorlevel 1 goto error
call npm run prisma:generate
if errorlevel 1 goto error
call npm run build
if errorlevel 1 goto error
popd
pushd "%ROOT%controldepersonal\frontend"
call npm ci
if errorlevel 1 goto error
call npm run build
if errorlevel 1 goto error
popd

echo Dependencias listas. No se aplicaron migraciones a la base de datos.
pause
exit /b 0

:error
echo Hubo un error al instalar o preparar dependencias.
pause
exit /b 1
