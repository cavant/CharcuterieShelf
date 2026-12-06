import Vue from 'vue'
import { AbsAppUpdater } from '@/plugins/capacitor'
import { Browser } from '@capacitor/browser'
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import pkg from '@/package.json'

import { isNewerVersion, parseSha256Sums, selectBestRelease } from '@/utils/semverUtils'

const PAGES_BASE_URL = 'https://cavant.github.io/CharcuterieShelf'
const GITHUB_RELEASES_API = 'https://api.github.com/repos/cavant/CharcuterieShelf/releases?per_page=15'

export default (context, inject) => {
  const { app, $config } = context
  const inferDefaultChannel = (ver) => (String(ver || '').includes('-') ? 'beta' : 'stable')

  const state = Vue.observable({
    currentVersion: $config?.version || app?.$config?.version || pkg.version || '0.14.21-beta',
    channel: inferDefaultChannel($config?.version || app?.$config?.version || pkg.version || '0.14.21-beta'),
    useShizuku: false,
    shizukuStatus: {
      installed: false,
      running: false,
      permissionGranted: false,
      available: false
    },
    isChecking: false,
    lastCheckedAt: 0,
    updateAvailable: false,
    latestRelease: null,
    downloadProgress: 0,
    isDownloading: false,
    downloadError: null
  })

  const getLocalStore = () => app?.$localStore || context.$localStore || Vue.prototype.$localStore

  const syncChannelPreference = async () => {
    try {
      const store = getLocalStore()
      if (store?.getUpdateChannel) {
        state.channel = await store.getUpdateChannel(inferDefaultChannel(state.currentVersion))
      }
      if (store?.getUseShizukuUpdater) {
        state.useShizuku = await store.getUseShizukuUpdater()
      }
    } catch (err) {
      console.warn('[AppUpdater] Failed to read update channel preference', err)
    }
    return state.channel
  }

  const syncNativeVersion = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        const info = await App.getInfo()
        if (info?.version) {
          state.currentVersion = info.version
          if ($config) $config.version = info.version
          if (app?.$config) app.$config.version = info.version
        }
      } catch (err) {
        console.warn('[AppUpdater] Failed to query native version', err)
      }
    }
  }
  syncNativeVersion()
  syncChannelPreference()

  let progressListener = null

  const fetchPagesManifest = async (channel) => {
    const manifestName = channel === 'beta' ? 'latest-beta.json' : 'latest.json'
    const url = `${PAGES_BASE_URL}/${manifestName}`
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      })
      if (!response.ok) return null
      const manifest = await response.json()
      if (!manifest || !manifest.tagName || !manifest.apkUrl) return null
      if (channel === 'stable' && manifest.prerelease) return null
      return {
        tagName: manifest.tagName,
        name: manifest.name || manifest.tagName,
        body: manifest.body || '',
        publishedAt: manifest.publishedAt || null,
        htmlUrl: manifest.htmlUrl || 'https://github.com/cavant/CharcuterieShelf/releases',
        apkUrl: manifest.apkUrl,
        apkName: manifest.apkName || 'CharcuterieShelf-update.apk',
        apkSize: manifest.apkSize || 0,
        sha256: manifest.sha256 || null,
        prerelease: Boolean(manifest.prerelease),
        channel
      }
    } catch (err) {
      console.warn(`[AppUpdater] Pages manifest (${manifestName}) unavailable, falling back to GitHub API:`, err?.message || err)
      return null
    }
  }

  const fetchSha256FromAsset = async (sha256Asset, apkName) => {
    if (!sha256Asset?.browser_download_url || !apkName) return null
    try {
      const res = await fetch(sha256Asset.browser_download_url, { cache: 'no-store' })
      if (!res.ok) return null
      const text = await res.text()
      return parseSha256Sums(text, apkName)
    } catch (err) {
      console.warn('[AppUpdater] Failed to fetch SHA256SUMS.txt:', err?.message || err)
      return null
    }
  }

  const updater = {
    get state() {
      return state
    },
    get currentVersion() {
      return state.currentVersion
    },
    get channel() {
      return state.channel
    },
    get useShizuku() {
      return state.useShizuku
    },
    get shizukuStatus() {
      return state.shizukuStatus
    },
    get updateAvailable() {
      return state.updateAvailable
    },
    get latestRelease() {
      return state.latestRelease
    },
    get isChecking() {
      return state.isChecking
    },
    get lastCheckedAt() {
      return state.lastCheckedAt
    },
    get isDownloading() {
      return state.isDownloading
    },
    get downloadProgress() {
      return state.downloadProgress
    },
    get downloadError() {
      return state.downloadError
    },

    async setChannel(channel) {
      const normalized = channel === 'beta' ? 'beta' : 'stable'
      state.channel = normalized
      const store = getLocalStore()
      if (store?.setUpdateChannel) {
        await store.setUpdateChannel(normalized)
      }
      return normalized
    },

    async setUseShizuku(enabled) {
      const normalized = Boolean(enabled)
      state.useShizuku = normalized
      const store = getLocalStore()
      if (store?.setUseShizukuUpdater) {
        await store.setUseShizukuUpdater(normalized)
      }
      return normalized
    },

    async getShizukuStatus() {
      try {
        if (!Capacitor.isNativePlatform() || !AbsAppUpdater?.getShizukuStatus) {
          return state.shizukuStatus
        }
        const status = await AbsAppUpdater.getShizukuStatus()
        state.shizukuStatus = {
          installed: Boolean(status?.installed),
          running: Boolean(status?.running),
          permissionGranted: Boolean(status?.permissionGranted),
          available: Boolean(status?.available)
        }
        return state.shizukuStatus
      } catch (e) {
        console.warn('[AppUpdater] getShizukuStatus failed', e)
        return state.shizukuStatus
      }
    },

    async requestShizukuPermission() {
      try {
        if (!Capacitor.isNativePlatform() || !AbsAppUpdater?.requestShizukuPermission) {
          return state.shizukuStatus
        }
        const status = await AbsAppUpdater.requestShizukuPermission()
        state.shizukuStatus = {
          installed: Boolean(status?.installed),
          running: Boolean(status?.running),
          permissionGranted: Boolean(status?.permissionGranted),
          available: Boolean(status?.available)
        }
        return state.shizukuStatus
      } catch (e) {
        console.warn('[AppUpdater] requestShizukuPermission failed', e)
        throw e
      }
    },

    async checkForUpdate(isManual = false) {
      if (state.isChecking) return { updateAvailable: state.updateAvailable, latestRelease: state.latestRelease }
      state.isChecking = true
      state.downloadError = null

      try {
        await syncNativeVersion()
        const channel = await syncChannelPreference()
        console.log(`[AppUpdater] Checking for updates (channel=${channel}, current=${state.currentVersion})...`)

        state.lastCheckedAt = Date.now()
        // 1. Primary: GitHub Pages manifest (avoids unauthenticated GitHub API rate limits)
        let candidate = await fetchPagesManifest(channel)
        // If Pages manifest is stale (<= currentVersion), also verify against GitHub Releases API
        if (candidate && !isNewerVersion(state.currentVersion, candidate.tagName)) {
          candidate = null
        }

        // 2. Fallback: GitHub Releases API
        if (!candidate) {
          const response = await fetch(GITHUB_RELEASES_API, {
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'CharcuterieShelf-App'
            }
          })
          if (!response.ok) {
            throw new Error(`GitHub API error: ${response.status} ${response.statusText}`)
          }
          const releases = await response.json()
          const best = selectBestRelease(releases, state.currentVersion, channel)
          if (!best) {
            state.updateAvailable = false
            return { updateAvailable: false }
          }
          const sha256 = await fetchSha256FromAsset(best.sha256Asset, best.apkAsset.name)
          candidate = {
            tagName: best.release.tag_name,
            name: best.release.name || best.release.tag_name,
            body: best.release.body || '',
            publishedAt: best.release.published_at,
            htmlUrl: best.release.html_url,
            apkUrl: best.apkAsset.browser_download_url,
            apkName: best.apkAsset.name,
            apkSize: best.apkAsset.size || 0,
            sha256,
            prerelease: Boolean(best.release.prerelease),
            channel
          }
        }

        const isNewer = isNewerVersion(state.currentVersion, candidate.tagName)
        console.log(`[AppUpdater] Latest (${channel}): ${candidate.tagName} vs Current: ${state.currentVersion} => Is newer: ${isNewer}`)

        if (isNewer && candidate.apkUrl) {
          state.updateAvailable = true
          state.latestRelease = candidate

          const bus = app.$eventBus || Vue.prototype.$eventBus
          bus?.$emit('app-update-available', state.latestRelease)
          return { updateAvailable: true, latestRelease: state.latestRelease }
        }

        state.updateAvailable = false
        return { updateAvailable: false, latestRelease: candidate }
      } catch (e) {
        console.error('[AppUpdater] Failed to check for updates', e)
        state.downloadError = e.message
        return { updateAvailable: false, error: e.message }
      } finally {
        state.isChecking = false
      }
    },

    async canRequestPackageInstalls() {
      try {
        const res = await AbsAppUpdater.canRequestPackageInstalls()
        return res?.canInstall ?? true
      } catch (e) {
        console.warn('[AppUpdater] canRequestPackageInstalls failed', e)
        return true
      }
    },

    async openInstallPermissionSettings() {
      try {
        await AbsAppUpdater.openInstallPermissionSettings()
      } catch (e) {
        console.error('[AppUpdater] Failed to open install permission settings', e)
      }
    },

    async downloadAndInstall(onProgressCallback, options = {}) {
      if (!state.latestRelease?.apkUrl) {
        throw new Error('No APK download URL available')
      }

      const useShizuku = typeof options?.useShizuku === 'boolean' ? options.useShizuku : state.useShizuku

      state.isDownloading = true
      state.downloadProgress = 0
      state.downloadError = null

      try {
        if (progressListener) {
          await progressListener.remove()
          progressListener = null
        }

        progressListener = await AbsAppUpdater.addListener('downloadProgress', (data) => {
          state.downloadProgress = data.progress || 0
          if (onProgressCallback) {
            onProgressCallback(data)
          }
        })

        console.log(`[AppUpdater] Starting download and install of ${state.latestRelease.apkUrl} (useShizuku=${useShizuku})`)
        const result = await AbsAppUpdater.downloadAndInstall({
          url: state.latestRelease.apkUrl,
          expectedSha256: state.latestRelease.sha256 || null,
          fileName: state.latestRelease.apkName || null,
          useShizuku
        })

        console.log('[AppUpdater] downloadAndInstall completed', JSON.stringify(result))
        return result
      } catch (e) {
        console.error('[AppUpdater] Download and install error', e)
        state.downloadError = e.message || 'Failed to download update'
        throw e
      } finally {
        state.isDownloading = false
        if (progressListener) {
          await progressListener.remove()
          progressListener = null
        }
      }
    },

    async openReleaseInBrowser() {
      const url = state.latestRelease?.htmlUrl || 'https://github.com/cavant/CharcuterieShelf/releases/latest'
      await Browser.open({ url })
    }
  }

  inject('appUpdater', updater)
}
