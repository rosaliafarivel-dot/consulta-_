@echo off
title Deteniendo Sistema Control de Personal
echo Deteniendo procesos en puertos 3001 y 4200...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3001,4200 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"
echo Sistema detenido.
pause
