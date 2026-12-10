param([string]$Label = 'before', [Parameter(Mandatory = $true)][int[]]$ServerIds)
$ErrorActionPreference = 'Stop'
function Get-Sample {
  $items = @(Get-Process -Id $ServerIds -ErrorAction Stop)
  return @{ cpu = ($items | Measure-Object CPU -Sum).Sum; privateMB = [math]::Round(($items | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB, 1) }
}
$routes = @('/', '/athletes', '/ligues', '/medecins')
foreach ($route in $routes) { $null = Invoke-WebRequest -Uri "http://localhost:3006$route" -UseBasicParsing -TimeoutSec 90 }
$idleStart = Get-Sample
Start-Sleep -Seconds 5
$idleEnd = Get-Sample
$before = Get-Sample
$watch = [Diagnostics.Stopwatch]::StartNew()
$results = @()
foreach ($round in 1..2) {
  foreach ($route in $routes) {
    $requestWatch = [Diagnostics.Stopwatch]::StartNew()
    $response = Invoke-WebRequest -Uri "http://localhost:3006$route" -UseBasicParsing -TimeoutSec 90
    $results += @{ route = $route; status = $response.StatusCode; milliseconds = $requestWatch.ElapsedMilliseconds; bytes = $response.RawContentLength }
  }
}
$after = Get-Sample
$report = @{ label = $Label; date = [DateTime]::UtcNow.ToString('o'); processIds = $ServerIds; idleSeconds = 5; idleCpuMs = [math]::Round(($idleEnd.cpu - $idleStart.cpu) * 1000, 2); requestCpuMs = [math]::Round(($after.cpu - $before.cpu) * 1000, 2); elapsedMs = $watch.ElapsedMilliseconds; privateMB = $after.privateMB; requests = $results; limitations = 'Development server; includes Next compilation/watchers and concurrent users. HTTP wall time includes Google/network. No production CPU claim or personal data recorded.' }
$null = New-Item -ItemType Directory -Force -Path 'docs/performance/cpu-2026-12-09'
$report | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 -LiteralPath "docs/performance/cpu-2026-12-09/server-$Label.json"
$report | ConvertTo-Json -Depth 5 -Compress
