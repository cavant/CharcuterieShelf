function escapeXmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Generate a Pocket Casts / AntennaPod-compatible OPML 2.0 XML document
 * from an array of podcast items ({ title, feedUrl / rssUrl / media.metadata.feedUrl }).
 */
function generateOpmlXml(podcasts, { title = 'CharcuterieShelf Podcast Subscriptions', exportedAt = new Date().toISOString() } = {}) {
  const list = Array.isArray(podcasts) ? podcasts : []
  const seen = new Set()
  const outlines = []

  for (const item of list) {
    if (!item) continue
    const feedUrl = String(item.feedUrl || item.rssUrl || item.xmlUrl || item?.media?.metadata?.feedUrl || '').trim()
    if (!feedUrl || !/^https?:\/\//i.test(feedUrl)) continue
    const key = feedUrl.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)

    const showTitle = String(item.title || item?.media?.metadata?.title || feedUrl).trim()
    outlines.push(
      `      <outline type="rss" text="${escapeXmlAttr(showTitle)}" title="${escapeXmlAttr(showTitle)}" xmlUrl="${escapeXmlAttr(feedUrl)}" />`
    )
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    `    <title>${escapeXmlAttr(title)}</title>`,
    `    <dateCreated>${escapeXmlAttr(exportedAt)}</dateCreated>`,
    '  </head>',
    '  <body>',
    '    <outline text="feeds">',
    ...outlines,
    '    </outline>',
    '  </body>',
    '</opml>',
    ''
  ].join('\n')
}

const BACKUP_SCHEMA_VERSION = 1
const ALLOWED_BACKUP_KEYS = [
  'theme',
  'customAccent',
  'defaultHomeSection',
  'updateChannel',
  'useShizukuUpdater',
  'smartRewindEnabled',
  'equalizerSettings',
  'monoDownmixEnabled',
  'autoDownloadNextInSeries',
  'dynamicCoverTheme',
  'autoDeletePlayedEpisodes',
  'newEpisodeAutomation',
  'smartStorageSettings',
  'adRemovalSettings',
  'podcastFavorites',
  'podcastSettingsMap',
  'bookSpeedsMap'
]

const FORBIDDEN_SECRET_PATTERNS = [/token/i, /password/i, /secret/i, /apikey/i, /api_key/i, /authorization/i, /cookie/i]

function stripSecretsDeep(value) {
  if (Array.isArray(value)) return value.map(stripSecretsDeep)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_SECRET_PATTERNS.some((re) => re.test(k))) continue
      out[k] = stripSecretsDeep(v)
    }
    return out
  }
  return value
}

function buildSettingsBackupPayload(rawSettings, { appVersion = '0.14.20-beta', exportedAt = new Date().toISOString() } = {}) {
  const src = rawSettings && typeof rawSettings === 'object' ? rawSettings : {}
  const settings = {}
  for (const key of ALLOWED_BACKUP_KEYS) {
    if (src[key] !== undefined) {
      settings[key] = stripSecretsDeep(src[key])
    }
  }
  return {
    schema: 'charcuterieshelf-settings-backup',
    version: BACKUP_SCHEMA_VERSION,
    appVersion,
    exportedAt,
    settings
  }
}

function parseSettingsBackupPayload(jsonInput) {
  const parsed = typeof jsonInput === 'string' ? JSON.parse(jsonInput) : jsonInput
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup payload must be a JSON object')
  }
  if (parsed.schema !== 'charcuterieshelf-settings-backup') {
    throw new Error('Unrecognized backup schema')
  }
  if (Number(parsed.version) !== BACKUP_SCHEMA_VERSION) {
    throw new Error(`Unsupported backup version: ${parsed.version}`)
  }
  if (!parsed.settings || typeof parsed.settings !== 'object') {
    throw new Error('Backup payload missing settings object')
  }

  const sanitized = {}
  for (const key of ALLOWED_BACKUP_KEYS) {
    if (parsed.settings[key] !== undefined) {
      sanitized[key] = stripSecretsDeep(parsed.settings[key])
    }
  }
  return {
    version: BACKUP_SCHEMA_VERSION,
    appVersion: parsed.appVersion || null,
    exportedAt: parsed.exportedAt || null,
    settings: sanitized
  }
}

module.exports = {
  BACKUP_SCHEMA_VERSION,
  ALLOWED_BACKUP_KEYS,
  generateOpmlXml,
  buildSettingsBackupPayload,
  parseSettingsBackupPayload
}
