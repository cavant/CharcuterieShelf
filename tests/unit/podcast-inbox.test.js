const assert = require('assert')
const { addEpisodesToInbox, removeFromInbox, triageInboxEpisode } = require('../../utils/podcastInbox')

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

console.log('\n[Unit] Castro-Style Podcast Episode Inbox Triage')

test('addEpisodesToInbox deduplicates episodes and preserves newest-first order', () => {
  const initial = addEpisodesToInbox([], [
    { libraryItemId: 'p1', episodeId: 'e1', title: 'Ep 1', podcastTitle: 'Show A' }
  ])
  const updated = addEpisodesToInbox(initial, [
    { libraryItemId: 'p1', episodeId: 'e1', title: 'Ep 1 duplicate', podcastTitle: 'Show A' },
    { libraryItemId: 'p1', episodeId: 'e2', title: 'Ep 2', podcastTitle: 'Show A' }
  ])
  assert.strictEqual(updated.length, 2)
  assert.strictEqual(updated[0].episodeId, 'e2')
  assert.strictEqual(updated[1].episodeId, 'e1')
})

test('triageInboxEpisode supports playNext, queueLast, and archive actions', () => {
  const inbox = addEpisodesToInbox([], [
    { libraryItemId: 'p1', episodeId: 'e1', title: 'Ep 1', podcastTitle: 'Show A' },
    { libraryItemId: 'p1', episodeId: 'e2', title: 'Ep 2', podcastTitle: 'Show A' },
    { libraryItemId: 'p2', episodeId: 'e3', title: 'Ep 3', podcastTitle: 'Show B' }
  ])
  const queue = [{ libraryItemId: 'p0', episodeId: 'e0', title: 'Existing' }]

  const r1 = triageInboxEpisode(inbox, queue, { libraryItemId: 'p1', episodeId: 'e1', action: 'playNext' })
  assert.strictEqual(r1.nextInbox.length, 2)
  assert.strictEqual(r1.nextQueue[0].episodeId, 'e1')

  const r2 = triageInboxEpisode(r1.nextInbox, r1.nextQueue, { libraryItemId: 'p1', episodeId: 'e2', action: 'queueLast' })
  assert.strictEqual(r2.nextInbox.length, 1)
  assert.strictEqual(r2.nextQueue[r2.nextQueue.length - 1].episodeId, 'e2')

  const r3 = triageInboxEpisode(r2.nextInbox, r2.nextQueue, { libraryItemId: 'p2', episodeId: 'e3', action: 'archive' })
  assert.strictEqual(r3.nextInbox.length, 0)
  assert.strictEqual(r3.nextQueue.length, r2.nextQueue.length)
})

test('removeFromInbox removes matching episode cleanly', () => {
  const inbox = addEpisodesToInbox([], [
    { libraryItemId: 'p1', episodeId: 'e1', title: 'Ep 1' },
    { libraryItemId: 'p1', episodeId: 'e2', title: 'Ep 2' }
  ])
  const next = removeFromInbox(inbox, 'p1', 'e1')
  assert.strictEqual(next.length, 1)
  assert.strictEqual(next[0].episodeId, 'e2')
})

console.log(`Podcast Inbox Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
