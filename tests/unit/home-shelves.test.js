const assert = require('assert')
const {
  filterLocalShelvesForSection,
  shouldSkipServerFetch,
  mergeHomeServerShelves,
  isStaleFetch
} = require('../../utils/homeShelves')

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

console.log('\n[Unit] Home Shelves & Section Flash Prevention')

test('filterLocalShelvesForSection shows both books and podcasts in home section', () => {
  const local = [
    { id: 'local-books-continue', type: 'book', localOnly: true },
    { id: 'local-episodes-continue', type: 'episode', localOnly: true },
    { id: 'local-books', type: 'book' },
    { id: 'local-podcasts', type: 'podcast' }
  ]
  const res = filterLocalShelvesForSection(local, 'home')
  assert.strictEqual(res.length, 4)
})

test('filterLocalShelvesForSection excludes podcast shelves when in book section (prevents 0.5s combined flash)', () => {
  const local = [
    { id: 'local-books-continue', type: 'book', localOnly: true },
    { id: 'local-episodes-continue', type: 'episode', localOnly: true },
    { id: 'local-books', type: 'book' },
    { id: 'local-podcasts', type: 'podcast' }
  ]
  const res = filterLocalShelvesForSection(local, 'book')
  assert.deepStrictEqual(res.map((s) => s.id), ['local-books-continue', 'local-books'])
})

test('filterLocalShelvesForSection excludes book shelves when in podcast section', () => {
  const local = [
    { id: 'local-books-continue', type: 'book', localOnly: true },
    { id: 'local-episodes-continue', type: 'episode', localOnly: true },
    { id: 'local-books', type: 'book' },
    { id: 'local-podcasts', type: 'podcast' }
  ]
  const res = filterLocalShelvesForSection(local, 'podcast')
  assert.deepStrictEqual(res.map((s) => s.id), ['local-episodes-continue', 'local-podcasts'])
})

test('filterLocalShelvesForSection omits localOnly shelves when online server shelves are appended', () => {
  const local = [
    { id: 'local-books-continue', type: 'book', localOnly: true },
    { id: 'local-books', type: 'book' }
  ]
  const res = filterLocalShelvesForSection(local, 'book', { includeLocalOnly: false })
  assert.deepStrictEqual(res.map((s) => s.id), ['local-books'])
})

test('shouldSkipServerFetch never skips when libraries have not loaded yet', () => {
  const skip = shouldSkipServerFetch({
    lastServerFetch: 1000,
    lastServerFetchKey: 'lib1_home',
    fetchKey: 'lib1_home',
    hasLibraries: false,
    now: 1500
  })
  assert.strictEqual(skip, false)
})

test('shouldSkipServerFetch skips duplicate fetch within 3s when libraries are loaded', () => {
  const skip = shouldSkipServerFetch({
    lastServerFetch: 1000,
    lastServerFetchKey: 'lib1_home',
    fetchKey: 'lib1_home',
    hasLibraries: true,
    now: 2000
  })
  assert.strictEqual(skip, true)
})

test('shouldSkipServerFetch never skips when force=true (explicit section switch)', () => {
  const skip = shouldSkipServerFetch({
    lastServerFetch: 1000,
    lastServerFetchKey: 'lib1_home',
    fetchKey: 'lib1_home',
    hasLibraries: true,
    force: true,
    now: 1200
  })
  assert.strictEqual(skip, false)
})

test('mergeHomeServerShelves prioritizes continue-listening and assigns unique _renderKey values', () => {
  const bookRes = [
    { id: 'recently-added', type: 'book', label: 'Recently Added', entities: [{ id: 'b1' }] },
    { id: 'continue-listening', type: 'book', label: 'Continue Listening', entities: [{ id: 'b2' }] }
  ]
  const podRes = [
    { id: 'continue-listening', type: 'episode', label: 'Continue Listening', entities: [{ id: 'e1' }] },
    { id: 'newest-episodes', type: 'episode', label: 'Newest Episodes', entities: [{ id: 'e2' }] }
  ]
  const merged = mergeHomeServerShelves([bookRes, podRes])
  assert.strictEqual(merged.length, 4)
  assert.strictEqual(merged[0].id, 'continue-listening')
  assert.strictEqual(merged[1].id, 'continue-listening')
  assert.notStrictEqual(merged[0]._renderKey, merged[1]._renderKey)
})

test('isStaleFetch rejects out-of-order responses', () => {
  assert.strictEqual(isStaleFetch(1, 2), true)
  assert.strictEqual(isStaleFetch(2, 2), false)
})

console.log(`Home Shelves Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
