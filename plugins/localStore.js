import { Preferences } from '@capacitor/preferences'
import {
  RSS_PROGRESS_BOOKMARK_PREFIX,
  RSS_PROGRESS_BOOKMARK_TIME,
  encodeRssProgressSnapshot,
  decodeRssProgressSnapshot,
  mergeRssProgressMaps
} from '../utils/rssProgressSync.js'

export class LocalStorage {
  constructor(vuexStore, preferencesAdapter = Preferences) {
    this.vuexStore = vuexStore
    this.preferences = preferencesAdapter
    this._rssSyncTimers = {}
  }

  async setUserSettings(settings) {
    try {
      await this.preferences.set({ key: 'userSettings', value: JSON.stringify(settings) })
    } catch (error) {
      console.error('[LocalStorage] Failed to update user settings', error)
    }
  }

  async getUserSettings() {
    try {
      const settingsObj = await this.preferences.get({ key: 'userSettings' }) || {}
      return settingsObj.value ? JSON.parse(settingsObj.value) : null
    } catch (error) {
      console.error('[LocalStorage] Failed to get user settings', error)
      return null
    }
  }

  async setServerSettings(settings) {
    try {
      await this.preferences.set({ key: 'serverSettings', value: JSON.stringify(settings) })
      console.log('Saved server settings', JSON.stringify(settings))
    } catch (error) {
      console.error('[LocalStorage] Failed to update server settings', error)
    }
  }

  async getServerSettings() {
    try {
      var settingsObj = await this.preferences.get({ key: 'serverSettings' }) || {}
      return settingsObj.value ? JSON.parse(settingsObj.value) : null
    } catch (error) {
      console.error('[LocalStorage] Failed to get server settings', error)
      return null
    }
  }

