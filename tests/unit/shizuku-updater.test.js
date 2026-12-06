const assert = require('assert')
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '../..')

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    console.log(`  PASS: ${name}`)
    passed++
  } catch (err) {
    console.error(`  FAIL: ${name}\n    ${err.message}`)
    failed++
  }
}

console.log('\n[Unit] Shizuku In-App Updater Contract & Wiring')

test('android/app/build.gradle declares Shizuku API and Provider 13.1.5', () => {
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8')
  assert.ok(gradle.includes('dev.rikka.shizuku:api:13.1.5'), 'Missing Shizuku API dependency')
  assert.ok(gradle.includes('dev.rikka.shizuku:provider:13.1.5'), 'Missing Shizuku Provider dependency')
})

test('AbsAppUpdater.kt exposes Shizuku status, permission, and stdin pm install -r -S streaming', () => {
  const kt = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAppUpdater.kt'),
    'utf8'
  )
  assert.ok(kt.includes('fun getShizukuStatus('), 'Missing getShizukuStatus plugin method')
  assert.ok(kt.includes('fun requestShizukuPermission('), 'Missing requestShizukuPermission plugin method')
  assert.ok(kt.includes('installApkViaShizuku('), 'Missing installApkViaShizuku helper')
  assert.ok(kt.includes('"pm", "install", "-r", "-S"'), 'Must stream APK via pm install -r -S for scoped storage & Work Profile compatibility')
  assert.ok(kt.includes('removeRequestPermissionResultListener'), 'Must unregister Shizuku listener in handleOnDestroy')
  assert.ok(kt.includes('expectedSha256 != null && actualSha256 != expectedSha256'), 'SHA-256 verification must run before Shizuku install')
})

test('plugins/appUpdater.js and plugins/localStore.js persist and pass useShizuku', () => {
  const localStore = fs.readFileSync(path.join(root, 'plugins/localStore.js'), 'utf8')
  const appUpdater = fs.readFileSync(path.join(root, 'plugins/appUpdater.js'), 'utf8')
  assert.ok(localStore.includes('getUseShizukuUpdater'), 'Missing getUseShizukuUpdater')
  assert.ok(localStore.includes('setUseShizukuUpdater'), 'Missing setUseShizukuUpdater')
  assert.ok(appUpdater.includes('getShizukuStatus'), 'Missing getShizukuStatus in appUpdater')
  assert.ok(appUpdater.includes('requestShizukuPermission'), 'Missing requestShizukuPermission in appUpdater')
  assert.ok(appUpdater.includes('useShizuku'), 'Missing useShizuku option forwarding in appUpdater')
})

test('AppUpdateModal.vue and pages/settings.vue wire Shizuku controls cleanly', () => {
  const modal = fs.readFileSync(path.join(root, 'components/modals/AppUpdateModal.vue'), 'utf8')
  const settings = fs.readFileSync(path.join(root, 'pages/settings.vue'), 'utf8')
  assert.ok(modal.includes('Install via Shizuku'), 'AppUpdateModal missing Shizuku UI')
  assert.ok(modal.includes('!useShizuku && !canInstall'), 'Unknown Sources warning must be suppressed when Shizuku is enabled')
  assert.ok(settings.includes('Install Updates via Shizuku'), 'Settings missing Shizuku toggle')
})

test('AndroidManifest.xml declares ShizukuProvider and Android 11+ <queries> visibility for Shizuku', () => {
  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8')
  assert.ok(manifest.includes('rikka.shizuku.ShizukuProvider'), 'Missing ShizukuProvider in AndroidManifest.xml')
  assert.ok(manifest.includes('moe.shizuku.privileged.api'), 'Missing <queries> visibility for moe.shizuku.privileged.api on Android 11+')
})

console.log(`Shizuku Updater Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
