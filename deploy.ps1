# ==========================================================================
# ALTITUD — Despliegue directo a Spaceship Hosting via FTPS (curl.exe)
# Uso: .\deploy.ps1
# Requiere archivo .env.deploy (copiado de .env.deploy.example)
# ==========================================================================

$ErrorActionPreference = "Stop"

$envFile = Join-Path $PSScriptRoot ".env.deploy"
if (-not (Test-Path $envFile)) {
    Write-Host "Falta el archivo .env.deploy. Copia .env.deploy.example a .env.deploy con tus datos FTP de Spaceship." -ForegroundColor Red
    exit 1
}

$cfg = @{}
Get-Content $envFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $parts = $line.Split("=", 2)
        $cfg[$parts[0].Trim()] = $parts[1].Trim()
    }
}

$hostName = $cfg["FTP_HOST"]
$user = $cfg["FTP_USER"]
$pass = $cfg["FTP_PASS"]
$remoteDir = ($cfg["FTP_REMOTE_DIR"]).TrimEnd("/")

$files = @(
    "index.html",
    "ventas.html",
    "styles.css",
    "store.js",
    "app.js",
    "ventas.js",
    "api/api.php",
    "api/config.php"
)

foreach ($rel in $files) {
    $localPath = Join-Path $PSScriptRoot $rel
    if (-not (Test-Path $localPath)) { continue }
    $remoteUrl = "ftp://$hostName$remoteDir/$rel"
    Write-Host "Subiendo $rel -> $remoteUrl" -ForegroundColor Cyan
    & curl.exe --silent --show-error --fail --ftp-create-dirs --max-time 20 --user "$user`:$pass" -T $localPath $remoteUrl
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Error al subir $rel (código $LASTEXITCODE)." -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

Write-Host "¡Despliegue a Spaceship completado!" -ForegroundColor Green
