/**
 * Voice Boost gain clamping and Smart Storage download eviction helpers.
 */

export function clampVoiceBoostGainMb(value, fallback = 600) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.max(0, Math.min(900, Math.round(num)))
}

/**
 * Selects downloaded episodes to prune given per-show episode cap and/or global byte cap.
 * Never evicts `excludeActiveItemId`. Prefers finished episodes first, then oldest downloaded.
 */
export function selectDownloadsToPrune(downloads, options = {}) {
  if (!Array.isArray(downloads) || !downloads.length) return []
  const maxEpisodesPerShow = Number(options.maxEpisodesPerShow) || 0
  const maxStorageBytes = Number(options.maxStorageBytes) || 0
  const excludeActiveItemId = options.excludeActiveItemId || null

  const markedIds = new Set()
  const result = []

  const isProtected = (d) => Boolean(excludeActiveItemId && (d.id === excludeActiveItemId || d.episodeId === excludeActiveItemId))

  // 1. Per-show episode cap (keep newest N per podcast)
  if (maxEpisodesPerShow > 0) {
    const byShow = new Map()
    for (const d of downloads) {
      const key = d.podcastId || d.libraryItemId || '__unknown__'
      if (!byShow.has(key)) byShow.set(key, [])
      byShow.get(key).push(d)
    }
    for (const list of byShow.values()) {
      // Sort newest first; evict tail beyond maxEpisodesPerShow
      const sorted = [...list].sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0))
      for (let i = maxEpisodesPerShow; i < sorted.length; i++) {
        const candidate = sorted[i]
        if (!isProtected(candidate) && !markedIds.has(candidate.id)) {
          markedIds.add(candidate.id)
          result.push(candidate)
        }
      }
      // If active item was in the tail, evict oldest unprotected kept item to honor cap
      const remainingCount = sorted.filter((d) => !markedIds.has(d.id)).length
      if (remainingCount > maxEpisodesPerShow) {
        const excess = remainingCount - maxEpisodesPerShow
        const unprotectedOldest = [...sorted]
          .reverse()
          .filter((d) => !markedIds.has(d.id) && !isProtected(d))
        for (let j = 0; j < Math.min(excess, unprotectedOldest.length); j++) {
          markedIds.add(unprotectedOldest[j].id)
          result.push(unprotectedOldest[j])
        }
      }
    }
  }

  // 2. Global byte cap (prefer finished first, then oldest downloaded)
  if (maxStorageBytes > 0) {
    const surviving = downloads.filter((d) => !markedIds.has(d.id))
    let totalBytes = surviving.reduce((sum, d) => sum + (Number(d.sizeBytes) || 0), 0)
    if (totalBytes > maxStorageBytes) {
      const evictionOrder = surviving
        .filter((d) => !isProtected(d))
        .sort((a, b) => {
          if (Boolean(a.isFinished) !== Boolean(b.isFinished)) {
            return a.isFinished ? -1 : 1
          }
          return (a.downloadedAt || 0) - (b.downloadedAt || 0)
        })
      for (const candidate of evictionOrder) {
        if (totalBytes <= maxStorageBytes) break
        markedIds.add(candidate.id)
        result.push(candidate)
        totalBytes -= Number(candidate.sizeBytes) || 0
      }
    }
  }

  return result
}

export default {
  clampVoiceBoostGainMb,
  selectDownloadsToPrune
}
