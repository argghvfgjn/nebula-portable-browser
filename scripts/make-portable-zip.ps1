param(
    [Parameter(Mandatory = $true)]
    [string]$DistDir,

    [Parameter(Mandatory = $true)]
    [string]$OutputZip,

    [string]$AppName = "Nebula Browser"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $DistDir)) {
    throw "Dist directory not found: $DistDir"
}

$stagingRoot = Join-Path ([System.IO.Path]::GetDirectoryName($OutputZip)) "portable-staging"
if (Test-Path $stagingRoot) {
    Remove-Item -Recurse -Force $stagingRoot
}

$bundleName = "NebulaBrowser-Portable"
$bundleDir = Join-Path $stagingRoot $bundleName
$appDir = Join-Path $bundleDir "app"
New-Item -ItemType Directory -Force -Path $bundleDir | Out-Null

$packageZip = Get-ChildItem -Path $DistDir -Filter "*.zip" -File |
    Where-Object {
        $_.Name -match '\.(win64|win32|win64-aarch64)\.zip$' -and
        $_.Name -notlike "*.tests.*" -and
        $_.Name -notlike "*xpt_artifacts*" -and
        $_.Name -notlike "*crashreporter*" -and
        $_.Name -notlike "*jsshell*"
    } |
    Sort-Object Length -Descending |
    Select-Object -First 1

if ($packageZip) {
    Write-Host "Extracting packaged ZIP: $($packageZip.FullName) ($($packageZip.Length) bytes)"
    $extractTmp = Join-Path $stagingRoot "extracted"
    Expand-Archive -Path $packageZip.FullName -DestinationPath $extractTmp -Force
    $innerFirefoxDir = Join-Path $extractTmp "firefox"
    if (Test-Path $innerFirefoxDir) {
        Move-Item -Path $innerFirefoxDir -Destination $appDir
    } else {
        Move-Item -Path $extractTmp -Destination $appDir
    }
    if (Test-Path $extractTmp) {
        Remove-Item -Recurse -Force $extractTmp
    }
} elseif (Test-Path (Join-Path $DistDir "firefox")) {
    Write-Host "Copying staged directory: $(Join-Path $DistDir 'firefox')"
    Copy-Item -Path (Join-Path $DistDir "firefox") -Destination $appDir -Recurse -Force
} else {
    throw "Neither packaged ZIP nor staged 'firefox' directory was found in $DistDir"
}

$exePath = Join-Path $appDir "firefox.exe"
if (-not (Test-Path $exePath)) {
    throw "Expected executable not found in portable package: $exePath"
}

$appIniPath = Join-Path $appDir "application.ini"
if (Test-Path $appIniPath) {
    Write-Host "application.ini identity:"
    Get-Content $appIniPath | Select-String -Pattern "^(Name|CodeName|Vendor|Version)="
}

# Verify multi-locale (ja + en-US) resources inside packaged omni.ja
try {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $omniPath = Join-Path $appDir "omni.ja"
    $browserOmniPath = Join-Path $appDir "browser\omni.ja"
    foreach ($archivePath in @($omniPath, $browserOmniPath)) {
        if (Test-Path $archivePath) {
            $zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
            try {
                $jaCount = ($zip.Entries | Where-Object { $_.FullName -like "*localization/ja/*" -or $_.FullName -like "*chrome/ja/*" }).Count
                $multiEntry = $zip.Entries | Where-Object { $_.FullName -like "*multilocale.txt" } | Select-Object -First 1
                Write-Host "Inspect $($archivePath): ja entries = $jaCount"
                if ($multiEntry) {
                    $reader = New-Object System.IO.StreamReader($multiEntry.Open())
                    Write-Host "multilocale.txt: $($reader.ReadToEnd().Trim())"
                    $reader.Dispose()
                }
            } finally {
                $zip.Dispose()
            }
        }
    }
} catch {
    Write-Warning "Could not inspect omni.ja locale entries: $_"
}

$launcherBat = @"
@echo off
setlocal
if not exist "%~dp0profile" mkdir "%~dp0profile"
start "" "%~dp0app\firefox.exe" -no-remote -profile "%~dp0profile" %*
"@
[System.IO.File]::WriteAllText((Join-Path $bundleDir "launch-portable.bat"), $launcherBat, [System.Text.Encoding]::ASCII)

$readmeTxt = @"
$AppName (Windows Portable)

1. Extract all files from this ZIP archive.
2. Double-click launch-portable.bat to start $AppName.
3. User profile data is stored locally in the "profile" folder next to launch-portable.bat.
"@
[System.IO.File]::WriteAllText((Join-Path $bundleDir "README.txt"), $readmeTxt, [System.Text.UTF8Encoding]::new($false))

if (Test-Path $OutputZip) {
    Remove-Item -Force $OutputZip
}

Write-Host "Creating portable ZIP: $OutputZip"
Compress-Archive -Path $bundleDir -DestinationPath $OutputZip -CompressionLevel Optimal
Remove-Item -Recurse -Force $stagingRoot
Write-Host "Portable ZIP created successfully: $OutputZip"
