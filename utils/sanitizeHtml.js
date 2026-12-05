import DOMPurify from 'dompurify'

const ALLOWED_TAGS = new Set(['p', 'br', 'b', 'i', 'em', 'strong', 'a', 'ul', 'ol', 'li', 'blockquote', 'span', 'code'])
const VOID_TAGS = new Set(['br'])
const FORBID_CONTENT_TAGS = ['script', 'style', 'iframe', 'object', 'svg', 'math', 'noscript', 'template']
const ALLOWED_LINK_SCHEMES = ['http://', 'https://', 'mailto:']
const TIMESTAMP_HASH_REGEX = /^#[^<>"']*\b\d{1,2}:\d{1,2}(?::\d{1,2})?/
const TIME_MARKER_REGEX = /\b\d{1,2}:\d{1,2}(?::\d{1,2})?\b/g
const SINGLE_TIME_REGEX = /\b\d{1,2}:\d{1,2}(?::\d{1,2})?\b/

let domPurifyHookRegistered = false
let activeAllowTimestampHashes = false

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

function isTimestampHashHref(rawHref) {
  if (typeof rawHref !== 'string') return false
  const decoded = decodeHtmlEntities(rawHref).trim()
  return TIMESTAMP_HASH_REGEX.test(decoded)
}

function isSafeHref(rawHref, allowTimestampHashes = false) {
  if (typeof rawHref !== 'string') return false
  const decoded = decodeHtmlEntities(rawHref)
  const normalized = decoded.replace(/[\u0000-\u0020]+/g, '').toLowerCase()
  if (ALLOWED_LINK_SCHEMES.some((scheme) => normalized.startsWith(scheme))) {
    return true
  }
  if (allowTimestampHashes && TIMESTAMP_HASH_REGEX.test(decoded.trim())) {
    return true
  }
  return false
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
    if (href && isSafeHref(href, activeAllowTimestampHashes)) {
      if (activeAllowTimestampHashes && isTimestampHashHref(href)) {
        node.removeAttribute('target')
        node.removeAttribute('rel')
      } else {
        node.setAttribute('rel', 'noopener noreferrer')
        if (node.getAttribute('target') !== '_blank') {
          node.removeAttribute('target')
        }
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

/**
 * HTML5 attribute-state-aware scanner for finding the closing `>` of a tag.
 * Quotes only open in BEFORE_ATTR_VALUE immediately after `=`, matching HTML5
 * tokenization so stray `"`/`'` in attribute names or unquoted values cannot
 * desynchronize quote tracking.
 */
function findTagEnd(html, startPos) {
  const BEFORE_ATTR_NAME = 0
  const ATTR_NAME = 1
  const AFTER_ATTR_NAME = 2
  const BEFORE_ATTR_VALUE = 3
  const QUOTED_VALUE = 4
  const UNQUOTED_VALUE = 5

  let state = BEFORE_ATTR_NAME
  let quote = null
  let pos = startPos
  const len = html.length

  while (pos < len) {
    const ch = html[pos]
    switch (state) {
      case BEFORE_ATTR_NAME:
        if (/[\s/]/.test(ch)) {
          // stay
        } else if (ch === '>') {
          return pos
        } else {
          state = ATTR_NAME
        }
        break

      case ATTR_NAME:
        if (/[\s/]/.test(ch)) {
          state = AFTER_ATTR_NAME
        } else if (ch === '=') {
          state = BEFORE_ATTR_VALUE
        } else if (ch === '>') {
          return pos
        }
        break

      case AFTER_ATTR_NAME:
        if (/[\s/]/.test(ch)) {
          // stay
        } else if (ch === '=') {
          state = BEFORE_ATTR_VALUE
        } else if (ch === '>') {
          return pos
        } else {
          state = ATTR_NAME
        }
        break

      case BEFORE_ATTR_VALUE:
        if (/\s/.test(ch)) {
          // stay
        } else if (ch === '"' || ch === "'") {
          quote = ch
          state = QUOTED_VALUE
        } else if (ch === '>') {
          return pos
        } else {
          state = UNQUOTED_VALUE
        }
        break

      case QUOTED_VALUE:
        if (ch === quote) {
          quote = null
          state = BEFORE_ATTR_NAME
        }
        break

      case UNQUOTED_VALUE:
        if (/\s/.test(ch)) {
          state = BEFORE_ATTR_NAME
        } else if (ch === '>') {
          return pos
        }
        break
    }
    pos++
  }

  return -1
}

function sanitizeHtmlNodeFallback(rawHtml, allowTimestampHashes = false) {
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

  // Scan tags with HTML5 attribute-state-aware boundary handling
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

    const attrStart = pos
    const tagEnd = findTagEnd(html, pos)
    if (tagEnd === -1) {
      // Unclosed tag at EOF: drop
      break
    }

    const attrString = html.slice(attrStart, tagEnd)
    i = tagEnd + 1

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
      if (href && isSafeHref(href, allowTimestampHashes)) {
        const cleanHref = escapeAttr(decodeHtmlEntities(href.trim()))
        if (allowTimestampHashes && isTimestampHashHref(href)) {
          out += `<a href="${cleanHref}">`
        } else {
          const targetAttr = attrs.target === '_blank' ? ' target="_blank"' : ''
          out += `<a href="${cleanHref}"${targetAttr} rel="noopener noreferrer">`
        }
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
 * @param {{ allowTimestampHashes?: boolean }} [options]
 * @returns {string}
 */
export function sanitizeHtml(rawHtml, options = {}) {
  if (typeof rawHtml !== 'string' || !rawHtml) {
    return ''
  }

  const allowTimestampHashes = Boolean(options && options.allowTimestampHashes)

  if (typeof window !== 'undefined' && DOMPurify && typeof DOMPurify.sanitize === 'function') {
    ensureDomPurifyConfigured()
    activeAllowTimestampHashes = allowTimestampHashes
    try {
      return DOMPurify.sanitize(rawHtml, {
        ALLOWED_TAGS: Array.from(ALLOWED_TAGS),
        ALLOWED_ATTR: ['href', 'target', 'rel'],
        ALLOW_DATA_ATTR: false,
        FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math'],
        FORBID_ATTR: ['style']
      })
    } finally {
      activeAllowTimestampHashes = false
    }
  }

  return sanitizeHtmlNodeFallback(rawHtml, allowTimestampHashes)
}

function convertTimestampToSeconds(time) {
  const timeParts = time.split(':').map(Number)
  return timeParts.reduce((acc, part) => acc * 60 + part, 0)
}

function findMatchingAnchorClose(html, startPos) {
  let pos = startPos
  const len = html.length
  while (pos < len) {
    const lt = html.indexOf('<', pos)
    if (lt === -1) return null
    const next = html[lt + 1]
    if (!next || !/[a-zA-Z/!?]/.test(next)) {
      pos = lt + 1
      continue
    }
    if (next === '!' || next === '?') {
      const end = html.startsWith('<!--', lt) ? html.indexOf('-->', lt + 4) : html.indexOf('>', lt + 2)
      if (end === -1) return null
      pos = html.startsWith('<!--', lt) ? end + 3 : end + 1
      continue
    }
    const isClosing = next === '/'
    let namePos = isClosing ? lt + 2 : lt + 1
    if (namePos >= len || !/[a-zA-Z]/.test(html[namePos])) {
      pos = lt + 1
      continue
    }
    const nameStart = namePos
    while (namePos < len && /[a-zA-Z0-9-]/.test(html[namePos])) namePos++
    const tagName = html.slice(nameStart, namePos).toLowerCase()
    if (namePos < len && !/[\s/>]/.test(html[namePos])) {
      pos = lt + 1
      continue
    }
    const tagEnd = findTagEnd(html, namePos)
    if (tagEnd === -1) return null
    if (isClosing && tagName === 'a') {
      return { closeStart: lt, closeEnd: tagEnd }
    }
    pos = tagEnd + 1
  }
  return null
}

function transformTimeMarkersDom(safeHtml) {
  const template = document.createElement('template')
  template.innerHTML = safeHtml

  for (const anchor of Array.from(template.content.querySelectorAll('a[href]'))) {
    const href = anchor.getAttribute('href') || ''
    if (!isTimestampHashHref(href)) continue
    const hrefTimeMatch = href.match(SINGLE_TIME_REGEX)
    const innerTimeMatch = (anchor.textContent || '').match(SINGLE_TIME_REGEX)
    const timeStr = (innerTimeMatch || hrefTimeMatch)?.[0]
    if (!timeStr) continue

    const span = document.createElement('span')
    span.className = 'time-marker cursor-pointer text-blue-400 hover:text-blue-300'
    span.setAttribute('data-time', String(convertTimestampToSeconds(timeStr)))
    while (anchor.firstChild) {
      span.appendChild(anchor.firstChild)
    }
    anchor.parentNode.replaceChild(span, anchor)
  }

  const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT)
  const textNodes = []
  let current
  while ((current = walker.nextNode())) {
    const parentEl = current.parentElement
    if (parentEl && parentEl.closest('a, .time-marker')) continue
    if (SINGLE_TIME_REGEX.test(current.nodeValue || '')) {
      textNodes.push(current)
    }
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue || ''
    const frag = document.createDocumentFragment()
    let lastIndex = 0
    TIME_MARKER_REGEX.lastIndex = 0
    let match
    while ((match = TIME_MARKER_REGEX.exec(text)) !== null) {
      if (match.index > lastIndex) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)))
      }
      const span = document.createElement('span')
      span.className = 'time-marker cursor-pointer text-blue-400 hover:text-blue-300'
      span.setAttribute('data-time', String(convertTimestampToSeconds(match[0])))
      span.textContent = match[0]
      frag.appendChild(span)
      lastIndex = match.index + match[0].length
    }
    if (lastIndex < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIndex)))
    }
    textNode.parentNode.replaceChild(frag, textNode)
  }

  return template.innerHTML
}

