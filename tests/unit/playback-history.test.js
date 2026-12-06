const assert = require('assert')
const {
  calculateSmartRewindSeconds,
  buildItemHistoryKey,
  recordPositionEvent,
  popUndoSeek
} = require('../../utils/playbackHistory')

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

console.log('\n[Unit] Smart Rewind & Playback Position History')

test('calculateSmartRewindSeconds returns 0 when disabled or paused under 60s', () => {
  assert.strictEqual(calculateSmartRewindSeconds(10 * 60 * 1000, { enabled: false }), 0)
  assert.strictEqual(calculateSmartRewindSeconds(45 * 1000), 0)
})

test('calculateSmartRewindSeconds scales proportionally across pause tiers', () => {
  assert.strictEqual(calculateSmartRewindSeconds(2 * 60 * 1000), 5)
  assert.strictEqual(calculateSmartRewindSeconds(10 * 60 * 1000), 10)
  assert.strictEqual(calculateSmartRewindSeconds(60 * 60 * 1000), 15)
  assert.strictEqual(calculateSmartRewindSeconds(3 * 60 * 60 * 1000), 30)
  assert.strictEqual(calculateSmartRewindSeconds(3 * 60 * 60 * 1000, { maxRewindSeconds: 20 }), 20)
})

test('recordPositionEvent ignores tiny seeks under 3s and caps history length', () => {
  let list = recordPositionEvent([], { fromTime: 100, toTime: 101.5, reason: 'seek' })
  assert.strictEqual(list.length, 0)

  for (let i = 0; i < 30; i++) {
    list = recordPositionEvent(list, { fromTime: i * 10, toTime: i * 10 + 30, reason: 'seek', timestamp: 1000 + i }, 25)
  }
  assert.strictEqual(list.length, 25)
  assert.strictEqual(list[0].fromTime, 290)
})

test('popUndoSeek returns latest seek breadcrumb and trims stack', () => {
  let list = recordPositionEvent([], { fromTime: 120, toTime: 480, reason: 'seek', timestamp: 1 })
  list = recordPositionEvent(list, { fromTime: 480, toTime: 900, reason: 'chapter', timestamp: 2 })
  const { entry, nextHistory } = popUndoSeek(list)
  assert.strictEqual(entry.fromTime, 480)
  assert.strictEqual(entry.toTime, 900)
  assert.strictEqual(nextHistory.length, 1)
  assert.strictEqual(nextHistory[0].fromTime, 120)
})

test('buildItemHistoryKey scopes books and podcast episodes cleanly', () => {
  assert.strictEqual(buildItemHistoryKey('li_123'), 'li_123')
  assert.strictEqual(buildItemHistoryKey('li_123', 'ep_456'), 'li_123__ep_456')
})

console.log(`Playback History Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
