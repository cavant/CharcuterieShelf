function inboxEntryKey(libraryItemId, episodeId) {
  return `${String(libraryItemId || '')}::${String(episodeId || '')}`
}

function normalizeInboxEntry(ep) {
  if (!ep || !ep.libraryItemId || !ep.episodeId) return null
  return {
    libraryItemId: String(ep.libraryItemId),
    episodeId: String(ep.episodeId),
    title: String(ep.title || 'Untitled Episode'),
    podcastTitle: String(ep.podcastTitle || ''),
    duration: Number(ep.duration) || 0,
    publishedAt: Number(ep.publishedAt) || Date.now(),
    addedAt: Number(ep.addedAt) || Date.now()
  }
}

function addEpisodesToInbox(inbox, newEpisodes, { maxItems = 100 } = {}) {
  const existing = Array.isArray(inbox) ? inbox.map(normalizeInboxEntry).filter(Boolean) : []
  const incoming = Array.isArray(newEpisodes) ? newEpisodes.map(normalizeInboxEntry).filter(Boolean) : []
  const seen = new Set(existing.map((e) => inboxEntryKey(e.libraryItemId, e.episodeId)))
  const added = []

  for (const ep of incoming) {
    const key = inboxEntryKey(ep.libraryItemId, ep.episodeId)
    if (seen.has(key)) continue
    seen.add(key)
    added.push(ep)
  }

  return [...added, ...existing].slice(0, Math.max(1, Number(maxItems) || 100))
}

function removeFromInbox(inbox, libraryItemId, episodeId) {
  const targetKey = inboxEntryKey(libraryItemId, episodeId)
  return (Array.isArray(inbox) ? inbox : []).filter((e) => inboxEntryKey(e?.libraryItemId, e?.episodeId) !== targetKey)
}

function triageInboxEpisode(inbox, queue, { libraryItemId, episodeId, action = 'archive' } = {}) {
  const list = Array.isArray(inbox) ? inbox : []
  const q = Array.isArray(queue) ? [...queue] : []
  const targetKey = inboxEntryKey(libraryItemId, episodeId)
  const target = list.find((e) => inboxEntryKey(e?.libraryItemId, e?.episodeId) === targetKey)
  const nextInbox = list.filter((e) => inboxEntryKey(e?.libraryItemId, e?.episodeId) !== targetKey)

  if (!target || action === 'archive') {
    return { nextInbox, nextQueue: q, triaged: target || null }
  }

  const dedupedQueue = q.filter((item) => {
    const lid = item?.libraryItemId || item?.item?.id || item?.item?.libraryItemId
    const eid = item?.episodeId || item?.episode?.id
    return inboxEntryKey(lid, eid) !== targetKey
  })
  const queueEntry = {
    key: targetKey,
    libraryItemId: target.libraryItemId,
    episodeId: target.episodeId,
    title: target.title,
    subtitle: target.podcastTitle,
    duration: target.duration,
    addedAt: Date.now(),
    item: {
      id: target.libraryItemId,
      libraryItemId: target.libraryItemId,
      mediaType: 'podcast',
      media: {
        metadata: {
          title: target.podcastTitle || 'Podcast'
        }
      }
    },
    episode: {
      id: target.episodeId,
      title: target.title,
      duration: target.duration
    }
  }

  if (action === 'playNext') {
    dedupedQueue.unshift(queueEntry)
  } else if (action === 'queueLast') {
    dedupedQueue.push(queueEntry)
  }

  return { nextInbox, nextQueue: dedupedQueue, triaged: target }
}

module.exports = {
  inboxEntryKey,
  addEpisodesToInbox,
  removeFromInbox,
  triageInboxEpisode
}
