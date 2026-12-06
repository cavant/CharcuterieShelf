const assert = require('assert')
const {
  generateOpmlXml,
  buildSettingsBackupPayload,
  parseSettingsBackupPayload
} = require('../../utils/backupAndOpml')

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

console.log('\n[Unit] OPML Export & Portable Settings Backup')

test('generateOpmlXml escapes XML entities, deduplicates feeds, and skips non-HTTP URLs', () => {
  const xml = generateOpmlXml([
    { title: 'Rock & Roll "History"', feedUrl: 'https://feeds.example.com/rock.xml' },
    { title: 'Duplicate Feed', feedUrl: 'HTTPS://FEEDS.EXAMPLE.COM/ROCK.XML' },
    { title: 'Local Only', feedUrl: 'file:///tmp/bad.xml' },
    { media: { metadata: { title: 'Tech <Daily>', feedUrl: 'http://tech.example.com/rss' } } }
  ])
  assert.ok(xml.includes('<opml version="2.0">'))
  assert.ok(xml.includes('Rock &amp; Roll &quot;History&quot;'))
  assert.ok(xml.includes('Tech &lt;Daily&gt;'))
  assert.ok(!xml.includes('file:///tmp/bad.xml'))
  assert.strictEqual((xml.match(/type="rss"/g) || []).length, 2)
})

test('buildSettingsBackupPayload strips secrets and unknown keys', () => {
  const payload = buildSettingsBackupPayload({
    theme: 'tokyo-night',
    customAccent: '#38bdf8',
    useShizukuUpdater: true,
    smartRewindEnabled: true,
    accessToken: 'SUPER_SECRET',
    adRemovalSettings: {
      enabled: true,
      endpointUrl: 'https://podly.local/api',
      apiKey: 'SHOULD_BE_STRIPPED'
    }
  })
  assert.strictEqual(payload.schema, 'charcuterieshelf-settings-backup')
  assert.strictEqual(payload.settings.theme, 'tokyo-night')
  assert.strictEqual(payload.settings.accessToken, undefined)
  assert.strictEqual(payload.settings.adRemovalSettings.apiKey, undefined)
  assert.strictEqual(payload.settings.adRemovalSettings.endpointUrl, 'https://podly.local/api')
})

test('parseSettingsBackupPayload validates schema and round-trips safely', () => {
  const payload = buildSettingsBackupPayload({ theme: 'dracula', updateChannel: 'beta' })
  const restored = parseSettingsBackupPayload(JSON.stringify(payload))
  assert.strictEqual(restored.settings.theme, 'dracula')
  assert.strictEqual(restored.settings.updateChannel, 'beta')
  assert.throws(() => parseSettingsBackupPayload('{"schema":"other"}'), /Unrecognized backup schema/)
})

test('pages/settings.vue routes native Android/iOS exports through Capacitor FileSharer', () => {
  const fs = require('fs')
  const path = require('path')
  const src = fs.readFileSync(path.join(__dirname, '../../pages/settings.vue'), 'utf8')
  assert.ok(src.includes("from '@webnativellc/capacitor-filesharer'"), 'Missing FileSharer import in settings.vue')
  assert.ok(src.includes('Capacitor.isNativePlatform()') && src.includes('FileSharer.share('), 'triggerTextDownload must use FileSharer.share on native platforms')
})

console.log(`OPML & Backup Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