  async setPlayerSettings(playerSettings) {
    try {
      await this.preferences.set({ key: 'playerSettings', value: JSON.stringify(playerSettings) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set player settings', error)
    }
  }

  async getPlayerSettings() {
    try {
      const playerSettingsObj = await this.preferences.get({ key: 'playerSettings' }) || {}
      return playerSettingsObj.value ? JSON.parse(playerSettingsObj.value) : null
    } catch (error) {
      console.error('[LocalStorage] Failed to get player settings', error)
      return false
    }
  }

  async setBookshelfListView(useIt) {
    try {
      await this.preferences.set({ key: 'bookshelfListView', value: useIt ? '1' : '0' })
    } catch (error) {
      console.error('[LocalStorage] Failed to set bookshelf list view', error)
    }
  }

  async getBookshelfListView() {
    try {
      var obj = await this.preferences.get({ key: 'bookshelfListView' }) || {}
      return obj.value === '1'
    } catch (error) {
      console.error('[LocalStorage] Failed to get bookshelf list view', error)
      return false
    }
  }

  async setLastLibraryId(libraryId) {
    try {
      await this.preferences.set({ key: 'lastLibraryId', value: libraryId })
      console.log('[LocalStorage] Set Last Library Id', libraryId)
    } catch (error) {
      console.error('[LocalStorage] Failed to set last library id', error)
    }
  }

  async removeLastLibraryId() {
    try {
      await this.preferences.remove({ key: 'lastLibraryId' })
      console.log('[LocalStorage] Remove Last Library Id')
    } catch (error) {
      console.error('[LocalStorage] Failed to remove last library id', error)
    }
  }

  async getLastLibraryId() {
    try {
      var obj = await this.preferences.get({ key: 'lastLibraryId' }) || {}
      return obj.value || null
    } catch (error) {
      console.error('[LocalStorage] Failed to get last library id', error)
      return false
    }
  }

  async setTheme(theme) {
    try {
      await this.preferences.set({ key: 'theme', value: theme })
      console.log('[LocalStorage] Set theme', theme)
    } catch (error) {
      console.error('[LocalStorage] Failed to set theme', error)
    }
  }

  async getTheme() {
    try {
      var obj = await this.preferences.get({ key: 'theme' }) || {}
      return obj.value || null
    } catch (error) {
      console.error('[LocalStorage] Failed to get theme', error)
      return false
    }
  }

  async setCustomAccent(accent) {
    try {
      if (!accent) {
        await this.preferences.remove({ key: 'customAccent' })
      } else {
        await this.preferences.set({ key: 'customAccent', value: accent })
      }
      console.log('[LocalStorage] Set custom accent', accent)
    } catch (error) {
      console.error('[LocalStorage] Failed to set custom accent', error)
    }
  }

  async getCustomAccent() {
    try {
      var obj = await this.preferences.get({ key: 'customAccent' }) || {}
      return obj.value || null
    } catch (error) {
      console.error('[LocalStorage] Failed to get custom accent', error)
      return false
    }
  }

  async setLanguage(lang) {
    try {
      await this.preferences.set({ key: 'lang', value: lang })
      console.log('[LocalStorage] Set lang', lang)
    } catch (error) {
      console.error('[LocalStorage] Failed to set lang', error)
    }
  }

  async getLanguage() {
    try {
      var obj = await this.preferences.get({ key: 'lang' }) || {}
      return obj.value || null
    } catch (error) {
      console.error('[LocalStorage] Failed to get lang', error)
      return false
    }
  }

  async setPodcastSettings(libraryItemId, settings) {
    if (!libraryItemId) return
    try {
      await this.preferences.set({ key: `podcast_settings_${libraryItemId}`, value: JSON.stringify(settings) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set podcast settings', error)
    }
  }

  async getPodcastSettings(libraryItemId) {
    if (!libraryItemId) return null
    try {
      var obj = await this.preferences.get({ key: `podcast_settings_${libraryItemId}` }) || {}
      return obj.value ? JSON.parse(obj.value) : null
    } catch (error) {
      console.error('[LocalStorage] Failed to get podcast settings', error)
      return null
    }
  }

  /**
   * Get preference value by key
   * 
   * @param {string} key 
   * @returns {Promise<string>}
   */
  async getPreferenceByKey(key) {
    try {
      const obj = await this.preferences.get({ key }) || {}
      return obj.value || null
    } catch (error) {
      console.error(`[LocalStorage] Failed to get preference "${key}"`, error)
      return null
    }
  }

  // ── Per-User Podcast Subscription Management ──────────────────────────
  // Each user on each server has their own independent podcast subscription list.
  // Key format: podcast_subs_<serverAddress>_<userId>
  // Value: JSON array of library item IDs (strings)

  _subKey(userId, serverAddress) {
    const serverConfig = this.vuexStore?.state?.user?.serverConnectionConfig
    const stableId = serverConfig?.id || serverConfig?.remoteAddress || serverAddress || ''
    const addr = stableId.replace(/\/+$/, '').toLowerCase()
    return `podcast_subs_${addr}_${userId}`
  }

  async getUserPodcastSubscriptions(userId, serverAddress) {
    if (!userId || !serverAddress) return null
    try {
      let obj = (await this.preferences.get({ key: this._subKey(userId, serverAddress) })) || {}
      if (!obj.value) {
        const fallbackAddr = (serverAddress || '').replace(/\/+$/, '').toLowerCase()
        const fallbackKey = `podcast_subs_${fallbackAddr}_${userId}`
        if (fallbackKey !== this._subKey(userId, serverAddress)) {
          obj = (await this.preferences.get({ key: fallbackKey })) || {}
        }
      }
      return obj.value ? JSON.parse(obj.value) : null
    } catch (error) {
      console.error('[LocalStorage] Failed to get podcast subscriptions', error)
      return null
    }
  }

  async setUserPodcastSubscriptions(userId, serverAddress, itemIds) {
    if (!userId || !serverAddress) return
    try {
      await this.preferences.set({ key: this._subKey(userId, serverAddress), value: JSON.stringify(itemIds || []) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set podcast subscriptions', error)
    }
  }

  async syncUserSubscriptionsFromServer(userId, serverAddress, user, nativeHttp = null) {
    if (!userId || !serverAddress || !user) return []
    let currentSubs = await this.getUserPodcastSubscriptions(userId, serverAddress)
    const discoveredSubs = new Set(currentSubs || [])

    // 1. Recover subscriptions from user.bookmarks where title === 'cs_subscription'
    if (user.bookmarks && Array.isArray(user.bookmarks)) {
      user.bookmarks.forEach((bm) => {
        if (bm.title === 'cs_subscription' && bm.libraryItemId) {
          discoveredSubs.add(bm.libraryItemId)
        }
      })
    }

    // 2. Recover subscriptions from user.mediaProgress for podcast items
    if (user.mediaProgress && Array.isArray(user.mediaProgress)) {
      user.mediaProgress.forEach((mp) => {
        if (mp.libraryItemId && (mp.episodeId || mp.mediaType === 'podcast')) {
          discoveredSubs.add(mp.libraryItemId)
        }
      })
    }

    const merged = Array.from(discoveredSubs)
    if (merged.length || currentSubs === null) {
      await this.setUserPodcastSubscriptions(userId, serverAddress, merged)
    }
    return merged
  }

  async addUserPodcastSubscription(userId, serverAddress, itemId, nativeHttp = null) {
    if (!userId || !serverAddress || !itemId) return
    const subs = (await this.getUserPodcastSubscriptions(userId, serverAddress)) || []
    if (!subs.includes(itemId)) {
      subs.push(itemId)
      await this.setUserPodcastSubscriptions(userId, serverAddress, subs)
    }
    if (nativeHttp) {
      nativeHttp.post(`/api/me/item/${itemId}/bookmark`, { title: 'cs_subscription', time: 0 }).catch(() => {})
    }
  }

  async removeUserPodcastSubscription(userId, serverAddress, itemId, nativeHttp = null) {
    if (!userId || !serverAddress || !itemId) return
    const subs = (await this.getUserPodcastSubscriptions(userId, serverAddress)) || []
    const filtered = subs.filter((id) => id !== itemId)
    await this.setUserPodcastSubscriptions(userId, serverAddress, filtered)
    if (nativeHttp) {
      nativeHttp.delete(`/api/me/item/${itemId}/bookmark/0`).catch(() => {})
    }
  }

  // ── Per-User Podcast Favorites Management ────────────────────────────
  // Each user on each server has their own ordered list of favorite podcasts.
  // Key format: podcast_favs_<serverAddress>_<userId>
  // Value: JSON array of library item IDs in custom user-specified order

  _favKey(userId, serverAddress) {
    const serverConfig = this.vuexStore?.state?.user?.serverConnectionConfig
    const stableId = serverConfig?.id || serverConfig?.remoteAddress || serverAddress || ''
    const addr = stableId.replace(/\/+$/, '').toLowerCase()
    return `podcast_favs_${addr}_${userId}`
  }

  async getUserPodcastFavorites(userId, serverAddress) {
    if (!userId || !serverAddress) return []
    try {
      let obj = (await this.preferences.get({ key: this._favKey(userId, serverAddress) })) || {}
      if (!obj.value) {
        const fallbackAddr = (serverAddress || '').replace(/\/+$/, '').toLowerCase()
        const fallbackKey = `podcast_favs_${fallbackAddr}_${userId}`
        if (fallbackKey !== this._favKey(userId, serverAddress)) {
          obj = (await this.preferences.get({ key: fallbackKey })) || {}
        }
      }
      return obj.value ? JSON.parse(obj.value) : []
    } catch (error) {
      console.error('[LocalStorage] Failed to get podcast favorites', error)
      return []
    }
  }

  async setUserPodcastFavorites(userId, serverAddress, itemIds) {
    if (!userId || !serverAddress) return
    try {
      await this.preferences.set({ key: this._favKey(userId, serverAddress), value: JSON.stringify(itemIds || []) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set podcast favorites', error)
    }
  }

  async isUserPodcastFavorite(userId, serverAddress, itemId) {
    if (!userId || !serverAddress || !itemId) return false
    const favs = await this.getUserPodcastFavorites(userId, serverAddress)
    return favs.includes(itemId)
  }

  async toggleUserPodcastFavorite(userId, serverAddress, itemId) {
    if (!userId || !serverAddress || !itemId) return false
    const favs = await this.getUserPodcastFavorites(userId, serverAddress)
    const index = favs.indexOf(itemId)
    let isFav = false
    if (index > -1) {
      favs.splice(index, 1)
      isFav = false
    } else {
      favs.push(itemId)
      isFav = true
    }
    await this.setUserPodcastFavorites(userId, serverAddress, favs)
    return isFav
  }

  async addUserPodcastFavorite(userId, serverAddress, itemId) {
    if (!userId || !serverAddress || !itemId) return
    const favs = await this.getUserPodcastFavorites(userId, serverAddress)
    if (!favs.includes(itemId)) {
      favs.push(itemId)
      await this.setUserPodcastFavorites(userId, serverAddress, favs)
    }
  }

  async removeUserPodcastFavorite(userId, serverAddress, itemId) {
    if (!userId || !serverAddress || !itemId) return
    const favs = await this.getUserPodcastFavorites(userId, serverAddress)
    const filtered = favs.filter(id => id !== itemId)
    await this.setUserPodcastFavorites(userId, serverAddress, filtered)
  }

  // ── Default Home Section (Home | Audiobooks | Podcasts) ───────────────
  async setDefaultHomeSection(section) {
    try {
      await this.preferences.set({ key: 'defaultHomeSection', value: section })
    } catch (error) {
      console.error('[LocalStorage] Failed to set default home section', error)
    }
  }

  async getDefaultHomeSection() {
    try {
      const obj = await this.preferences.get({ key: 'defaultHomeSection' }) || {}
      return obj.value || 'home'
    } catch (error) {
      console.error('[LocalStorage] Failed to get default home section', error)
      return 'home'
    }
  }

  // ── Known Podcast Episodes Tracking (for new episode detection) ────────
  async getKnownPodcastEpisodes(podcastId) {
    if (!podcastId) return null
    try {
      const obj = await this.preferences.get({ key: `known_episodes_${podcastId}` }) || {}
      return obj.value ? JSON.parse(obj.value) : null
    } catch (error) {
      console.error('[LocalStorage] Failed to get known podcast episodes', error)
      return null
    }
  }

  async setKnownPodcastEpisodes(podcastId, episodeIds) {
    if (!podcastId) return
    try {
      await this.preferences.set({ key: `known_episodes_${podcastId}`, value: JSON.stringify(episodeIds || []) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set known podcast episodes', error)
    }
  }

  // ── Global Podcast Automation Settings ────────────────────────────────
  async getGlobalPodcastAutomationSettings() {
    try {
      const obj = await this.preferences.get({ key: 'globalPodcastAutomation' }) || {}
      return obj.value ? JSON.parse(obj.value) : {
        autoDownloadNew: false,
        notifyNewEpisodes: true,
        autoAddToQueue: false,
        queuePosition: 'last'
      }
    } catch (error) {
      console.error('[LocalStorage] Failed to get global podcast automation settings', error)
      return {
        autoDownloadNew: false,
        notifyNewEpisodes: true,
        autoAddToQueue: false,
        queuePosition: 'last'
      }
    }
  }

  async setGlobalPodcastAutomationSettings(settings) {
    try {
      await this.preferences.set({ key: 'globalPodcastAutomation', value: JSON.stringify(settings) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set global podcast automation settings', error)
    }
  }

  // ── Hybrid RSS-Only Progress Cross-Device Sync ─────────────────────────
  _rssProgressKey(userId, serverAddress, podcastId) {
    const serverConfig = this.vuexStore?.state?.user?.serverConnectionConfig
    const stableId = serverConfig?.id || serverConfig?.remoteAddress || serverAddress || ''
    const addr = stableId.replace(/\/+$/, '').toLowerCase()
    return `rss_progress_${addr}_${userId}_${podcastId}`
  }

  async getRssProgressMap(userId, serverAddress, podcastId) {
    if (!userId || !serverAddress || !podcastId) return {}
    try {
      const primaryKey = this._rssProgressKey(userId, serverAddress, podcastId)
      let obj = (await this.preferences.get({ key: primaryKey })) || {}
      if (!obj.value) {
        const fallbackAddr = (serverAddress || '').replace(/\/+$/, '').toLowerCase()
        const fallbackKey = `rss_progress_${fallbackAddr}_${userId}_${podcastId}`
        if (fallbackKey !== primaryKey) {
          obj = (await this.preferences.get({ key: fallbackKey })) || {}
        }
      }
      const parsed = obj.value ? JSON.parse(obj.value) : null
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch (error) {
      console.error('[LocalStorage] Failed to get RSS progress map', error)
      return {}
    }
  }

  async setRssProgressMap(userId, serverAddress, podcastId, map) {
    if (!userId || !serverAddress || !podcastId) return
    try {
      await this.preferences.set({
        key: this._rssProgressKey(userId, serverAddress, podcastId),
        value: JSON.stringify(map || {})
      })
    } catch (error) {
      console.error('[LocalStorage] Failed to set RSS progress map', error)
    }
  }

  async saveRssEpisodeProgress(userId, serverAddress, podcastId, rssId, progressData = {}, nativeHttpOrOptions = null, maybeHttpOrOptions = null) {
    if (!userId || !serverAddress || !podcastId || !rssId) return null

    let nativeHttp = null
    let options = {}
    if (nativeHttpOrOptions && typeof nativeHttpOrOptions.post === 'function') {
      nativeHttp = nativeHttpOrOptions
      options = maybeHttpOrOptions && typeof maybeHttpOrOptions === 'object' ? maybeHttpOrOptions : {}
    } else if (maybeHttpOrOptions && typeof maybeHttpOrOptions.post === 'function') {
      options = nativeHttpOrOptions && typeof nativeHttpOrOptions === 'object' ? nativeHttpOrOptions : {}
      nativeHttp = maybeHttpOrOptions
    } else {
      options = nativeHttpOrOptions && typeof nativeHttpOrOptions === 'object' ? nativeHttpOrOptions : {}
    }

    const immediate = Boolean(options.immediate || progressData.immediate)
    const debounceMs = typeof options.debounceMs === 'number' && options.debounceMs >= 0 ? options.debounceMs : 5000

    const currentTime = Number(progressData.currentTime)
    const duration = Number(progressData.duration)
    const lastUpdateMs = progressData.lastUpdate !== undefined && progressData.lastUpdate !== null ? Number(progressData.lastUpdate) : Date.now()

    const incomingEntry = {
      t: Number.isFinite(currentTime) ? Math.max(0, Math.round(currentTime)) : 0,
      d: Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : 0,
      f: progressData.isFinished ? 1 : 0,
      u: Number.isFinite(lastUpdateMs) ? Math.max(0, Math.floor(lastUpdateMs / 1000)) : Math.floor(Date.now() / 1000)
    }

    const localMap = await this.getRssProgressMap(userId, serverAddress, podcastId)
    const existing = localMap[rssId]
    const merged = { ...localMap }
    if (!existing || incomingEntry.u >= (Number(existing.u) || 0)) {
      merged[rssId] = incomingEntry
    }

    await this.setRssProgressMap(userId, serverAddress, podcastId, merged)

    if (nativeHttp && typeof nativeHttp.post === 'function') {
      const timerKey = this._rssProgressKey(userId, serverAddress, podcastId)
      const postSnapshot = async () => {
        if (this.vuexStore?.state?.user && this.vuexStore.state.user.user?.id !== userId) return
        try {
          const latestMap = await this.getRssProgressMap(userId, serverAddress, podcastId)
          const title = encodeRssProgressSnapshot(latestMap)
          await nativeHttp.post(`/api/me/item/${podcastId}/bookmark`, {
            time: RSS_PROGRESS_BOOKMARK_TIME,
            title
          })
        } catch (err) {
          // Non-fatal: local progress remains persisted
        }
      }

      if (this._rssSyncTimers[timerKey]) {
        clearTimeout(this._rssSyncTimers[timerKey])
        delete this._rssSyncTimers[timerKey]
      }

      if (immediate) {
        await postSnapshot()
      } else {
        const timer = setTimeout(() => {
          delete this._rssSyncTimers[timerKey]
          postSnapshot()
        }, debounceMs)
        if (timer && typeof timer.unref === 'function') {
          timer.unref()
        }
        this._rssSyncTimers[timerKey] = timer
      }
    }

    return merged
  }

  async hydrateRssProgressFromBookmarks(userId, serverAddress, user) {
    if (!userId || !serverAddress || !user || !Array.isArray(user.bookmarks)) return []

    const remoteByPodcast = {}
    user.bookmarks.forEach((bm) => {
      if (!bm || !bm.libraryItemId || typeof bm.title !== 'string' || !bm.title.startsWith(RSS_PROGRESS_BOOKMARK_PREFIX)) {
        return
      }
      const decoded = decodeRssProgressSnapshot(bm.title)
      if (!Object.keys(decoded).length) return
      remoteByPodcast[bm.libraryItemId] = mergeRssProgressMaps(remoteByPodcast[bm.libraryItemId], decoded)
    })

    const hydratedEntries = []
    const podcastIds = Object.keys(remoteByPodcast)
    for (let i = 0; i < podcastIds.length; i++) {
      const libraryItemId = podcastIds[i]
      const remoteMap = remoteByPodcast[libraryItemId]
      const localMap = await this.getRssProgressMap(userId, serverAddress, libraryItemId)
      const mergedMap = mergeRssProgressMaps(localMap, remoteMap)
      await this.setRssProgressMap(userId, serverAddress, libraryItemId, mergedMap)

      Object.keys(mergedMap).forEach((rssId) => {
        const entry = mergedMap[rssId]
        const currentTime = Number(entry.t) || 0
        const duration = Number(entry.d) || 0
        const isFinished = Boolean(entry.f)
        const progress = isFinished ? 1 : duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0
        const lastUpdate = (Number(entry.u) || 0) * 1000

        hydratedEntries.push({
          id: `local_stream_${libraryItemId}-${rssId}`,
          localLibraryItemId: '',
          libraryItemId,
          episodeId: rssId,
          currentTime,
          duration,
          progress,
          isFinished,
          lastUpdate
        })
      })
    }

    return hydratedEntries
  }

  // ── In-App Updater Channel Preference ──────────────────────────────────
  async getUpdateChannel(fallback = 'stable') {
    const defaultChannel = fallback === 'beta' ? 'beta' : 'stable'
    try {
      const obj = (await this.preferences.get({ key: 'updateChannel' })) || {}
      if (obj.value === 'beta' || obj.value === 'stable') return obj.value
      return defaultChannel
    } catch (error) {
      console.error('[LocalStorage] Failed to get update channel', error)
      return defaultChannel
    }
  }

  async setUpdateChannel(channel) {
    const normalized = channel === 'beta' ? 'beta' : 'stable'
    try {
      await this.preferences.set({ key: 'updateChannel', value: normalized })
    } catch (error) {
      console.error('[LocalStorage] Failed to set update channel', error)
    }
    return normalized
  }

  async getUseShizukuUpdater() {
    try {
      const obj = (await this.preferences.get({ key: 'useShizukuUpdater' })) || {}
      return obj.value === 'true'
    } catch (error) {
      console.error('[LocalStorage] Failed to get Shizuku updater preference', error)
      return false
    }
  }

  async setUseShizukuUpdater(enabled) {
    const normalized = Boolean(enabled)
    try {
      await this.preferences.set({ key: 'useShizukuUpdater', value: normalized ? 'true' : 'false' })
    } catch (error) {
      console.error('[LocalStorage] Failed to set Shizuku updater preference', error)
    }
    return normalized
  }

  // ── Smart Rewind & Playback Position History ───────────────────────────
  async getSmartRewindEnabled() {
    try {
      const obj = (await this.preferences.get({ key: 'smartRewindEnabled' })) || {}
      return obj.value === undefined || obj.value === null ? true : obj.value === 'true'
    } catch (error) {
      console.error('[LocalStorage] Failed to get smart rewind setting', error)
      return true
    }
  }

  async setSmartRewindEnabled(enabled) {
    const normalized = Boolean(enabled)
    try {
      await this.preferences.set({ key: 'smartRewindEnabled', value: normalized ? 'true' : 'false' })
    } catch (error) {
      console.error('[LocalStorage] Failed to set smart rewind setting', error)
    }
    return normalized
  }

  async getPlaybackPositionHistory(itemKey) {
    if (!itemKey) return []
    try {
      const obj = (await this.preferences.get({ key: `posHistory_${itemKey}` })) || {}
      const parsed = obj.value ? JSON.parse(obj.value) : []
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      console.error('[LocalStorage] Failed to get playback position history', error)
      return []
    }
  }

  async setPlaybackPositionHistory(itemKey, entries) {
    if (!itemKey) return []
    const safeEntries = Array.isArray(entries) ? entries.slice(0, 25) : []
    try {
      await this.preferences.set({ key: `posHistory_${itemKey}`, value: JSON.stringify(safeEntries) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set playback position history', error)
    }
    return safeEntries
  }

  // ── Castro-Style Podcast Episode Inbox ─────────────────────────────────
  _podcastInboxKey(scopeKey) {
    const cleanScope = String(scopeKey || 'default').replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase()
    return `podcastInbox_${cleanScope}`
  }

  async getPodcastInbox(scopeKey = 'default') {
    try {
      const obj = (await this.preferences.get({ key: this._podcastInboxKey(scopeKey) })) || {}
      const parsed = obj.value ? JSON.parse(obj.value) : []
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      console.error('[LocalStorage] Failed to get podcast inbox', error)
      return []
    }
  }

  async setPodcastInbox(scopeKey = 'default', items = []) {
    const safeItems = Array.isArray(items) ? items.slice(0, 100) : []
    try {
      await this.preferences.set({ key: this._podcastInboxKey(scopeKey), value: JSON.stringify(safeItems) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set podcast inbox', error)
    }
    return safeItems
  }

  // ── 5-Band Equalizer & Per-Book Playback Speed ─────────────────────────
  async getEqualizerSettings() {
    try {
      const obj = (await this.preferences.get({ key: 'equalizerSettings' })) || {}
      return obj.value ? JSON.parse(obj.value) : { enabled: false, preset: 'flat', bands: [0, 0, 0, 0, 0] }
    } catch (error) {
      console.error('[LocalStorage] Failed to get equalizer settings', error)
      return { enabled: false, preset: 'flat', bands: [0, 0, 0, 0, 0] }
    }
  }

  async setEqualizerSettings(settings) {
    const safe = {
      enabled: Boolean(settings?.enabled),
      preset: String(settings?.preset || 'flat'),
      bands: Array.isArray(settings?.bands) ? settings.bands.slice(0, 5) : [0, 0, 0, 0, 0]
    }
    try {
      await this.preferences.set({ key: 'equalizerSettings', value: JSON.stringify(safe) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set equalizer settings', error)
    }
    return safe
  }

  async getBookPlaybackSpeed(libraryItemId) {
    if (!libraryItemId) return null
    try {
      const obj = (await this.preferences.get({ key: `bookSpeed_${libraryItemId}` })) || {}
      const n = Number(obj.value)
      return Number.isFinite(n) && n > 0 ? n : null
    } catch (_) {
      return null
    }
  }

  async setBookPlaybackSpeed(libraryItemId, speed) {
    if (!libraryItemId) return null
    try {
      if (speed === null || speed === undefined) {
        await this.preferences.remove({ key: `bookSpeed_${libraryItemId}` })
        return null
      }
      await this.preferences.set({ key: `bookSpeed_${libraryItemId}`, value: String(speed) })
      return Number(speed)
    } catch (_) {
      return null
    }
  }

  // ── Auto-Download Next Book in Series (Wi-Fi) ──────────────────────────
  async getAutoDownloadNextInSeries() {
    try {
      const obj = (await this.preferences.get({ key: 'autoDownloadNextInSeries' })) || {}
      return obj.value === 'true'
    } catch (_) {
      return false
    }
  }

  async setAutoDownloadNextInSeries(enabled) {
    const normalized = Boolean(enabled)
    try {
      await this.preferences.set({ key: 'autoDownloadNextInSeries', value: normalized ? 'true' : 'false' })
    } catch (_) {}
    return normalized
  }

  // ── Native Mono Downmix (Single-Earbud Mode) ───────────────────────────
  async getMonoDownmix() {
    try {
      const obj = (await this.preferences.get({ key: 'monoDownmixEnabled' })) || {}
      return obj.value === 'true'
    } catch (_) {
      return false
    }
  }

  async setMonoDownmix(enabled) {
    const normalized = Boolean(enabled)
    try {
      await this.preferences.set({ key: 'monoDownmixEnabled', value: normalized ? 'true' : 'false' })
    } catch (_) {}
    return normalized
  }

  // ── Dynamic Cover-Art Player Theming ───────────────────────────────────
  async getDynamicCoverTheme() {
    try {
      const obj = (await this.preferences.get({ key: 'dynamicCoverTheme' })) || {}
      return obj.value === 'true'
    } catch (_) {
      return false
    }
  }

  async setDynamicCoverTheme(enabled) {
    const normalized = Boolean(enabled)
    try {
      await this.preferences.set({ key: 'dynamicCoverTheme', value: normalized ? 'true' : 'false' })
    } catch (_) {}
    return normalized
  }

  // ── Per-Book Character & Plot Notes ────────────────────────────────────
  async getBookNotes(libraryItemId) {
    if (!libraryItemId) return { characters: [], plotNotes: [] }
    try {
      const obj = (await this.preferences.get({ key: `bookNotes_${libraryItemId}` })) || {}
      return obj.value ? JSON.parse(obj.value) : { characters: [], plotNotes: [] }
    } catch (_) {
      return { characters: [], plotNotes: [] }
    }
  }

  async setBookNotes(libraryItemId, notes) {
    if (!libraryItemId) return
    try {
      await this.preferences.set({ key: `bookNotes_${libraryItemId}`, value: JSON.stringify(notes || { characters: [], plotNotes: [] }) })
    } catch (_) {}
  }

  // ── Persistent Up Next Playback Queue ──────────────────────────────────
  _playbackQueueKey(scopeKey) {
    const cleanScope = String(scopeKey || 'default').replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase()
    return `playbackQueue_${cleanScope}`
  }

  async getPlaybackQueue(scopeKey = 'default') {
    try {
      const obj = (await this.preferences.get({ key: this._playbackQueueKey(scopeKey) })) || {}
      const parsed = obj.value ? JSON.parse(obj.value) : []
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      console.error('[LocalStorage] Failed to get playback queue', error)
      return []
    }
  }

  async setPlaybackQueue(scopeKey = 'default', items = []) {
    try {
      await this.preferences.set({
        key: this._playbackQueueKey(scopeKey),
        value: JSON.stringify(Array.isArray(items) ? items : [])
      })
    } catch (error) {
      console.error('[LocalStorage] Failed to set playback queue', error)
    }
  }

  // ── Podcast Episode Ad Removal & Auto-Skip Rules ───────────────────────
  async getAdRemovalSettings() {
    const defaults = {
      autoSkipAds: true,
      autoStripOnDownload: false,
      includeIntroOutro: false,
      detectorMode: 'custom',
      endpointUrl: '',
      apiKey: '',
      model: 'gpt-4o-mini'
    }
    try {
      const obj = (await this.preferences.get({ key: 'podcastAdRemovalSettings' })) || {}
      return obj.value ? { ...defaults, ...JSON.parse(obj.value) } : defaults
    } catch (error) {
      console.error('[LocalStorage] Failed to get ad removal settings', error)
      return defaults
    }
  }

  async setAdRemovalSettings(settings = {}) {
    try {
      await this.preferences.set({ key: 'podcastAdRemovalSettings', value: JSON.stringify(settings) })
    } catch (error) {
      console.error('[LocalStorage] Failed to set ad removal settings', error)
    }
  }

  async getEpisodeAdSegments(episodeKey) {
    if (!episodeKey) return []
    try {
      const obj = (await this.preferences.get({ key: `adSegments_${episodeKey}` })) || {}
      const parsed = obj.value ? JSON.parse(obj.value) : []
      return Array.isArray(parsed) ? parsed : []
    } catch (error) {
      return []
    }
  }

  async setEpisodeAdSegments(episodeKey, segments = []) {
    if (!episodeKey) return
    try {
      await this.preferences.set({ key: `adSegments_${episodeKey}`, value: JSON.stringify(Array.isArray(segments) ? segments : []) })
    } catch (error) {
      console.error('[LocalStorage] Failed to save episode ad segments', error)
    }
  }

  async getEpisodeAdsStrippedInfo(episodeKey) {
    if (!episodeKey) return null
    try {
      const obj = (await this.preferences.get({ key: `adsStripped_${episodeKey}` })) || {}
      return obj.value ? JSON.parse(obj.value) : null
    } catch (error) {
      return null
    }
  }

  async setEpisodeAdsStrippedInfo(episodeKey, info) {
    if (!episodeKey) return
    try {
      await this.preferences.set({ key: `adsStripped_${episodeKey}`, value: JSON.stringify(info || null) })
    } catch (error) {
      console.error('[LocalStorage] Failed to save ads stripped metadata', error)
    }
  }
}

export default ({ app, store }, inject) => {
  inject('localStore', new LocalStorage(store))
}
