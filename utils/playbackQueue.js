/**
 * Pure Up Next playback queue helpers shared by Vuex store and unit tests.
 */

export function getQueueEntryKey(entry) {
  if (!entry) return ''
  const itemId = entry.item?.id || entry.libraryItemId || ''
  const epId = entry.episode?.id || entry.episodeId || '__book__'
  return `${itemId}::${epId}`
}

export function normalizeQueueEntry(raw) {
  if (!raw || (!raw.item && !raw.libraryItemId)) return null
  const item = raw.item || { id: raw.libraryItemId, media: { metadata: { title: raw.itemTitle || '' } } }
  const episode = raw.episode || null
  return {
    key: getQueueEntryKey({ item, episode }),
    item,
    episode,
    addedAt: Number(raw.addedAt) || Date.now()
  }
}

export function enqueueQueueEntry(queue, rawEntry, position = 'last') {
  const normalized = normalizeQueueEntry(rawEntry)
  if (!normalized || !normalized.key) return Array.isArray(queue) ? [...queue] : []
  const filtered = (Array.isArray(queue) ? queue : []).filter((e) => getQueueEntryKey(e) !== normalized.key)
  if (position === 'next') {
    return [normalized, ...filtered]
  }
  return [...filtered, normalized]
}

export function removeQueueEntry(queue, index) {
  if (!Array.isArray(queue)) return []
  if (index < 0 || index >= queue.length) return [...queue]
  return [...queue.slice(0, index), ...queue.slice(index + 1)]
}

export function reorderQueueEntries(queue, fromIndex, toIndex) {
  if (!Array.isArray(queue)) return []
  if (fromIndex < 0 || fromIndex >= queue.length || toIndex < 0 || toIndex >= queue.length) {
    return [...queue]
  }
  const copy = [...queue]
  const [moved] = copy.splice(fromIndex, 1)
  copy.splice(toIndex, 0, moved)
  return copy
}

export function shiftQueueEntry(queue) {
  if (!Array.isArray(queue) || !queue.length) {
    return { next: null, queue: [] }
  }
  return {
    next: queue[0],
    queue: queue.slice(1)
  }
}

export default {
  getQueueEntryKey,
  normalizeQueueEntry,
  enqueueQueueEntry,
  removeQueueEntry,
  reorderQueueEntries,
  shiftQueueEntry
}
