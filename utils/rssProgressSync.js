/**
 * Hybrid RSS-only episode progress cross-device sync utilities.
 *
 * Encodes compact per-podcast RSS episode progress snapshots into a dedicated
 * Audiobookshelf server bookmark (time: 1, title: 'cs_rss_v1:...') so progress
 * on RSS-only episodes (which lack a server episode ID) syncs across devices
 * without colliding with podcast subscription bookmarks (time: 0, 'cs_subscription').
 */

export const RSS_PROGRESS_BOOKMARK_PREFIX = 'cs_rss_v1:'
export const RSS_PROGRESS_BOOKMARK_TIME = 1
export const MAX_ENTRIES = 40
export const MAX_TITLE_LENGTH = 3500

function toCompactEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const rawTime = raw.currentTime !== undefined && raw.currentTime !== null ? raw.currentTime : raw.t
  const rawDuration = raw.duration !== undefined && raw.duration !== null ? raw.duration : raw.d
  const rawFinished = raw.isFinished !== undefined ? raw.isFinished : raw.f
  let u = 0
  if (raw.lastUpdate !== undefined && raw.lastUpdate !== null) {
    const ms = Number(raw.lastUpdate)
    u = Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0
  } else if (raw.u !== undefined && raw.u !== null) {
    const sec = Number(raw.u)
    u = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0
  }

  const tNum = Number(rawTime)
  const dNum = Number(rawDuration)

  return {
    t: Number.isFinite(tNum) ? Math.max(0, Math.round(tNum)) : 0,
    d: Number.isFinite(dNum) ? Math.max(0, Math.round(dNum)) : 0,
    f: rawFinished ? 1 : 0,
    u
  }
}

export function encodeRssProgressSnapshot(entriesMap) {
  if (!entriesMap || typeof entriesMap !== 'object' || Array.isArray(entriesMap)) {
    return `${RSS_PROGRESS_BOOKMARK_PREFIX}{}`
  }

  const normalized = []
  Object.keys(entriesMap).forEach((rssId) => {
    if (!rssId) return
    const compact = toCompactEntry(entriesMap[rssId])
    if (compact) {
      normalized.push([rssId, compact])
    }
  })

  // Sort descending by updated timestamp (u) so most recent entries are kept
  normalized.sort((a, b) => b[1].u - a[1].u)

  const capped = normalized.slice(0, MAX_ENTRIES)
  while (capped.length > 0) {
    const obj = {}
    for (let i = 0; i < capped.length; i++) {
      obj[capped[i][0]] = capped[i][1]
    }
    const serialized = `${RSS_PROGRESS_BOOKMARK_PREFIX}${JSON.stringify(obj)}`
    if (serialized.length <= MAX_TITLE_LENGTH) {
      return serialized
    }
    // Drop oldest entry (last in descending order)
    capped.pop()
  }

  return `${RSS_PROGRESS_BOOKMARK_PREFIX}{}`
}

export function decodeRssProgressSnapshot(title) {
  if (typeof title !== 'string' || !title.startsWith(RSS_PROGRESS_BOOKMARK_PREFIX)) {
    return {}
  }

  const jsonPart = title.slice(RSS_PROGRESS_BOOKMARK_PREFIX.length)
  try {
    const parsed = JSON.parse(jsonPart)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }

    const result = {}
    Object.keys(parsed).forEach((rssId) => {
      if (!rssId) return
      const compact = toCompactEntry(parsed[rssId])
      if (compact) {
        result[rssId] = compact
      }
    })
    return result
  } catch (e) {
    return {}
  }
}

export function mergeRssProgressMaps(localMap, remoteMap) {
  const merged = {}
  const applyMap = (source, overwriteOnTie) => {
    if (!source || typeof source !== 'object' || Array.isArray(source)) return
    Object.keys(source).forEach((rssId) => {
      if (!rssId) return
      const compact = toCompactEntry(source[rssId])
      if (!compact) return
      const existing = merged[rssId]
      if (!existing) {
        merged[rssId] = compact
      } else if (compact.u > existing.u || (overwriteOnTie && compact.u === existing.u)) {
        merged[rssId] = compact
      }
    })
  }

  applyMap(localMap, false)
  applyMap(remoteMap, false)
  return merged
}

export function normalizeEnclosureUrl(url) {
  if (!url || typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    const protocol = parsed.protocol === 'http:' || parsed.protocol === 'https:' ? 'https:' : parsed.protocol.toLowerCase()
    const host = parsed.host.toLowerCase()
    const pathname = parsed.pathname.replace(/\/+$/, '')
    return `${protocol}//${host}${pathname}`
  } catch (e) {
    return trimmed
      .split('#')[0]
      .split('?')[0]
      .replace(/^http:/i, 'https:')
      .replace(/\/+$/, '')
  }
}

function normalizeEpisodeTitle(title) {
  if (!title || typeof title !== 'string') return ''
  return title.trim().toLowerCase().replace(/\s+/g, ' ')
}

function getUtcDayKey(episode) {
  if (!episode) return ''
  const raw = episode.publishedAt !== undefined && episode.publishedAt !== null ? episode.publishedAt : episode.pubDate
  if (raw === undefined || raw === null || raw === '') return ''
  const date = typeof raw === 'number' || /^\d+$/.test(String(raw).trim()) ? new Date(Number(raw)) : new Date(raw)
  if (isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

export function matchRssEpisodeToServer(rssEpisode, serverEpisodes) {
  if (!rssEpisode || !Array.isArray(serverEpisodes) || !serverEpisodes.length) {
    return null
  }

  const rssEnclosure = normalizeEnclosureUrl(
    rssEpisode.enclosure?.url || rssEpisode.enclosureUrl || rssEpisode._rssEpisodeData?.enclosure?.url
  )

  if (rssEnclosure) {
    for (let i = 0; i < serverEpisodes.length; i++) {
      const serverEp = serverEpisodes[i]
      const serverEnclosure = normalizeEnclosureUrl(serverEp?.enclosure?.url || serverEp?.enclosureUrl)
      if (serverEnclosure && serverEnclosure === rssEnclosure) {
        return serverEp
      }
    }
  }

  const rssTitle = normalizeEpisodeTitle(rssEpisode.title)
  const rssDay = getUtcDayKey(rssEpisode)
  if (!rssTitle || !rssDay) {
    return null
  }

  for (let i = 0; i < serverEpisodes.length; i++) {
    const serverEp = serverEpisodes[i]
    if (normalizeEpisodeTitle(serverEp?.title) === rssTitle && getUtcDayKey(serverEp) === rssDay) {
      return serverEp
    }
  }

  return null
}

export default {
  RSS_PROGRESS_BOOKMARK_PREFIX,
  RSS_PROGRESS_BOOKMARK_TIME,
  MAX_ENTRIES,
  MAX_TITLE_LENGTH,
  encodeRssProgressSnapshot,
  decodeRssProgressSnapshot,
  mergeRssProgressMaps,
  normalizeEnclosureUrl,
  matchRssEpisodeToServer
}
