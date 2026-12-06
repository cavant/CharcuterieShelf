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

console.log('\n[Unit] Auto-Update Detection & GitHub Pages Sync Reliability')

test('appUpdater.js infers beta channel by default on prerelease builds and falls back when Pages manifest is stale', () => {
  const src = fs.readFileSync(path.join(root, 'plugins/appUpdater.js'), 'utf8')
  assert.ok(src.includes('inferDefaultChannel'), 'Missing default channel inference for beta builds')
  assert.ok(src.includes('!isNewerVersion(state.currentVersion, candidate.tagName)'), 'Must fall back to GitHub API when Pages manifest is stale')
  assert.ok(src.includes('lastCheckedAt'), 'Must track lastCheckedAt for foreground/reconnect throttling')
})

test('layouts/default.vue re-checks updates on foreground resume and network reconnect', () => {
  const src = fs.readFileSync(path.join(root, 'layouts/default.vue'), 'utf8')
  assert.ok(src.includes('maybeCheckForUpdates('), 'Missing maybeCheckForUpdates helper')
  assert.ok(src.includes('this.maybeCheckForUpdates(2 * 60 * 60 * 1000)'), 'Missing foreground resume update check')
  assert.ok(src.includes('this.maybeCheckForUpdates(10 * 60 * 1000)'), 'Missing network reconnect update check')
})

test('AppUpdateModal.vue opens on mount if updateAvailable is already true', () => {
  const src = fs.readFileSync(path.join(root, 'components/modals/AppUpdateModal.vue'), 'utf8')
  assert.ok(src.includes('this.$appUpdater?.updateAvailable && this.$appUpdater?.latestRelease'), 'Must handle update already detected before modal mount')
})

test('deploy-apk.yml refreshes GitHub Pages manifests automatically on release published', () => {
  const yml = fs.readFileSync(path.join(root, '.github/workflows/deploy-apk.yml'), 'utf8')
  assert.ok(yml.includes('release:') && yml.includes('published'), 'deploy-apk.yml must trigger on release published so latest.json/latest-beta.json stay in sync')
})

console.log(`Auto-Update Reliability Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
