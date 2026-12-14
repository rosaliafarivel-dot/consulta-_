@echo off
setlocal
set "CP_ENTRY=%~dp0backend\dist\server.js"
powershell -NoProfile -Command "$procesos = Get-CimInstance Win32_Process -Filter 'Name=''node.exe''' | Where-Object { $_.CommandLine.EndsWith(([char]34 + $env:CP_ENTRY + [char]34), [StringComparison]::OrdinalIgnoreCase) }; if ($procesos) { foreach ($proceso in $procesos) { Stop-Process -Id $proceso.ProcessId } } else { Write-Host 'Control de Personal no se inicio con INICIAR_SISTEMA.bat.' }"
endlocal
