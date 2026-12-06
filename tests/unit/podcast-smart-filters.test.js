const assert = require('assert')
const {
  applySmartFilter,
  assignPodcastToFolder,
  groupPodcastsByFolders
} = require('../../utils/podcastSmartFilters')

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

console.log('\n[Unit] Smart Podcast Filters & Folders')

const NOW = 1_750_000_000_000
const DAY = 24 * 60 * 60 * 1000
const sampleEpisodes = [
  { id: 'e1', isDownloaded: true, duration: 1200, publishedAt: NOW - 2 * DAY, progress: { isFinished: false, currentTime: 0 } },
  { id: 'e2', isDownloaded: true, duration: 3600, publishedAt: NOW - 10 * DAY, progress: { isFinished: true, currentTime: 3600 } },
  { id: 'e3', isDownloaded: false, duration: 1500, publishedAt: NOW - 1 * DAY, progress: { isFinished: false, currentTime: 300 } },
  { id: 'e4', isDownloaded: false, duration: 5400, publishedAt: NOW - 20 * DAY, progress: { isFinished: false, currentTime: 0 } }
]

test('unplayed_downloaded returns only downloaded unplayed episodes', () => {
  const res = applySmartFilter(sampleEpisodes, 'unplayed_downloaded', { nowMs: NOW })
  assert.deepStrictEqual(res.map((e) => e.id), ['e1'])
})

test('under_30_min filters unplayed episodes <= 1800s', () => {
  const res = applySmartFilter(sampleEpisodes, 'under_30_min', { nowMs: NOW })
  assert.deepStrictEqual(res.map((e) => e.id), ['e1', 'e3'])
})

test('new_this_week and in_progress rules filter accurately', () => {
  assert.deepStrictEqual(applySmartFilter(sampleEpisodes, 'new_this_week', { nowMs: NOW }).map((e) => e.id), ['e1', 'e3'])
  assert.deepStrictEqual(applySmartFilter(sampleEpisodes, 'in_progress', { nowMs: NOW }).map((e) => e.id), ['e3'])
})

test('assignPodcastToFolder and groupPodcastsByFolders organize shows alphabetically', () => {
  let map = assignPodcastToFolder({}, 'p1', 'Tech')
  map = assignPodcastToFolder(map, 'p2', 'News')
  map = assignPodcastToFolder(map, 'p3', 'Tech')
  const grouped = groupPodcastsByFolders([{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }], map)
  assert.deepStrictEqual(grouped.folders.map((f) => f.name), ['News', 'Tech'])
  assert.strictEqual(grouped.folders[1].items.length, 2)
  assert.deepStrictEqual(grouped.ungrouped.map((p) => p.id), ['p4'])
})

console.log(`Smart Filters & Folders Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
