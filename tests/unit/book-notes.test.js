const assert = require('assert')
const {
  normalizeBookNotes,
  upsertCharacter,
  removeCharacter,
  upsertPlotNote,
  removePlotNote
} = require('../../utils/bookNotes')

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

console.log('\n[Unit] Per-Book Character & Plot Notes')

test('upsertCharacter and removeCharacter manage character list cleanly', () => {
  let notes = upsertCharacter(null, { name: 'Kaladin', role: 'Bridge Four', notes: 'Windrunner' })
  assert.strictEqual(notes.characters.length, 1)
  assert.strictEqual(notes.characters[0].name, 'Kaladin')
  notes = removeCharacter(notes, notes.characters[0].id)
  assert.strictEqual(notes.characters.length, 0)
})

test('upsertPlotNote and removePlotNote manage plot notes cleanly', () => {
  let notes = upsertPlotNote(normalizeBookNotes(null), { title: 'Ch 12', body: 'Tower betrayal' })
  assert.strictEqual(notes.plotNotes.length, 1)
  assert.strictEqual(notes.plotNotes[0].title, 'Ch 12')
  notes = removePlotNote(notes, notes.plotNotes[0].id)
  assert.strictEqual(notes.plotNotes.length, 0)
})

console.log(`Book Notes Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
