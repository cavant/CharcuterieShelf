<#
.SYNOPSIS
  Non-interactive Android ADB UI smoke verification script for CharcuterieShelf.
.DESCRIPTION
  Auto-detects adb.exe (PATH or C:\Android\Sdk\platform-tools\adb.exe).
  If no Android device/emulator is attached, exits 0 cleanly with a skip notice.
  When a device is attached, installs the APK, launches com.CharcuterieShelf/.MainActivity,
  captures UI hierarchy XML and screenshot, and scans logcat for FATAL/ANR crashes.
#>
param(
  [string]$ApkPath = "android\app\build\outputs\apk\debug\app-debug.apk",
  [string]$OutDir = "tmp-ui-smoke"
)

$ErrorActionPreference = "Stop"

$adb = (Get-Command adb -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1)
if (-not $adb -and (Test-Path "C:\Android\Sdk\platform-tools\adb.exe")) {
  $adb = "C:\Android\Sdk\platform-tools\adb.exe"
}

if (-not $adb) {
  Write-Host "[SKIP] adb.exe not found in PATH or C:\Android\Sdk\platform-tools\adb.exe." -ForegroundColor Yellow
  exit 0
}

$devices = & $adb devices | Select-String -Pattern "\tdevice$"
if (-not $devices) {
  Write-Host "[SKIP] No online Android device or emulator detected via adb. Skipping live UI smoke test." -ForegroundColor Yellow
  exit 0
}

Write-Host "[INFO] Detected Android device via $adb" -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

if (Test-Path $ApkPath) {
  Write-Host "[INFO] Installing $ApkPath..."
  & $adb install -r $ApkPath
} else {
  Write-Host "[WARN] APK not found at $ApkPath; launching existing installed package." -ForegroundColor Yellow
}

& $adb logcat -c
& $adb shell am start -n "com.CharcuterieShelf/com.audiobookshelf.app.MainActivity"
Start-Sleep -Seconds 5

& $adb shell uiautomator dump /sdcard/window_dump.xml | Out-Null
& $adb pull /sdcard/window_dump.xml (Join-Path $OutDir "window_dump.xml") | Out-Null
& $adb exec-out screencap -p > (Join-Path $OutDir "launch.png")

$crashes = & $adb logcat -d | Select-String -Pattern "FATAL EXCEPTION|ANR in com.CharcuterieShelf"
if ($crashes) {
  Write-Host "[FAIL] Crash/ANR detected in logcat:" -ForegroundColor Red
  $crashes | ForEach-Object { Write-Host $_.Line -ForegroundColor Red }
  exit 1
}

Write-Host "[PASS] CharcuterieShelf launched cleanly with zero FATAL/ANR exceptions. Artifacts saved in $OutDir." -ForegroundColor Green
exit 0
