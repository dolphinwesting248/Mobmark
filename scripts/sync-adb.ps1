# ADB auto-sync — pull Mobmark files from device every N seconds
# Usage: powershell -File sync-adb.ps1 [-Interval 5] [-Output ./mobmark-files]

param(
  [int]$Interval = 5,
  [string]$Output = "./mobmark-files"
)

$Package = "com.westing271831.Mobmark"
$Src = "files/mobmark"
$Tmp = "/sdcard/mobmark-sync"

Write-Host "Mobmark ADB sync — every ${Interval}s"
Write-Host "  Package:  $Package"
Write-Host "  Output:   $(Resolve-Path $Output)"
Write-Host "  Ctrl+C to stop"
Write-Host ""

New-Item -ItemType Directory -Force -Path $Output | Out-Null

while ($true) {
  # Step 1: Copy from app sandbox to public storage
  adb shell "run-as $Package cp -r ${Src}/. ${Tmp}/" 2>$null

  # Step 2: Pull from device to computer
  $result = adb pull "${Tmp}/" "$Output/" 2>&1
  if ($result -notmatch "0 files pulled" -and $result -notmatch "No such file") {
    Write-Host "[$(Get-Date -Format HH:mm:ss)] Synced"
  }

  # Step 3: Clean up temp files on device
  adb shell "rm -rf ${Tmp}" 2>$null

  Start-Sleep -Seconds $Interval
}
