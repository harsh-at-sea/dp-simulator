# serve.ps1 - a tiny web server for this folder, so the simulator opens without VS Code.
# Started by "START SIMULATOR.bat". Only this laptop can reach it (localhost). Close the window to stop it.
param([switch]$NoBrowser)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.mjs'='text/javascript; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.png'='image/png'; '.jpg'='image/jpeg'; '.svg'='image/svg+xml'; '.json'='application/json'; '.bin'='application/octet-stream'; '.woff2'='font/woff2'; '.pdf'='application/pdf' }

$listener = $null
foreach ($port in 5610..5630) {
  $try = New-Object System.Net.HttpListener
  $try.Prefixes.Add("http://localhost:$port/")
  try { $try.Start(); $listener = $try; break } catch { $try.Close() }
}
if ($null -eq $listener) { Write-Host 'Could not start: ports 5610 to 5630 are all busy. Restart the laptop and try again.'; exit 1 }

$url = "http://localhost:$port/index.html"
Write-Host ''
Write-Host "  MV AEMA DP simulator is running at $url"
Write-Host '  Keep this window open. Close it when you are finished.'
Write-Host ''
if (-not $NoBrowser) { try { Start-Process 'chrome.exe' $url -ErrorAction Stop } catch { Start-Process $url } }

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $response = $context.Response
  try {
    $name = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
    if ($name -eq '') { $name = 'index.html' }
    $file = [IO.Path]::GetFullPath((Join-Path $root $name))
    $inside = $file.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)
    if ($inside -and [IO.File]::Exists($file)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $type = $types[[IO.Path]::GetExtension($file).ToLower()]
      if (-not $type) { $type = 'application/octet-stream' }
      $response.ContentType = $type
      $response.Headers.Add('Cache-Control', 'no-cache')
      $response.ContentLength64 = $bytes.Length
      $response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $response.StatusCode = 404 }
  } catch { } finally { try { $response.Close() } catch { } }
}
