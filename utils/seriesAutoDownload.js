function parseSequenceNumber(seq) {
  if (seq === null || seq === undefined || seq === '') return Number.POSITIVE_INFINITY
  const match = String(seq).match(/-?\d+(?:\.\d+)?/)
  return match ? Number(match[0]) : Number.POSITIVE_INFINITY
}

function shouldTriggerSeriesAutoDownload({
  enabled = false,
  isPodcast = false,
  progressRatio = 0,
  isWifi = false,
  alreadyTriggeredBookId = null,
  currentBookId = null,
  threshold = 0.85
} = {}) {
  if (!enabled || isPodcast || !isWifi || !currentBookId) return false
  if (alreadyTriggeredBookId === currentBookId) return false
  const ratio = Number(progressRatio)
  if (!Number.isFinite(ratio) || ratio < threshold) return false
  return true
}

function findNextUnreadBookInSeries(seriesBooks, currentBookId, { isBookFinished = null, isBookDownloaded = null } = {}) {
  if (!Array.isArray(seriesBooks) || !seriesBooks.length || !currentBookId) return null

  const sorted = [...seriesBooks]
    .filter((b) => b && b.id)
    .sort((a, b) => {
      const seqA = parseSequenceNumber(a.sequence ?? a.media?.metadata?.series?.[0]?.sequence)
      const seqB = parseSequenceNumber(b.sequence ?? b.media?.metadata?.series?.[0]?.sequence)
      if (seqA !== seqB) return seqA - seqB
      return String(a.media?.metadata?.title || a.title || '').localeCompare(String(b.media?.metadata?.title || b.title || ''))
    })

  const currentIdx = sorted.findIndex((b) => b.id === currentBookId)
  if (currentIdx === -1) return null

  for (let i = currentIdx + 1; i < sorted.length; i++) {
    const candidate = sorted[i]
    const finished = typeof isBookFinished === 'function' ? Boolean(isBookFinished(candidate)) : Boolean(candidate.userMediaProgress?.isFinished)
    if (finished) continue
    const downloaded = typeof isBookDownloaded === 'function' ? Boolean(isBookDownloaded(candidate)) : Boolean(candidate.localLibraryItem)
    if (downloaded) return null
    return candidate
  }

  return null
}

module.exports = {
  parseSequenceNumber,
  shouldTriggerSeriesAutoDownload,
  findNextUnreadBookInSeries
}
