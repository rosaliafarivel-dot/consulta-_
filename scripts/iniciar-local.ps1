$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$localRoot = Join-Path $projectRoot '.local'
$backendRoot = Join-Path $projectRoot 'backend'
$dataRoot = Join-Path $localRoot 'postgres'
$configPath = Join-Path $localRoot 'config.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Run-Checked([string]$Executable, [string[]]$Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "El comando $Executable terminó con código $LASTEXITCODE." }
}

New-Item -ItemType Directory -Path $localRoot -Force | Out-Null
$pgCmd = Get-Command initdb.exe -ErrorAction SilentlyContinue
if ($pgCmd) {
    $pgBin = Split-Path -Parent $pgCmd.Source
} else {
    $candidates = @(
        'C:\Program Files\PostgreSQL\18\bin',
        'C:\Program Files\PostgreSQL\17\bin',
        'C:\Program Files\PostgreSQL\16\bin',
        'C:\Program Files\PostgreSQL\15\bin'
    )
    $pgBin = $candidates | Where-Object { Test-Path (Join-Path $_ 'initdb.exe') } | Select-Object -First 1
    if (!$pgBin) { throw 'No se encontró initdb.exe de PostgreSQL instalado en la máquina.' }
    $env:PATH = "$pgBin;$env:PATH"
}
if (!(Test-Path -LiteralPath $configPath)) {
    $randomBytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($randomBytes)
    $password = ([BitConverter]::ToString($randomBytes)).Replace('-', '').ToLowerInvariant()
    $rng.GetBytes($randomBytes)
    $jwt = ([BitConverter]::ToString($randomBytes)).Replace('-', '').ToLowerInvariant()
    $rng.Dispose()
    $config = @{ port = 5433; username = 'postgres'; password = $password; jwt = $jwt }
    [IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json), $utf8)
}
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
$databaseUrl = 'postgresql://{0}:{1}@127.0.0.1:{2}/integra?schema=public' -f $config.username, $config.password, $config.port
$envPath = Join-Path $backendRoot '.env'
if (Test-Path -LiteralPath $envPath) {
    $currentEnv = [IO.File]::ReadAllText($envPath)
    if (!$currentEnv.Contains($databaseUrl)) {
        if ($currentEnv.Contains('TU_CONTRASE') -or $currentEnv.Contains('5432/integra_db')) {
            $envText = "DATABASE_URL=`"$databaseUrl`"`nPORT=3011`nJWT_SECRET=`"$($config.jwt)`"`nJWT_EXPIRES_IN=8h`nCORS_ORIGIN=http://localhost:4211`n"
            [IO.File]::WriteAllText($envPath, $envText, $utf8)
        } else {
            throw 'backend/.env ya tiene otra configuración. No se modificó ni se conectó a esa base de datos.'
        }
    }
} else {
    $envText = "DATABASE_URL=`"$databaseUrl`"`nPORT=3011`nJWT_SECRET=`"$($config.jwt)`"`nJWT_EXPIRES_IN=8h`nCORS_ORIGIN=http://localhost:4211`n"
    [IO.File]::WriteAllText($envPath, $envText, $utf8)
}

