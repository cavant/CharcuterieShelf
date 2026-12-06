/**
 * Podcast Episode Ad Detection, Segment Merging, Timestamp Remapping & Optional BYO Endpoint Client.
 */

const EXPLICIT_AD_PREFIX_RE = /^\s*(?:sponsor(?:ed)?|ad(?:\s+break)?|advertisement|commercial|mid-?roll|pre-?roll|post-?roll|promo|partner\s+message)\b/i
const AD_KEYWORD_RE = /\b(?:sponsor(?:ed|ship)?|ad\s+break|advertisement|commercial\s+break|brought\s+to\s+you\s+by|mid-?roll|pre-?roll|post-?roll|partner\s+message|promo\s+code|paid\s+promotion)\b/i

export function parseTimestampToSeconds(raw) {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : null
  const str = String(raw).trim()
  const parts = str.split(':').map((p) => Number(p))
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return null
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  return parts[0] * 60 + parts[1]
}

export function formatSecondsToTimestamp(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  const pad = (n) => String(n).padStart(2, '0')
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`
}

export function detectAdSegmentsFromChapters(chapters = []) {
  if (!Array.isArray(chapters) || !chapters.length) return []
  const segments = []
  for (const ch of chapters) {
    if (!ch || typeof ch.title !== 'string') continue
    const start = Number(ch.start)
    const end = Number(ch.end)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue
    const duration = end - start
    const title = ch.title.trim()

    const isExplicit = EXPLICIT_AD_PREFIX_RE.test(title)
    const hasKeyword = AD_KEYWORD_RE.test(title)
    // Avoid false positives on long editorial chapters unless explicitly prefixed
    if (isExplicit || (hasKeyword && duration <= 360)) {
      segments.push({
        start,
        end,
        label: title || 'Ad Break',
        source: 'chapter',
        confidence: isExplicit ? 0.95 : 0.85
      })
    }
  }
  return segments
}

export function detectAdSegmentsFromDescription(description = '', totalDuration = 0) {
  if (!description || typeof description !== 'string') return []
  const text = description.replace(/<[^>]+>/g, '\n')
  const lines = text.split(/\r?\n/)
  const segments = []
  const rangeRe = /(\d{1,2}:\d{2}(?::\d{2})?)\s*(?:-|–|—|to)\s*(\d{1,2}:\d{2}(?::\d{2})?)/i

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) continue
    const match = line.match(rangeRe)
    if (!match) continue
    if (!EXPLICIT_AD_PREFIX_RE.test(line) && !AD_KEYWORD_RE.test(line)) continue

    const start = parseTimestampToSeconds(match[1])
    const end = parseTimestampToSeconds(match[2])
    if (start === null || end === null || end <= start) continue
    if (totalDuration > 0 && start >= totalDuration) continue
    const clampedEnd = totalDuration > 0 ? Math.min(end, totalDuration) : end
    if (clampedEnd - start <= 1) continue

    const label = line.replace(match[0], '').replace(/^[\s()\-–—:]+|[\s()\-–—:]+$/g, '').trim() || 'Sponsor / Ad'
    segments.push({
      start,
      end: clampedEnd,
      label,
      source: 'description',
      confidence: 0.85
    })
  }
  return segments
}

export function mergeAdSegments(segments = [], totalDuration = 0, options = {}) {
  const maxCutFraction = typeof options.maxCutFraction === 'number' ? options.maxCutFraction : 0.6
  if (!Array.isArray(segments) || !segments.length) return []

  const normalized = []
  for (const seg of segments) {
    if (!seg) continue
    let start = Number(seg.start)
    let end = Number(seg.end)
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue
    start = Math.max(0, start)
    if (totalDuration > 0) {
      end = Math.min(totalDuration, end)
    }
    if (end - start < 1) continue
    normalized.push({
      start: Number(start.toFixed(2)),
      end: Number(end.toFixed(2)),
      label: seg.label || 'Ad Break',
      source: seg.source || 'manual',
      confidence: typeof seg.confidence === 'number' ? seg.confidence : 1
    })
  }

  if (!normalized.length) return []
  normalized.sort((a, b) => a.start - b.start || a.end - b.end)

  const merged = [normalized[0]]
  for (let i = 1; i < normalized.length; i++) {
    const cur = normalized[i]
    const prev = merged[merged.length - 1]
    if (cur.start <= prev.end + 1.5) {
      prev.end = Math.max(prev.end, cur.end)
      if (cur.label && !prev.label.includes(cur.label)) {
        prev.label = `${prev.label} / ${cur.label}`
      }
    } else {
      merged.push({ ...cur })
    }
  }

  if (totalDuration > 0) {
    const totalCut = merged.reduce((sum, s) => sum + (s.end - s.start), 0)
    if (totalCut > totalDuration * maxCutFraction) {
      throw new Error(`Safety guard: selected ad cuts (${Math.round(totalCut)}s) exceed 60% of episode duration (${Math.round(totalDuration)}s).`)
    }
  }

  return merged
}

export function remapTimeAfterCuts(timeSec, cuts = []) {
  const t = Number(timeSec)
  if (!Number.isFinite(t) || t <= 0) return 0
  let removed = 0
  for (const cut of cuts) {
    if (t >= cut.end) {
      removed += cut.end - cut.start
    } else if (t > cut.start && t < cut.end) {
      removed += t - cut.start
      break
    } else {
      break
    }
  }
  return Math.max(0, Number((t - removed).toFixed(2)))
}

export function remapChaptersAfterCuts(chapters = [], cuts = []) {
  if (!Array.isArray(chapters) || !chapters.length) return []
  const remapped = []
  let nextId = 0
  for (const ch of chapters) {
    const newStart = remapTimeAfterCuts(ch.start, cuts)
    const newEnd = remapTimeAfterCuts(ch.end, cuts)
    if (newEnd - newStart < 0.5) continue
    remapped.push({
      ...ch,
      id: nextId++,
      start: newStart,
      end: newEnd
    })
  }
  return remapped
}

/**
 * Optional BYO self-hosted / OpenAI-compatible AI ad detection client.
 * Strictly validates HTTP(S) URLs and never forwards Audiobookshelf server tokens.
 */
export async function detectAdSegmentsViaEndpoint(config = {}, payload = {}) {
  const rawUrl = String(config.endpointUrl || '').trim()
  let parsedUrl
  try {
    parsedUrl = new URL(rawUrl)
  } catch (_) {
    throw new Error('Ad detector endpoint must be a valid HTTP(S) URL')
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Ad detector endpoint must use HTTP(S) protocol')
  }

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json'
  }
  if (config.apiKey && String(config.apiKey).trim()) {
    headers.Authorization = `Bearer ${String(config.apiKey).trim()}`
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), 25000) : null

  try {
    const isOpenAi = config.detectorMode === 'openai'
    const body = isOpenAi
      ? {
          model: config.model || 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content: 'Identify podcast ad/sponsor break intervals. Respond strictly as JSON: {"segments":[{"start":number,"end":number,"label":string}]} in seconds.'
            },
            {
              role: 'user',
              content: JSON.stringify({
                title: payload.title || '',
                duration: payload.duration || 0,
                chapters: payload.chapters || [],
                description: payload.description || '',
                transcript: payload.transcript || ''
              })
            }
          ]
        }
      : {
          title: payload.title || '',
          podcastTitle: payload.podcastTitle || '',
          duration: payload.duration || 0,
          chapters: payload.chapters || [],
          description: payload.description || '',
          transcript: payload.transcript || ''
        }

    const res = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller ? controller.signal : undefined
    })
    if (!res.ok) {
      throw new Error(`Ad detector endpoint returned HTTP ${res.status}`)
    }
    const data = await res.json()
    let rawSegments = []
    if (isOpenAi && data?.choices?.[0]?.message?.content) {
      const parsed = JSON.parse(data.choices[0].message.content)
      rawSegments = Array.isArray(parsed?.segments) ? parsed.segments : []
    } else if (Array.isArray(data)) {
      rawSegments = data
    } else if (Array.isArray(data?.segments)) {
      rawSegments = data.segments
    }

    return mergeAdSegments(
      rawSegments.map((s) => ({
        start: Number(s.start),
        end: Number(s.end),
        label: s.label || 'AI Detected Ad',
        source: 'endpoint',
        confidence: typeof s.confidence === 'number' ? s.confidence : 0.9
      })),
      Number(payload.duration) || 0
    )
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export default {
  parseTimestampToSeconds,
  formatSecondsToTimestamp,
  detectAdSegmentsFromChapters,
  detectAdSegmentsFromDescription,
  mergeAdSegments,
  remapTimeAfterCuts,
  remapChaptersAfterCuts,
  detectAdSegmentsViaEndpoint
}
