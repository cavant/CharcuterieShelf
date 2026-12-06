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

console.log(`OPML & Backup Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
