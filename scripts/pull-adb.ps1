# Pull Mobmark files from device via ADB (PowerShell)
param(
    [string]$Output = "./mobmark-files"
)
$package = "com.westing271831.Mobmark"

Write-Host "Pulling files from device..."

# Run ADB and capture binary output via .NET (avoids PS encoding corruption)
$proc = New-Object System.Diagnostics.Process
$proc.StartInfo.FileName = "adb"
$proc.StartInfo.Arguments = "exec-out `"run-as $package tar -cf - files/mobmark`""
$proc.StartInfo.UseShellExecute = $false
$proc.StartInfo.RedirectStandardOutput = $true
$proc.StartInfo.RedirectStandardError = $true
$proc.StartInfo.CreateNoWindow = $true
$proc.Start() | Out-Null

# Read binary stream
$memStream = New-Object System.IO.MemoryStream
$buffer = New-Object byte[] 65536
try {
    while ($true) {
        $read = $proc.StandardOutput.BaseStream.Read($buffer, 0, 65536)
        if ($read -le 0) { break }
        $memStream.Write($buffer, 0, $read)
    }
} finally {
    $proc.WaitForExit()
    $stderr = $proc.StandardError.ReadToEnd()
    if ($stderr) { Write-Host "ADB error: $stderr" }
}

$size = $memStream.Length
if ($size -eq 0) {
    Write-Host "ERROR: No data received. Check:"
    Write-Host "  1. Device connected? Run: adb devices"
    Write-Host "  2. App installed and is debug build? (run-as only works on debug)"
    Write-Host "  3. Any .md files exist in the app?"
    exit 1
}

Write-Host "Received $('{0:N0}' -f $size) bytes"

# Save to temp file and extract
New-Item -ItemType Directory -Force -Path $Output | Out-Null
$tempTar = Join-Path $env:TEMP "mobmark-pull.tar"
try {
    [System.IO.File]::WriteAllBytes($tempTar, $memStream.ToArray())
    tar -xf $tempTar --strip-components=2 -C $Output 2>$null
    Write-Host "Done -> $Output"
    Get-ChildItem $Output
} finally {
    Remove-Item $tempTar -ErrorAction SilentlyContinue
}
$memStream.Dispose()
