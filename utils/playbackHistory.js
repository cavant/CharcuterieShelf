function calculateSmartRewindSeconds(pauseDurationMs, { enabled = true, maxRewindSeconds = 30 } = {}) {
  if (!enabled) return 0
  const ms = Number(pauseDurationMs)
  if (!Number.isFinite(ms) || ms < 60 * 1000) return 0

  let rewind = 0
  if (ms < 5 * 60 * 1000) {
    rewind = 5
  } else if (ms < 30 * 60 * 1000) {
    rewind = 10
  } else if (ms < 2 * 60 * 60 * 1000) {
    rewind = 15
  } else {
    rewind = 30
  }

  const cap = Number.isFinite(Number(maxRewindSeconds)) && Number(maxRewindSeconds) > 0 ? Number(maxRewindSeconds) : 30
  return Math.min(rewind, cap)
}

function buildItemHistoryKey(libraryItemId, episodeId = null) {
  const cleanItem = String(libraryItemId || 'unknown').replace(/[^a-zA-Z0-9._-]/g, '_')
  if (episodeId) {
    const cleanEp = String(episodeId).replace(/[^a-zA-Z0-9._-]/g, '_')
    return `${cleanItem}__${cleanEp}`
  }
  return cleanItem
}

function recordPositionEvent(historyList, { fromTime, toTime, reason = 'seek', timestamp = Date.now() } = {}, maxEntries = 25) {
  const existing = Array.isArray(historyList) ? historyList : []
  const from = Number(fromTime)
  const to = Number(toTime)
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to < 0) {
    return existing.slice(0, maxEntries)
  }
  if (reason === 'seek' && Math.abs(to - from) < 3) {
    return existing.slice(0, maxEntries)
  }

  const entry = {
    fromTime: Number(from.toFixed(2)),
    toTime: Number(to.toFixed(2)),
    reason: String(reason || 'seek'),
    timestamp: Number.isFinite(Number(timestamp)) ? Number(timestamp) : Date.now()
  }

  return [entry, ...existing].slice(0, Math.max(1, Number(maxEntries) || 25))
}

function popUndoSeek(historyList) {
  const existing = Array.isArray(historyList) ? historyList : []
  if (!existing.length) {
    return { entry: null, nextHistory: [] }
  }
  return {
    entry: existing[0],
    nextHistory: existing.slice(1)
  }
}

module.exports = {
  calculateSmartRewindSeconds,
  buildItemHistoryKey,
  recordPositionEvent,
  popUndoSeek
}
