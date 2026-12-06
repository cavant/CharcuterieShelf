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

console.log('\n[Unit] Upstream Android Bug Patches (#1973, #2131, #2136) & OIDC Parity')

test('PlaybackSession.kt always populates both ALBUM_ART_URI and Bitmap (#1973 Android Auto dashboard cover)', () => {
  const src = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/data/PlaybackSession.kt'),
    'utf8'
  )
  assert.ok(src.includes('METADATA_KEY_ALBUM_ART_URI'), 'Missing ALBUM_ART_URI')
  assert.ok(src.includes('METADATA_KEY_DISPLAY_ICON'), 'Missing DISPLAY_ICON bitmap')
  assert.ok(!src.includes('} else {\n        metadataBuilder\n          .putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI'), 'ALBUM_ART_URI must not be omitted when bitmap is present')
})

test('MediaProgressSyncer.kt recovers from closed-session 404 via sendLocalProgressSync (#2131)', () => {
  const src = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/media/MediaProgressSyncer.kt'),
    'utf8'
  )
  assert.ok(src.includes('errorMsg.contains("404")'), 'Missing 404 detection in MediaProgressSyncer')
  assert.ok(src.includes('apiHandler.sendLocalProgressSync(capturedSession)'), 'Missing sendLocalProgressSync fallback')
})

test('DownloadItemManager.kt clears isMoving on terminal retry exhaustion (#2136)', () => {
  const src = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/managers/DownloadItemManager.kt'),
    'utf8'
  )
  assert.ok(src.includes('part.failed = true\n      part.completed = false\n      part.isMoving = false') || src.includes('part.failed = true\r\n      part.completed = false\r\n      part.isMoving = false'), 'Terminal retry exhaustion must clear isMoving')
})

test('AndroidManifest.xml registers OIDC oauth host under custom_url_scheme', () => {
  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8')
  assert.ok(manifest.includes('android:host="oauth"'), 'Missing OIDC oauth host declaration')
})

console.log(`Upstream Android Patches Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
