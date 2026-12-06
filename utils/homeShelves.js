function normalizeSection(section) {
  if (section === 'book' || section === 'podcast' || section === 'home') {
    return section
  }
  return 'home'
}

function filterLocalShelvesForSection(localCategories, section, { includeLocalOnly = true } = {}) {
  if (!Array.isArray(localCategories) || !localCategories.length) return []
  const normalized = normalizeSection(section)

  return localCategories.filter((cat) => {
    if (!cat) return false
    if (!includeLocalOnly && cat.localOnly) return false
    if (normalized === 'home') return true
    if (normalized === 'book') return cat.type === 'book'
    if (normalized === 'podcast') return cat.type === 'podcast' || cat.type === 'episode'
    return true
  })
}

function shouldSkipServerFetch({
  lastServerFetch = 0,
  lastServerFetchKey = null,
  fetchKey = '',
  hasLibraries = false,
  force = false,
  now = Date.now(),
  minIntervalMs = 3000
} = {}) {
  if (force) return false
  if (!hasLibraries) return false
  if (!lastServerFetch || !lastServerFetchKey) return false
  return lastServerFetchKey === fetchKey && now - lastServerFetch < minIntervalMs
}

function extractShelvesFromResponse(res) {
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.shelves)) return res.shelves
  return []
}

function mergeHomeServerShelves(results) {
  const list = Array.isArray(results) ? results : []
  const allShelves = list.flatMap(extractShelvesFromResponse).filter(Boolean)

  const continueShelves = allShelves.filter(
    (s) => s.id === 'continue-listening' || s.id === 'continue-reading' || s.label?.toLowerCase?.().includes('continue')
  )
  const otherShelves = allShelves.filter((s) => !continueShelves.includes(s))

  return [...continueShelves, ...otherShelves].map((shelf, index) => ({
    ...shelf,
    _renderKey: `${shelf.id || 'shelf'}_${shelf.type || 'media'}_${index}`
  }))
}

function isStaleFetch(requestGeneration, latestGeneration) {
  return requestGeneration !== latestGeneration
}

module.exports = {
  normalizeSection,
  filterLocalShelvesForSection,
  shouldSkipServerFetch,
  extractShelvesFromResponse,
  mergeHomeServerShelves,
  isStaleFetch
}
