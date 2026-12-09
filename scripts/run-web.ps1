# CampusPulse web app starter
# Compiles the backend + web server if needed and starts it at
# http://localhost:8080. Can be run from anywhere:
#   powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1  [port]
param(
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"

# project root = parent of the scripts\ folder this file lives in
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "==> CampusPulse web app" -ForegroundColor Cyan

# ---- compile when sources are newer than the compiled classes ----
$sources = Get-ChildItem -Path backend\src\campuspulse -Recurse -Filter *.java
$needBuild = -not (Test-Path "out\campuspulse\server\WebMain.class")
if (-not $needBuild) {
    $buildTime = (Get-Item "out/campuspulse/server/WebMain.class").LastWriteTime
    foreach ($src in $sources) {
        if ($src.LastWriteTime -gt $buildTime) { $needBuild = $true; break }
    }
}

if ($needBuild) {
    Write-Host "==> Compiling Java sources..." -ForegroundColor Cyan
    javac -encoding UTF-8 -d out backend\src\campuspulse\Main.java backend\src\campuspulse\CampusPulseApp.java `
        backend\src\campuspulse\Phase3Test.java backend\src\campuspulse\Phase4Test.java `
        backend\src\campuspulse\Phase5_5Test.java backend\src\campuspulse\SeedData.java `
        backend\src\campuspulse\ai\*.java backend\src\campuspulse\exception\*.java `
        backend\src\campuspulse\manager\*.java backend\src\campuspulse\model\*.java `
        backend\src\campuspulse\storage\*.java backend\src\campuspulse\server\*.java
    if (-not $?) { throw "Compilation failed - see javac output above." }
    Write-Host "    compiled OK" -ForegroundColor Green
} else {
    Write-Host "==> Classes up to date (skipping compile)" -ForegroundColor DarkGray
}

# ---- start the server (Ctrl+C stops it cleanly) ----
Write-Host "==> Starting web server on port $Port..." -ForegroundColor Cyan
Write-Host ""
java -cp out campuspulse.server.WebMain $Port
