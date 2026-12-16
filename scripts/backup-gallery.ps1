# Requires PowerShell 7 and an authenticated Netlify CLI. Downloads data only.
param([string]$Cli = 'netlify.cmd')
$ErrorActionPreference = 'Stop'
$env:NETLIFY_SITE_ID = '17741d69-bc86-43b0-974c-095ccf8a9b21'
$env:NETLIFY_CLI_TELEMETRY_DISABLED = '1'
$folder = New-Item -ItemType Directory -Path (Join-Path $PSScriptRoot "../.packages/gallery-backup-$([guid]::NewGuid().ToString('N'))")
foreach ($store in @('scratch-gallery-leaderboard-events', 'scratch-gallery-play-events')) {
  $listing = & $Cli blobs:list $store --json | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or !$listing.blobs.Count) { throw '無法確認來源項目，停止備份' }
  $target = (New-Item -ItemType Directory -Path (Join-Path $folder.FullName $store)).FullName
  $listing.blobs | ForEach-Object -Parallel {
    $key = $_.key
    if ($key -notmatch '^[a-f0-9-]{36}/([a-f0-9-]{36}|[a-f0-9]{64})$') { throw '未知資料鍵' }
    $file = Join-Path $using:target $key.Replace('/', '_')
    & $using:Cli blobs:get $using:store $key -O $file 1>$null
    if ($LASTEXITCODE -ne 0) { throw '備份讀取失敗' }
  } -ThrottleLimit 4
  $check = & $Cli blobs:list $store --json | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0 -or (Get-ChildItem -LiteralPath $target -File).Count -ne $listing.blobs.Count -or
      (Compare-Object $listing.blobs $check.blobs -Property key,etag)) { throw '備份不完整或來源異動，請重試' }
}
Write-Output ".packages/$($folder.Name)"
