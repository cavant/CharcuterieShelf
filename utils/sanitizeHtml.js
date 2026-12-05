import DOMPurify from 'dompurify'

const ALLOWED_TAGS = new Set(['p', 'br', 'b', 'i', 'em', 'strong', 'a', 'ul', 'ol', 'li', 'blockquote', 'span', 'code'])
const VOID_TAGS = new Set(['br'])
const FORBID_CONTENT_TAGS = ['script', 'style', 'iframe', 'object', 'svg', 'math', 'noscript', 'template']
const ALLOWED_LINK_SCHEMES = ['http://', 'https://', 'mailto:']

let domPurifyHookRegistered = false

function isSafeHref(rawHref) {
  if (typeof rawHref !== 'string') return false
  const decoded = decodeHtmlEntities(rawHref)
  const normalized = decoded.replace(/[\u0000-\u0020]+/g, '').toLowerCase()
  return ALLOWED_LINK_SCHEMES.some((scheme) => normalized.startsWith(scheme))
}

function decodeCodePoint(code) {
  if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
    return '\uFFFD'
  }
  return String.fromCodePoint(code)
}

function decodeHtmlEntities(str) {
  return str
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => decodeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => decodeCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&colon;/gi, ':')
}

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function ensureDomPurifyConfigured() {
  if (domPurifyHookRegistered || typeof window === 'undefined' || !DOMPurify || typeof DOMPurify.addHook !== 'function') {
    return
  }

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName !== 'A') {
      node.removeAttribute('href')
      node.removeAttribute('target')
      node.removeAttribute('rel')
      return
    }

    const href = node.getAttribute('href')
    if (href && isSafeHref(href)) {
      node.setAttribute('rel', 'noopener noreferrer')
      if (node.getAttribute('target') !== '_blank') {
        node.removeAttribute('target')
      }
    } else {
      node.removeAttribute('href')
      node.removeAttribute('target')
      node.removeAttribute('rel')
    }
  })

  domPurifyHookRegistered = true
}

function parseAttributes(attrString) {
  const attrs = Object.create(null)
  if (!attrString) return attrs

  let i = 0
  const len = attrString.length
  while (i < len) {
    while (i < len && /[\s/]/.test(attrString[i])) i++
    if (i >= len) break

    const nameStart = i
    while (i < len && !/[\s=/>]/.test(attrString[i])) i++
    const name = attrString.slice(nameStart, i).toLowerCase()
    if (!name) {
      i++
      continue
    }

    while (i < len && /\s/.test(attrString[i])) i++

    let value = ''
    if (i < len && attrString[i] === '=') {
      i++
      while (i < len && /\s/.test(attrString[i])) i++
      if (i < len && (attrString[i] === '"' || attrString[i] === "'")) {
        const quote = attrString[i++]
        const valStart = i
        while (i < len && attrString[i] !== quote) i++
        value = attrString.slice(valStart, i)
        if (i < len && attrString[i] === quote) i++
      } else {
        const valStart = i
        while (i < len && !/[\s>]/.test(attrString[i])) i++
        value = attrString.slice(valStart, i)
      }
    }

    if (!Object.prototype.hasOwnProperty.call(attrs, name)) {
      attrs[name] = value
    }
  }

  return attrs
}

function sanitizeHtmlNodeFallback(rawHtml) {
  let html = rawHtml

  // Strip HTML comments
  html = html.replace(/<!--[\s\S]*?(?:-->|$)/g, '')

  // Repeatedly remove forbidden content-bearing tags and their inner contents
  const pairedForbidRegex = new RegExp(`<(${FORBID_CONTENT_TAGS.join('|')})\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>`, 'gi')
  let prev
  do {
    prev = html
    html = html.replace(pairedForbidRegex, '')
  } while (html !== prev)

  // Strip unclosed <script> or <style> tails
  html = html.replace(/<(script|style)\b[^>]*>[\s\S]*$/gi, '')

  // Scan tags with quote-aware attribute boundary handling
  let out = ''
  let i = 0
  const len = html.length

  while (i < len) {
    const lt = html.indexOf('<', i)
    if (lt === -1) {
      out += html.slice(i)
      break
    }

    if (lt > i) {
      out += html.slice(i, lt)
    }

    const nextChar = html[lt + 1]
    if (!nextChar) {
      break
    }

    // Drop declarations / processing instructions like <!DOCTYPE ...> or <?xml ...?>
    if (nextChar === '!' || nextChar === '?') {
      const gt = html.indexOf('>', lt + 2)
      i = gt === -1 ? len : gt + 1
      continue
    }

    let pos = lt + 1
    let isClosing = false
    if (html[pos] === '/') {
      isClosing = true
      pos++
    }

    // Read tag name
    if (pos >= len || !/[a-zA-Z]/.test(html[pos])) {
      out += '&lt;'
      i = lt + 1
      continue
    }

    const nameStart = pos
    while (pos < len && /[a-zA-Z0-9-]/.test(html[pos])) pos++
    const tagName = html.slice(nameStart, pos).toLowerCase()

    // Ensure tag name ends at whitespace, '/', or '>'
    if (pos < len && !/[\s/>]/.test(html[pos])) {
      out += '&lt;'
      i = lt + 1
      continue
    }

    // Find closing '>' while respecting quoted attributes
    const attrStart = pos
    let quote = null
    while (pos < len) {
      const ch = html[pos]
      if (quote) {
        if (ch === quote) quote = null
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        break
      }
      pos++
    }

    if (pos >= len) {
      // Unclosed tag at EOF: drop
      break
    }

    const attrString = html.slice(attrStart, pos)
    i = pos + 1

    if (!ALLOWED_TAGS.has(tagName)) {
      continue
    }

    if (isClosing) {
      if (!VOID_TAGS.has(tagName)) {
        out += `</${tagName}>`
      }
      continue
    }

    if (VOID_TAGS.has(tagName)) {
      out += `<${tagName}>`
      continue
    }

    if (tagName === 'a') {
      const attrs = parseAttributes(attrString)
      const href = attrs.href
      if (href && isSafeHref(href)) {
        const cleanHref = escapeAttr(decodeHtmlEntities(href.trim()))
        const targetAttr = attrs.target === '_blank' ? ' target="_blank"' : ''
        out += `<a href="${cleanHref}"${targetAttr} rel="noopener noreferrer">`
      } else {
        out += '<a>'
      }
      continue
    }

    out += `<${tagName}>`
  }

  return out
}

