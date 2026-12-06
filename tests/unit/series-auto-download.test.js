const assert = require('assert')
const {
  shouldTriggerSeriesAutoDownload,
  findNextUnreadBookInSeries
} = require('../../utils/seriesAutoDownload')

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

console.log('\n[Unit] Auto-Download Next Book in Series')

test('shouldTriggerSeriesAutoDownload enforces Wi-Fi, 85% threshold, non-podcast, and once-per-book guard', () => {
  assert.strictEqual(shouldTriggerSeriesAutoDownload({ enabled: true, isPodcast: false, progressRatio: 0.86, isWifi: true, currentBookId: 'b1' }), true)
  assert.strictEqual(shouldTriggerSeriesAutoDownload({ enabled: true, isPodcast: false, progressRatio: 0.84, isWifi: true, currentBookId: 'b1' }), false)
  assert.strictEqual(shouldTriggerSeriesAutoDownload({ enabled: true, isPodcast: false, progressRatio: 0.9, isWifi: false, currentBookId: 'b1' }), false)
  assert.strictEqual(shouldTriggerSeriesAutoDownload({ enabled: true, isPodcast: true, progressRatio: 0.9, isWifi: true, currentBookId: 'b1' }), false)
  assert.strictEqual(shouldTriggerSeriesAutoDownload({ enabled: true, isPodcast: false, progressRatio: 0.9, isWifi: true, currentBookId: 'b1', alreadyTriggeredBookId: 'b1' }), false)
})

test('findNextUnreadBookInSeries picks next sequential unread book and skips already finished books', () => {
  const books = [
    { id: 'b3', sequence: '3', title: 'Book 3' },
    { id: 'b1', sequence: '1', title: 'Book 1' },
    { id: 'b2', sequence: '2', title: 'Book 2', userMediaProgress: { isFinished: true } }
  ]
  const next = findNextUnreadBookInSeries(books, 'b1')
  assert.strictEqual(next.id, 'b3')
})

test('findNextUnreadBookInSeries returns null if next unread book is already downloaded', () => {
  const books = [
    { id: 'b1', sequence: '1' },
    { id: 'b2', sequence: '2', localLibraryItem: { id: 'local_b2' } }
  ]
  assert.strictEqual(findNextUnreadBookInSeries(books, 'b1'), null)
})

console.log(`Series Auto-Download Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
