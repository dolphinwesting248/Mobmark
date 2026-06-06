# One-shot: pull all Mobmark files from device
# Usage: powershell -File pull-adb.ps1 [-Output ./mobmark-files]

param([string]$Output = "./mobmark-files")

$Package = "com.westing271831.Mobmark"
$Src = "files/mobmark"
$Tmp = "/sdcard/mobmark-pull"

Write-Host "Pulling from ${Package}/${Src} ..."

adb shell "run-as $Package cp -r ${Src}/. ${Tmp}/" 2>$null
New-Item -ItemType Directory -Force -Path $Output | Out-Null
adb pull "${Tmp}/" "$Output/"
adb shell "rm -rf ${Tmp}" 2>$null

Write-Host "Done → $Output"
Get-ChildItem $Output
