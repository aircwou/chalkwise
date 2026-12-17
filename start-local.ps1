$ErrorActionPreference = "Stop"

$repoRoot = $PSScriptRoot
$webDir = Join-Path $repoRoot "web"
$apiDir = Join-Path $repoRoot "api"
$envFile = Join-Path $webDir ".env.local"
$pythonExe = Join-Path $repoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $pythonExe)) { $pythonExe = Join-Path $repoRoot "cw\Scripts\python.exe" }
$nextCli = Join-Path $webDir "node_modules\next\dist\bin\next"

foreach ($requiredPath in @($envFile, $pythonExe, $nextCli)) {
    if (-not (Test-Path -LiteralPath $requiredPath)) {
        throw "Required file not found: $requiredPath"
    }
}

$nodeCommand = Get-Command "node.exe" -ErrorAction SilentlyContinue
if (-not $nodeCommand) {
    throw "Node.js is required. Install Node.js 20.9 or later and run this script again."
}

& $pythonExe -c "import dotenv, uvicorn" 2>$null
if ($LASTEXITCODE -ne 0) {
    throw "The Python environment is missing dependencies. Install them with: .\.venv\Scripts\python.exe -m pip install -r .\requirements.txt"
}

$shellCommand = Get-Command "powershell.exe" -ErrorAction SilentlyContinue
if (-not $shellCommand) {
    $shellCommand = Get-Command "pwsh.exe" -ErrorAction SilentlyContinue
}
if (-not $shellCommand) {
    throw "PowerShell is required to launch the service windows."
}

function Test-PortAvailable {
    param([int]$Port)

    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try {
        $listener.Start()
        return $true
    }
    catch {
        return $false
    }
    finally {
        $listener.Stop()
    }
}

function Test-LocalEndpoint {
    param([string]$Uri)

    try {
        $response = Invoke-WebRequest -Uri $Uri -UseBasicParsing -TimeoutSec 3
        return [int]$response.StatusCode -eq 200
    }
    catch {
        return $false
    }
}

function Start-LocalService {
    param(
        [string]$Name,
        [int]$Port,
        [string]$HealthUrl,
        [string]$Command
    )

    if (Test-LocalEndpoint $HealthUrl) {
        Write-Host "$Name is already responding on port $Port; reusing it."
        return
    }

    if (-not (Test-PortAvailable $Port)) {
        throw "Port $Port is already in use by another process. Stop it, then rerun this script."
    }

    $encodedCommand = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($Command))
    Start-Process -FilePath $shellCommand.Source `
        -ArgumentList @("-NoExit", "-EncodedCommand", $encodedCommand) | Out-Null
    Write-Host "Starting $Name on port $Port..."
}

$apiDirLiteral = $apiDir.Replace("'", "''")
$pythonExeLiteral = $pythonExe.Replace("'", "''")
$apiCommand = @"
Set-Location -LiteralPath '$apiDirLiteral'
& '$pythonExeLiteral' -c "from dotenv import load_dotenv; load_dotenv(r'..\web\.env.local'); import uvicorn; uvicorn.run('index:app', host='127.0.0.1', port=8000)"
"@

$webDirLiteral = $webDir.Replace("'", "''")
$nodeExeLiteral = $nodeCommand.Source.Replace("'", "''")
$nextCliLiteral = $nextCli.Replace("'", "''")
$webCommand = @"
Set-Location -LiteralPath '$webDirLiteral'
& '$nodeExeLiteral' '$nextCliLiteral' dev --hostname 127.0.0.1
"@

Start-LocalService -Name "Chalkwise API" -Port 8000 `
    -HealthUrl "http://127.0.0.1:8000/api/health" -Command $apiCommand
Start-LocalService -Name "Chalkwise web app" -Port 3000 `
    -HealthUrl "http://127.0.0.1:3000" -Command $webCommand

foreach ($endpoint in @(
    @{ Name = "API"; Url = "http://127.0.0.1:8000/api/health" },
    @{ Name = "Web app"; Url = "http://127.0.0.1:3000" }
)) {
    $deadline = (Get-Date).AddSeconds(60)
    while (-not (Test-LocalEndpoint $endpoint.Url) -and (Get-Date) -lt $deadline) {
        Start-Sleep -Seconds 1
    }

    if (-not (Test-LocalEndpoint $endpoint.Url)) {
        throw "$($endpoint.Name) did not become ready at $($endpoint.Url). Check its service window for errors."
    }
}

Write-Host ""
Write-Host "Chalkwise is ready:"
Write-Host "  Web app: http://localhost:3000"
Write-Host "  API:     http://localhost:8000/api/health"
Write-Host "Close the service windows to stop the servers."
