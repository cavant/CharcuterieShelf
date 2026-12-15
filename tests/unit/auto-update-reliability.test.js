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
  assert.ok(src.includes('this.maybeCheckForUpdates(30 * 60 * 1000)'), 'Missing 30-minute foreground resume update check')
  assert.ok(src.includes('this.maybeCheckForUpdates(10 * 60 * 1000)'), 'Missing network reconnect update check')
})

test('AppUpdateModal.vue opens on mount if updateAvailable is already true and scopes dismissal per tag', () => {
  const src = fs.readFileSync(path.join(root, 'components/modals/AppUpdateModal.vue'), 'utf8')
  assert.ok(src.includes('this.$appUpdater?.updateAvailable && this.$appUpdater?.latestRelease'), 'Must handle update already detected before modal mount')
  assert.ok(src.includes('dismissedTag'), 'Must scope dismissal by release tag so newer releases still notify in the same session')
})

test('deploy-apk.yml supports workflow_call and release-apk.yml chains refresh and live manifest verification', () => {
  const deployYml = fs.readFileSync(path.join(root, '.github/workflows/deploy-apk.yml'), 'utf8')
  const releaseYml = fs.readFileSync(path.join(root, '.github/workflows/release-apk.yml'), 'utf8')
  assert.ok(deployYml.includes('workflow_call:'), 'deploy-apk.yml must support workflow_call')
  assert.ok(releaseYml.includes('uses: ./.github/workflows/deploy-apk.yml'), 'release-apk.yml must invoke deploy-apk.yml after publishing so Pages manifests always update')
  assert.ok(releaseYml.includes('verify-pages-manifests:'), 'release-apk.yml must verify live GitHub Pages manifests after deploy')
  assert.ok(!releaseYml.includes('if [[ "$TAG" == *-* ]]'), 'release-apk.yml must not auto-mark -beta tags as prerelease')
})

console.log(`Auto-Update Reliability Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
