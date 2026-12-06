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

console.log('\n[Unit] Native ExoPlayer Mono Downmix Contract & Wiring')

test('MonoDownmixAudioProcessor.kt implements live-toggleable PCM 16-bit stereo-to-mono downmix', () => {
  const src = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/player/MonoDownmixAudioProcessor.kt'),
    'utf8'
  )
  assert.ok(src.includes('BaseAudioProcessor()'), 'Must extend BaseAudioProcessor')
  assert.ok(src.includes('@Volatile') && src.includes('var monoEnabled: Boolean'), 'Must support lock-free live toggle')
  assert.ok(src.includes('((left + right) / 2).toShort()'), 'Must average left and right channels cleanly')
})

test('PlayerNotificationService.kt attaches MonoDownmixAudioProcessor via DefaultRenderersFactory', () => {
  const src = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/player/PlayerNotificationService.kt'),
    'utf8'
  )
  assert.ok(src.includes('MonoDownmixAudioProcessor()'), 'Missing MonoDownmixAudioProcessor instance')
  assert.ok(src.includes('setAudioProcessors(arrayOf(monoDownmixProcessor))'), 'Missing audio processor registration on DefaultAudioSink')
  assert.ok(src.includes('fun setMonoDownmix(enabled: Boolean)'), 'Missing setMonoDownmix method')
})

test('AbsAudioPlayer.kt and Settings wire setMonoDownmix/getMonoDownmix', () => {
  const plugin = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAudioPlayer.kt'),
    'utf8'
  )
  const settings = fs.readFileSync(path.join(root, 'pages/settings.vue'), 'utf8')
  assert.ok(plugin.includes('fun setMonoDownmix(call: PluginCall)'), 'Missing setMonoDownmix plugin method')
  assert.ok(settings.includes('Mono Downmix (Single-Earbud Mode)'), 'Missing Mono Downmix toggle in Settings')
})

console.log(`Mono Downmix Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