if (!(Test-Path -LiteralPath (Join-Path $dataRoot 'PG_VERSION'))) {
    Write-Host 'Inicializando PostgreSQL local del proyecto (puerto 5433)...'
    $passwordFile = Join-Path $localRoot 'init-password.txt'
    [IO.File]::WriteAllText($passwordFile, $config.password, $utf8)
    try {
        Run-Checked (Join-Path $pgBin 'initdb.exe') @('-D', $dataRoot, '-U', $config.username, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C', "--pwfile=$passwordFile")
    } finally {
        Remove-Item -LiteralPath $passwordFile -ErrorAction SilentlyContinue
    }
}
& (Join-Path $pgBin 'pg_ctl.exe') -D $dataRoot status *> $null
if ($LASTEXITCODE -ne 0) {
    Run-Checked (Join-Path $pgBin 'pg_ctl.exe') @('-D', $dataRoot, '-l', (Join-Path $localRoot 'postgres.log'), '-o', "-h 127.0.0.1 -p $($config.port)", '-w', 'start')
}

$previousPassword = $env:PGPASSWORD
$previousTimeout = $env:PGCONNECT_TIMEOUT
try {
    $env:PGPASSWORD = $config.password
    $env:PGCONNECT_TIMEOUT = '5'
    $connection = @('-h', '127.0.0.1', '-p', "$($config.port)", '-U', $config.username, '-w')
    $exists = & (Join-Path $pgBin 'psql.exe') @connection -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='integra'"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo conectar a la instancia local del proyecto.' }
    if ($exists -ne '1') {
        Run-Checked (Join-Path $pgBin 'createdb.exe') ($connection + @('integra'))
    }
    $tables = & (Join-Path $pgBin 'psql.exe') @connection -d integra -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo inspeccionar la base local.' }
    if ([int]$tables -eq 0) {
        Write-Host 'Restaurando el respaldo incluido en el repositorio...'
        $manifest = Get-Content -LiteralPath (Join-Path $backendRoot 'demo/base-compartida.manifest.json') -Raw | ConvertFrom-Json
        $backup = Join-Path $projectRoot $manifest.archivo
        if ((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash -ne $manifest.sha256) {
            throw 'El respaldo compartido no coincide con la huella del manifiesto.'
        }
        $sqlTemporal = Join-Path $localRoot ('restauracion-' + [Guid]::NewGuid().ToString('N') + '.sql')
        try {
            $entrada = [IO.File]::OpenRead($backup)
            try {
                $gzip = [IO.Compression.GZipStream]::new($entrada, [IO.Compression.CompressionMode]::Decompress)
                try {
                    $salida = [IO.File]::Create($sqlTemporal)
                    try { $gzip.CopyTo($salida) } finally { $salida.Dispose() }
                } finally { $gzip.Dispose() }
            } finally { $entrada.Dispose() }
            Run-Checked (Join-Path $pgBin 'psql.exe') ($connection + @('-d', 'integra', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-q', '-f', $sqlTemporal))
        } finally {
            Remove-Item -LiteralPath $sqlTemporal -ErrorAction SilentlyContinue
        }
        $demoConfig = Get-Content -LiteralPath (Join-Path $backendRoot 'demo/configuracion-demo.json') -Raw | ConvertFrom-Json
        $demoKey = $demoConfig.claveSelladoRecibos
        $demoEnv = [IO.File]::ReadAllText($envPath)
        if ($demoEnv -match '(?m)^RECIBO_SELLADO_CLAVE=') {
            if (!$demoEnv.Contains($demoKey)) { throw 'La base demo requiere la clave de sellado de backend/demo/configuracion-demo.json. Actualice RECIBO_SELLADO_CLAVE antes de iniciar.' }
        } else {
            [IO.File]::AppendAllText($envPath, "`nRECIBO_SELLADO_CLAVE=`"$demoKey`"`n", $utf8)
        }
        $env:RECIBO_SELLADO_CLAVE = $demoKey
    }
} finally {
    $env:PGPASSWORD = $previousPassword
    $env:PGCONNECT_TIMEOUT = $previousTimeout
}

Push-Location $backendRoot
try {
    Write-Host 'Comprobando el esquema actual del repositorio...'
    Run-Checked 'node' @('node_modules/prisma/build/index.js', 'migrate', 'deploy')
    # El esquema del repositorio contiene modelos recientes sin migración versionada.
    # No se habilita --accept-data-loss ni se reinicia ninguna base existente.
    Run-Checked 'node' @('node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate')
    $schemaPath = Join-Path $backendRoot 'prisma/schema.prisma'
    $clientSchemaPath = Join-Path $backendRoot 'node_modules/.prisma/client/schema.prisma'
    # Prisma formatea el esquema generado: ignorar únicamente diferencias de formato.
    $sourceSchema = ([IO.File]::ReadAllText($schemaPath) -replace '\s+', ' ').Trim()
    $clientSchema = if (Test-Path -LiteralPath $clientSchemaPath) {
        ([IO.File]::ReadAllText($clientSchemaPath) -replace '\s+', ' ').Trim()
    } else { '' }
    if ($sourceSchema -ne $clientSchema) {
        Run-Checked 'node' @('node_modules/prisma/build/index.js', 'generate')
    }
} finally { Pop-Location }

Run-Checked 'node' @((Join-Path $PSScriptRoot 'servicios-locales.cjs'))
