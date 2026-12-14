@echo off
title Sistema Control de Personal - Caja de Salud de Caminos y R.A.
color 0A

echo ==============================================================
echo   INICIANDO SISTEMA CONTROL DE PERSONAL - CSC y R.A.
echo   Stack: PostgreSQL 17 + Node.js/Express (3001) + Angular (4200)
echo ==============================================================
echo.

echo [1/2] Iniciando Backend API REST en http://localhost:3001 ...
start "Backend - Control de Personal" cmd /k "cd /d C:\xampp\htdocs\controldepersonal\backend && npm run dev"

timeout /t 3 /nobreak >nul

echo [2/2] Iniciando Frontend Angular en http://localhost:4200 ...
start "Frontend - Control de Personal" cmd /k "cd /d C:\xampp\htdocs\controldepersonal\frontend && npm start"

timeout /t 5 /nobreak >nul

echo.
echo ==============================================================
echo   EL SISTEMA ESTA EN EJECUCION
echo   - Frontend: http://localhost:4200
echo   - Backend:  http://localhost:3001/api/health
echo ==============================================================
echo Abriendo navegador en http://localhost:4200 ...
start http://localhost:4200
pause