/**
 * Sanitizes untrusted HTML (e.g. podcast RSS descriptions/subtitles, book metadata)
 * before rendering via Vue v-html in the Capacitor WebView.
 *
 * @param {string} rawHtml
 * @returns {string}
 */
export function sanitizeHtml(rawHtml) {
  if (typeof rawHtml !== 'string' || !rawHtml) {
    return ''
  }

  if (typeof window !== 'undefined' && DOMPurify && typeof DOMPurify.sanitize === 'function') {
    ensureDomPurifyConfigured()
    return DOMPurify.sanitize(rawHtml, {
      ALLOWED_TAGS: Array.from(ALLOWED_TAGS),
      ALLOWED_ATTR: ['href', 'target', 'rel'],
      ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math'],
      FORBID_ATTR: ['style']
    })
  }

  return sanitizeHtmlNodeFallback(rawHtml)
}

function convertTimestampToSeconds(time) {
  const timeParts = time.split(':').map(Number)
  return timeParts.reduce((acc, part) => acc * 60 + part, 0)
}

/**
 * Sanitizes an episode description and converts timestamp links (`<a href="#01:23">`)
 * and plain-text timestamps (`01:23` / `1:02:03`) into clickable `.time-marker` spans
 * without mutating HTML tag attributes (such as `href="https://...?t=12:34"`).
 *
 * @param {string} description
 * @param {(html: string) => string} [sanitizer]
 * @returns {string}
 */
export function parseEpisodeDescription(description, sanitizer = sanitizeHtml) {
  if (typeof description !== 'string' || !description) {
    return ''
  }

  const timeMarkerRegex = /\b\d{1,2}:\d{1,2}(?::\d{1,2})?\b/g
  const singleTimeRegex = /\b\d{1,2}:\d{1,2}(?::\d{1,2})?\b/

  let nonce = Math.random().toString(36).slice(2)
  while (description.includes(nonce)) {
    nonce += Math.random().toString(36).slice(2)
  }

  const markerSpans = []
  const withPlaceholders = description.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (fullMatch, attrString, innerHtml) => {
    const attrs = parseAttributes(attrString)
    const rawHref = attrs.href
    if (!rawHref) return fullMatch

    const decodedHref = decodeHtmlEntities(rawHref).trim()
    if (!decodedHref.startsWith('#')) return fullMatch

    const hrefTimeMatch = decodedHref.match(singleTimeRegex)
    if (!hrefTimeMatch) return fullMatch

    const safeInner = sanitizer(innerHtml)
    const innerTimeMatch = safeInner.match(singleTimeRegex)
    const seekTimeInSeconds = convertTimestampToSeconds((innerTimeMatch || hrefTimeMatch)[0])
    const placeholder = `TIMEMARKER_${nonce}_${markerSpans.length}_TOKEN`
    markerSpans.push(`<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="${seekTimeInSeconds}">${safeInner}</span>`)
    return placeholder
  })

  const safeHtml = sanitizer(withPlaceholders)

  const withTextMarkers = safeHtml.replace(/(<[^>]+>)|([^<]+)/g, (segment, tag, text) => {
    if (tag) return tag
    return text.replace(timeMarkerRegex, (match) => {
      const seekTimeInSeconds = convertTimestampToSeconds(match)
      return `<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="${seekTimeInSeconds}">${match}</span>`
    })
  })

  if (!markerSpans.length) {
    return withTextMarkers
  }

  const placeholderRegex = new RegExp(`TIMEMARKER_${nonce}_(\\d+)_TOKEN`, 'g')
  return withTextMarkers.replace(placeholderRegex, (_, idxStr) => markerSpans[Number(idxStr)] || '')
}

export default sanitizeHtml
