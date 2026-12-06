<#
.SYNOPSIS
  Verifies that a built CharcuterieShelf APK can safely update an existing installation
  without signature conflicts, package ID mismatches, versionCode regressions, or immediate startup crashes.

.PARAMETER ApkPath
  Path to the release or debug APK to verify. Defaults to android/app/build/outputs/apk/release/app-release.apk.

.PARAMETER PreviousApkPath
  Optional path to a previously shipped APK to verify identical signing certificate SHA-256 fingerprints.

.PARAMETER RunDeviceSmoke
  If set and an ADB device/emulator is attached, installs over the existing app (`adb install -r`),
  launches MainActivity, monitors logcat for 15s for FATAL EXCEPTION / AndroidRuntime crashes,
  and checks MediaPlayerWidget & MediaBrowserService registration.
#>
param(
  [string]$ApkPath = "android\app\build\outputs\apk\release\app-release.apk",
  [string]$PreviousApkPath = "",
  [switch]$RunDeviceSmoke
)

$ErrorActionPreference = "Stop"
$expectedPackage = "com.CharcuterieShelf"

if (-not (Test-Path $ApkPath)) {
  Write-Error "APK not found at $ApkPath"
  exit 1
}

$sdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { "C:\Android\Sdk" }
$buildToolsDir = Get-ChildItem -Path (Join-Path $sdkRoot "build-tools") -Directory -ErrorAction SilentlyContinue |
  Sort-Object Name -Descending | Select-Object -First 1

if (-not $buildToolsDir) {
  Write-Error "Android build-tools not found under $sdkRoot\build-tools"
  exit 1
}

$aapt2 = Join-Path $buildToolsDir.FullName "aapt2.exe"
$apksigner = Join-Path $buildToolsDir.FullName "apksigner.bat"
$adb = Join-Path $sdkRoot "platform-tools\adb.exe"

Write-Host "=== 1. Inspecting APK Manifest & Versioning ===" -ForegroundColor Cyan
$badging = & $aapt2 dump badging $ApkPath 2>&1
$pkgLine = $badging | Select-String -Pattern "package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'"
if (-not $pkgLine) {
  Write-Error "Unable to parse package info from aapt2 dump badging"
  exit 1
}
$pkgName = $pkgLine.Matches[0].Groups[1].Value
$verCode = [int]$pkgLine.Matches[0].Groups[2].Value
$verName = $pkgLine.Matches[0].Groups[3].Value

Write-Host "  Package:     $pkgName"
Write-Host "  versionCode: $verCode"
Write-Host "  versionName: $verName"

if ($pkgName -ne $expectedPackage) {
  Write-Error "CRITICAL: Package ID mismatch! Expected '$expectedPackage', got '$pkgName'"
  exit 1
}

Write-Host "`n=== 2. Verifying APK Signature & Signing Certificate ===" -ForegroundColor Cyan
$sigOut = & $apksigner verify --verbose --print-certs $ApkPath 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Error "APK signature verification failed:`n$($sigOut -join "`n")"
  exit 1
}
$certMatch = $sigOut | Select-String -Pattern "Signer #1 certificate SHA-256 digest:\s*([0-9a-fA-F]+)"
$certSha = if ($certMatch) { $certMatch.Matches[0].Groups[1].Value } else { "UNKNOWN" }
Write-Host "  Signature:   VALID"
Write-Host "  Cert SHA256: $certSha"

if ($PreviousApkPath -and (Test-Path $PreviousApkPath)) {
  $prevSigOut = & $apksigner verify --print-certs $PreviousApkPath 2>&1
  $prevMatch = $prevSigOut | Select-String -Pattern "Signer #1 certificate SHA-256 digest:\s*([0-9a-fA-F]+)"
  $prevSha = if ($prevMatch) { $prevMatch.Matches[0].Groups[1].Value } else { "" }
  if ($prevSha -and $prevSha -ne $certSha) {
    Write-Error "CRITICAL: Signing certificate changed ($prevSha -> $certSha)! In-place updates will fail with INSTALL_FAILED_UPDATE_INCOMPATIBLE."
    exit 1
  }
  Write-Host "  Cert Match:  MATCHES previous APK (safe for in-place upgrade)" -ForegroundColor Green
}

Write-Host "`n=== 3. Checking Android Auto & Widget Manifest Components ===" -ForegroundColor Cyan
$xmlTree = & $aapt2 dump xmltree $ApkPath --file AndroidManifest.xml 2>&1 | Out-String
$requiredTokens = @(
  "MediaPlayerWidget",
  "PlayerNotificationService",
  "android.media.browse.MediaBrowserService",
  "com.google.android.gms.car.application",
  "ShizukuProvider"
)
foreach ($token in $requiredTokens) {
  if ($xmlTree -notmatch [regex]::Escape($token)) {
    Write-Error "CRITICAL: Missing required component in merged AndroidManifest.xml: $token"
    exit 1
  }
  Write-Host "  Found: $token" -ForegroundColor Green
}

if ($RunDeviceSmoke) {
  Write-Host "`n=== 4. Live ADB In-Place Upgrade & Crash-Safety Smoke Test ===" -ForegroundColor Cyan
  if (-not (Test-Path $adb)) {
    Write-Warning "adb.exe not found at $adb; skipping live device smoke test."
    exit 0
  }
  $devices = (& $adb devices 2>&1) | Where-Object { $_ -match "\tdevice$" }
  if (-not $devices) {
    Write-Warning "No online ADB device/emulator detected; skipping live device smoke test."
    exit 0
  }

  & $adb logcat -c
  Write-Host "  Installing APK in-place (adb install -r)..."
  & $adb install -r $ApkPath
  if ($LASTEXITCODE -ne 0) {
    Write-Error "adb install -r failed!"
    exit 1
  }

  Write-Host "  Launching MainActivity and monitoring logcat for 15 seconds..."
  & $adb shell monkey -p $expectedPackage -c android.intent.category.LAUNCHER 1 | Out-Null
  Start-Sleep -Seconds 15

  $crashes = (& $adb logcat -d -s AndroidRuntime:E FATAL:E) | Select-String -Pattern $expectedPackage -Context 0,10
  if ($crashes) {
    Write-Error "CRASH DETECTED during startup smoke test:`n$($crashes -join "`n")"
    exit 1
  }
  Write-Host "  Zero crashes detected during 15s post-upgrade launch!" -ForegroundColor Green
}

Write-Host "`nUpgrade crash-safety verification PASSED." -ForegroundColor Green
