const BUILTIN_SMART_FILTERS = {
  unplayed_downloaded: {
    id: 'unplayed_downloaded',
    label: 'Unplayed & Downloaded',
    downloadedOnly: true,
    unplayedOnly: true
  },
  under_30_min: {
    id: 'under_30_min',
    label: 'Under 30 min',
    unplayedOnly: true,
    maxDurationSec: 30 * 60
  },
  new_this_week: {
    id: 'new_this_week',
    label: 'New This Week',
    unplayedOnly: true,
    publishedWithinDays: 7
  },
  in_progress: {
    id: 'in_progress',
    label: 'In Progress',
    inProgressOnly: true
  }
}

function applySmartFilter(episodes, filterRule, { nowMs = Date.now() } = {}) {
  const list = Array.isArray(episodes) ? episodes : []
  const rule = typeof filterRule === 'string' ? BUILTIN_SMART_FILTERS[filterRule] : filterRule
  if (!rule || typeof rule !== 'object') return list

  return list.filter((ep) => {
    if (!ep) return false
    const isDownloaded = Boolean(ep.isDownloaded || ep.localEpisode)
    const progress = ep.progress || {}
    const isFinished = Boolean(progress.isFinished)
    const currentTime = Number(progress.currentTime) || 0
    const duration = Number(ep.duration || ep.audioFile?.duration || progress.duration) || 0
    const publishedAt = Number(ep.publishedAt) || 0

    if (rule.downloadedOnly && !isDownloaded) return false
    if (rule.unplayedOnly && isFinished) return false
    if (rule.inProgressOnly && (isFinished || currentTime <= 0)) return false
    if (rule.maxDurationSec && duration > 0 && duration > rule.maxDurationSec) return false
    if (rule.publishedWithinDays) {
      const cutoff = nowMs - rule.publishedWithinDays * 24 * 60 * 60 * 1000
      if (!publishedAt || publishedAt < cutoff) return false
    }
    return true
  })
}

function assignPodcastToFolder(foldersMap, podcastId, folderName) {
  const next = { ...(foldersMap || {}) }
  const cleanId = String(podcastId || '').trim()
  if (!cleanId) return next
  const cleanFolder = String(folderName || '').trim()
  if (!cleanFolder) {
    delete next[cleanId]
  } else {
    next[cleanId] = cleanFolder
  }
  return next
}

function groupPodcastsByFolders(podcasts, foldersMap) {
  const list = Array.isArray(podcasts) ? podcasts : []
  const map = foldersMap && typeof foldersMap === 'object' ? foldersMap : {}
  const groups = {}
  const ungrouped = []

  for (const pod of list) {
    if (!pod || !pod.id) continue
    const folder = map[pod.id]
    if (folder) {
      if (!groups[folder]) groups[folder] = []
      groups[folder].push(pod)
    } else {
      ungrouped.push(pod)
    }
  }

  const folders = Object.keys(groups)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name, items: groups[name] }))

  return { folders, ungrouped }
}

module.exports = {
  BUILTIN_SMART_FILTERS,
  applySmartFilter,
  assignPodcastToFolder,
  groupPodcastsByFolders
}
