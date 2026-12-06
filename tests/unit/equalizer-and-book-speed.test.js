const assert = require('assert')
const fs = require('fs')
const path = require('path')
const { EQ_PRESETS, clampBandLevels, getPresetBands, normalizeBookSpeed } = require('../../utils/audioEffects')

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

console.log('\n[Unit] 5-Band Native Equalizer & Per-Book Speed')

test('EQ presets provide 5-band millibel curves and fallback to flat', () => {
  assert.strictEqual(getPresetBands('voice').length, 5)
  assert.deepStrictEqual(getPresetBands('unknown'), EQ_PRESETS.flat)
})

test('clampBandLevels bounds values within -1200..+1200 mB', () => {
  assert.deepStrictEqual(clampBandLevels([-5000, 1500, 300.6, 'bad', 0]), [-1200, 1200, 301, 0, 0])
})

test('normalizeBookSpeed bounds speeds within 0.5x..3.5x', () => {
  assert.strictEqual(normalizeBookSpeed(0.1), 0.5)
  assert.strictEqual(normalizeBookSpeed(5.0), 3.5)
  assert.strictEqual(normalizeBookSpeed(1.35), 1.35)
  assert.strictEqual(normalizeBookSpeed(0), null)
})

test('PlayerNotificationService.kt and AbsAudioPlayer.kt wire native Equalizer with lifecycle cleanup', () => {
  const pns = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/player/PlayerNotificationService.kt'),
    'utf8'
  )
  const plugin = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAudioPlayer.kt'),
    'utf8'
  )
  assert.ok(pns.includes('android.media.audiofx.Equalizer'), 'Missing native Equalizer')
  assert.ok(pns.includes('fun setEqualizer('), 'Missing setEqualizer in PlayerNotificationService')
  assert.ok(pns.includes('equalizer?.release()'), 'Must release Equalizer on destroy/rebind')
  assert.ok(plugin.includes('fun setEqualizer(call: PluginCall)'), 'Missing setEqualizer plugin method')
  assert.ok(plugin.includes('fun getEqualizer(call: PluginCall)'), 'Missing getEqualizer plugin method')
})

console.log(`Equalizer & Book Speed Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
