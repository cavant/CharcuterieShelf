import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, test } from 'node:test'
import { shouldTriggerOutroSkip } from '../../utils/playbackUtils.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..', '..')

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

describe('shouldTriggerOutroSkip', () => {
  test('returns false when skipLast <= 0 or invalid', () => {
    assert.strictEqual(shouldTriggerOutroSkip(95, 100, 0), false)
    assert.strictEqual(shouldTriggerOutroSkip(95, 100, -10), false)
    assert.strictEqual(shouldTriggerOutroSkip(95, 100, null), false)
    assert.strictEqual(shouldTriggerOutroSkip(95, 100, undefined), false)
  })

  test('returns false when totalDuration <= 0 or invalid/non-finite', () => {
    assert.strictEqual(shouldTriggerOutroSkip(0, 0, 15), false)
    assert.strictEqual(shouldTriggerOutroSkip(5, -20, 15), false)
    assert.strictEqual(shouldTriggerOutroSkip(5, NaN, 15), false)
    assert.strictEqual(shouldTriggerOutroSkip(5, Infinity, 15), false)
  })

  test('returns false when currentTime is negative or non-finite', () => {
    assert.strictEqual(shouldTriggerOutroSkip(-1, 100, 20), false)
    assert.strictEqual(shouldTriggerOutroSkip(NaN, 100, 20), false)
    assert.strictEqual(shouldTriggerOutroSkip(Infinity, 100, 20), false)
  })

  test('returns false when totalDuration <= skipLast + 10 (short clip guard)', () => {
    assert.strictEqual(shouldTriggerOutroSkip(15, 30, 20), false)
    assert.strictEqual(shouldTriggerOutroSkip(29, 30, 20), false)
    assert.strictEqual(shouldTriggerOutroSkip(20, 25, 20), false)
  })

  test('returns false when currentTime < totalDuration - skipLast', () => {
    assert.strictEqual(shouldTriggerOutroSkip(0, 100, 20), false)
    assert.strictEqual(shouldTriggerOutroSkip(79.9, 100, 20), false)
  })

  test('returns true when totalDuration > skipLast + 10, currentTime >= totalDuration - skipLast, and not already triggered', () => {
    assert.strictEqual(shouldTriggerOutroSkip(80, 100, 20), true)
    assert.strictEqual(shouldTriggerOutroSkip(85, 100, 20, false), true)
    assert.strictEqual(shouldTriggerOutroSkip(11.5, 31, 20), true)
  })

  test('returns false when alreadyTriggered is true (one-shot guard)', () => {
    assert.strictEqual(shouldTriggerOutroSkip(85, 100, 20, true), false)
    assert.strictEqual(shouldTriggerOutroSkip(99, 100, 20, true), false)
  })
})

describe('AudioPlayer.vue podcast playback settings contract', () => {
  const audioPlayerSrc = readRepoFile('components/app/AudioPlayer.vue')

  test('has zero calls to nonexistent selectPlaybackSpeed( or seekPlayer(', () => {
    assert.strictEqual(audioPlayerSrc.includes('selectPlaybackSpeed('), false, 'Must not call nonexistent selectPlaybackSpeed(')
    assert.strictEqual(audioPlayerSrc.includes('seekPlayer('), false, 'Must not call nonexistent seekPlayer(')
  })

  test('handles DIRECTSTREAM play method with isDirectStreamMethod in playback method label', () => {
    assert.match(audioPlayerSrc, /isDirectStreamMethod/, 'Must define/use isDirectStreamMethod')
    assert.match(audioPlayerSrc, /\$constants\.PlayMethod\.DIRECTSTREAM/, 'Must check $constants.PlayMethod.DIRECTSTREAM')
    assert.match(audioPlayerSrc, /isDirectStreamMethod\s*\?\s*\(?\$strings\.LabelPlaybackDirectStream/, 'Template must render Direct Stream label for isDirectStreamMethod')
  })

  test('checks shouldTriggerOutroSkip inside timeupdate()', () => {
    const timeupdateMatch = audioPlayerSrc.match(/timeupdate\(\)\s*\{[\s\S]*?\n\s{4}\},/)
    assert.ok(timeupdateMatch, 'timeupdate() method must exist')
    assert.match(timeupdateMatch[0], /shouldTriggerOutroSkip\(/, 'timeupdate() must invoke shouldTriggerOutroSkip(')
    assert.match(timeupdateMatch[0], /skipLast/, 'timeupdate() must reference skipLast')
  })

  test('guards skipFirst against re-triggering on the same session and checks playbackSession?.currentTime < 5', () => {
    assert.match(audioPlayerSrc, /introSkippedSessionId/, 'Must track introSkippedSessionId')
    assert.match(audioPlayerSrc, /outroSkippedSessionId/, 'Must track outroSkippedSessionId')
    assert.match(audioPlayerSrc, /playbackSession\.currentTime[\s\S]*?<\s*5/, 'Must check playbackSession.currentTime < 5 before intro skip')
    assert.match(audioPlayerSrc, /totalDuration\s*<=\s*introSeconds\s*\+\s*10/, 'Must guard skipFirst against short clips')
  })

  test('restores global speed on switch to audiobook and on endPlayback, and resets seek/duration state', () => {
    assert.match(audioPlayerSrc, /hadPodcastCustomSpeed/, 'onPlaybackSession must capture hadPodcastCustomSpeed before clearing settings')
    assert.match(audioPlayerSrc, /else if\s*\(hadPodcastCustomSpeed\)/, 'onPlaybackSession must restore global speed when switching to non-podcast')
    assert.match(audioPlayerSrc, /endPlayback\(\)\s*\{[\s\S]*?seekLoading\s*=\s*false[\s\S]*?seekedTime\s*=\s*0[\s\S]*?totalDuration\s*=\s*0/, 'endPlayback must reset seekLoading, seekedTime, and totalDuration')
    assert.match(audioPlayerSrc, /onPlaybackSession\(playbackSession\)\s*\{[\s\S]*?seekLoading\s*=\s*false[\s\S]*?seekedTime\s*=\s*0[\s\S]*?totalDuration\s*=\s*0/, 'onPlaybackSession must reset seekLoading, seekedTime, and totalDuration')
  })

  test('supports numeric PlayerState.READY in onMetadata and fallback podcastSettingsLibraryItem prop', () => {
    assert.match(audioPlayerSrc, /\$constants\.PlayerState\.READY/, 'onMetadata must handle numeric PlayerState.READY')
    assert.match(audioPlayerSrc, /podcastSettingsLibraryItem/, 'Must provide podcastSettingsLibraryItem fallback computed')
    assert.match(audioPlayerSrc, /:library-item="podcastSettingsLibraryItem"/, 'Must bind podcastSettingsLibraryItem to podcast settings modal')
  })
})

describe('pages/settings.vue global podcast automation contract', () => {
  const settingsSrc = readRepoFile('pages/settings.vue')

  test('saveSettings() preserves queuePosition instead of hardcoding last', () => {
    const saveSettingsMatch = settingsSrc.match(/async saveSettings\(\)\s*\{[\s\S]*?\n\s{4}\},/)
    assert.ok(saveSettingsMatch, 'saveSettings() method must exist')
    assert.match(saveSettingsMatch[0], /getGlobalPodcastAutomationSettings\(\)/, 'saveSettings() must read existing global podcast automation settings')
    assert.match(saveSettingsMatch[0], /queuePosition:\s*existingAuto\?\.queuePosition\s*\|\|\s*'last'/, 'saveSettings() must preserve existing queuePosition')
  })
})