function transformTimeMarkersString(safeHtml) {
  let out = ''
  let i = 0
  const len = safeHtml.length
  let anchorDepth = 0

  const replaceInText = (text) => {
    if (anchorDepth > 0) return text
    return text.replace(TIME_MARKER_REGEX, (match) => {
      const seekTimeInSeconds = convertTimestampToSeconds(match)
      return `<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="${seekTimeInSeconds}">${match}</span>`
    })
  }

  while (i < len) {
    const lt = safeHtml.indexOf('<', i)
    if (lt === -1) {
      out += replaceInText(safeHtml.slice(i))
      break
    }

    if (lt > i) {
      out += replaceInText(safeHtml.slice(i, lt))
    }

    const next = safeHtml[lt + 1]
    if (!next || !/[a-zA-Z/!?]/.test(next)) {
      out += '<'
      i = lt + 1
      continue
    }

    if (next === '!' || next === '?') {
      const isComment = safeHtml.startsWith('<!--', lt)
      const end = isComment ? safeHtml.indexOf('-->', lt + 4) : safeHtml.indexOf('>', lt + 2)
      if (end === -1) {
        out += safeHtml.slice(lt)
        break
      }
      const closeIdx = isComment ? end + 3 : end + 1
      out += safeHtml.slice(lt, closeIdx)
      i = closeIdx
      continue
    }

    const isClosing = next === '/'
    let namePos = isClosing ? lt + 2 : lt + 1
    if (namePos >= len || !/[a-zA-Z]/.test(safeHtml[namePos])) {
      out += '<'
      i = lt + 1
      continue
    }

    const nameStart = namePos
    while (namePos < len && /[a-zA-Z0-9-]/.test(safeHtml[namePos])) namePos++
    const tagName = safeHtml.slice(nameStart, namePos).toLowerCase()
    if (namePos < len && !/[\s/>]/.test(safeHtml[namePos])) {
      out += '<'
      i = lt + 1
      continue
    }

    const tagEnd = findTagEnd(safeHtml, namePos)
    if (tagEnd === -1) {
      out += safeHtml.slice(lt)
      break
    }

    if (!isClosing && tagName === 'a') {
      const attrs = parseAttributes(safeHtml.slice(namePos, tagEnd))
      const rawHref = attrs.href
      if (rawHref && isTimestampHashHref(rawHref)) {
        const closeMatch = findMatchingAnchorClose(safeHtml, tagEnd + 1)
        if (closeMatch) {
          const innerHtml = safeHtml.slice(tagEnd + 1, closeMatch.closeStart)
          const hrefTimeMatch = decodeHtmlEntities(rawHref).match(SINGLE_TIME_REGEX)
          const innerTimeMatch = innerHtml.match(SINGLE_TIME_REGEX)
          const timeStr = (innerTimeMatch || hrefTimeMatch)?.[0]
          if (timeStr) {
            out += `<span class="time-marker cursor-pointer text-blue-400 hover:text-blue-300" data-time="${convertTimestampToSeconds(timeStr)}">${innerHtml}</span>`
            i = closeMatch.closeEnd + 1
            continue
          }
        }
      }
      anchorDepth++
    } else if (isClosing && tagName === 'a') {
      if (anchorDepth > 0) anchorDepth--
    }

    out += safeHtml.slice(lt, tagEnd + 1)
    i = tagEnd + 1
  }

  return out
}

/**
 * Sanitizes an episode description first, then converts timestamp fragment links
 * (`<a href="#01:23">`) and plain-text timestamps (`01:23` / `1:02:03` outside
 * `<a>` and `.time-marker`) into clickable `.time-marker` spans.
 *
 * @param {string} rawHtml
 * @param {(html: string) => string} [sanitizer]
 * @returns {string}
 */
export function parseEpisodeDescription(rawHtml, sanitizer = null) {
  if (typeof rawHtml !== 'string' || !rawHtml) {
    return ''
  }

  const safeHtml = sanitizer ? sanitizer(rawHtml) : sanitizeHtml(rawHtml, { allowTimestampHashes: true })
  if (!safeHtml) {
    return ''
  }

  if (typeof document !== 'undefined' && typeof Node !== 'undefined') {
    return transformTimeMarkersDom(safeHtml)
  }

  return transformTimeMarkersString(safeHtml)
}

export default sanitizeHtml
