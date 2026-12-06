const assert = require('assert')
const { parseRgbString, buildCoverArtPlayerTheme } = require('../../utils/coverTheme')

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

console.log('\n[Unit] Dynamic Cover-Art Player Theming')

test('parseRgbString parses rgb/rgba and rejects malformed input', () => {
  assert.deepStrictEqual(parseRgbString('rgb(120, 80, 200)'), { r: 120, g: 80, b: 200 })
  assert.deepStrictEqual(parseRgbString('rgba(255, 255, 255, 0.8)'), { r: 255, g: 255, b: 255 })
  assert.strictEqual(parseRgbString('not-a-color'), null)
})

test('buildCoverArtPlayerTheme picks contrast-safe text color for light and dark covers', () => {
  const lightTheme = buildCoverArtPlayerTheme('rgb(245, 235, 190)')
  assert.strictEqual(lightTheme.onAccentHex, '#111111')
  assert.strictEqual(lightTheme.isLightCover, true)
  assert.ok(lightTheme.backdropGradient.startsWith('linear-gradient('))

  const darkTheme = buildCoverArtPlayerTheme('rgb(30, 45, 90)')
  assert.strictEqual(darkTheme.onAccentHex, '#ffffff')
  assert.strictEqual(darkTheme.isLightCover, false)
})

console.log(`Cover Theme Tests: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
