<template>
  <modals-modal v-model="show" :width="500" max-width="95%" :persistent="isDownloading">
    <div class="w-full rounded-2xl bg-bg border border-border p-5 shadow-2xl text-fg">
      <!-- Modal Header -->
      <div class="flex items-center justify-between pb-3 border-b border-border">
        <div class="flex items-center space-x-3">
          <div class="w-10 h-10 rounded-xl bg-accent/20 flex items-center justify-center text-accent">
            <span class="material-symbols text-2xl">system_update</span>
          </div>
          <div>
            <h3 class="text-base font-bold text-fg leading-tight flex items-center gap-2">
              <span>Update Available</span>
              <span
                class="px-2 py-0.5 rounded-full text-2xs font-bold uppercase"
                :class="releaseChannel === 'beta' ? 'bg-amber-500/20 text-amber-400' : 'bg-accent/20 text-accent'"
              >
                {{ releaseChannel === 'beta' ? 'Beta' : 'Stable' }}
              </span>
            </h3>
            <p class="text-xs text-fg-muted">
              CharcuterieShelf <span class="font-mono text-accent font-semibold">{{ releaseTag }}</span>
            </p>
          </div>
        </div>
        <button
          v-if="!isDownloading"
          type="button"
          class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-secondary transition-colors"
          aria-label="Close update modal"
          @click="show = false"
        >
          <span class="material-symbols text-xl">close</span>
        </button>
      </div>

      <!-- Content -->
      <div class="py-4 space-y-4 max-h-[60vh] overflow-y-auto pr-1">
        <!-- Version comparison card -->
        <div class="bg-primary/40 rounded-xl p-3.5 border border-border/50 space-y-2.5">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-2xs text-fg-muted uppercase font-semibold">Installed Version</p>
              <p class="text-xs font-mono text-fg font-semibold">{{ currentVersion }}</p>
            </div>
            <div class="flex items-center space-x-2 text-accent px-2">
              <span class="material-symbols text-sm">arrow_forward</span>
            </div>
            <div class="text-right">
              <p class="text-2xs text-fg-muted uppercase font-semibold">Latest Release</p>
              <p class="text-xs font-mono text-accent font-bold">{{ releaseTag }}</p>
            </div>
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-border/40 text-2xs">
            <span v-if="hasSha256" class="inline-flex items-center gap-1 text-success font-semibold">
              <span class="material-symbols text-sm">verified_user</span>
              SHA-256 Checksum Verified on Install
            </span>
            <span v-else class="inline-flex items-center gap-1 text-fg-muted">
              <span class="material-symbols text-sm">info</span>
              Checksum unavailable for this release
            </span>
          </div>
        </div>

        <!-- Release Notes / Changelog -->
        <div v-if="releaseNotes" class="bg-primary/30 rounded-xl p-3.5 border border-border/40">
          <div class="flex items-center justify-between mb-2">
            <p class="text-xs font-bold text-fg flex items-center gap-1.5">
              <span class="material-symbols text-sm text-accent">article</span>
              What's New in {{ releaseTag }}
            </p>
            <span v-if="releaseSizeFormatted" class="text-2xs text-fg-muted font-mono">{{ releaseSizeFormatted }}</span>
          </div>
          <div class="text-xs text-fg/80 leading-relaxed max-h-48 overflow-y-auto whitespace-pre-wrap font-sans bg-bg/60 p-3 rounded-lg border border-border/30 select-text">
            {{ releaseNotes }}
          </div>
        </div>

        <!-- Shizuku Installer Option (Work Profile-safe) -->
        <div v-if="!isDownloading && (shizukuStatus.installed || useShizuku)" class="bg-primary/40 rounded-xl p-3.5 border border-border/50 text-xs space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="font-bold text-fg flex items-center gap-1.5">
                <span class="material-symbols text-sm text-accent">admin_panel_settings</span>
                <span>Install via Shizuku</span>
              </p>
              <p class="text-2xs text-fg-muted mt-0.5">
                Bypasses Android Work Profile sideload restrictions without removing your profile.
              </p>
            </div>
            <button
              type="button"
              class="min-h-[36px] px-3 py-1.5 rounded-lg text-2xs font-bold transition-colors"
              :class="useShizuku ? 'bg-accent text-on-accent' : 'bg-secondary text-fg-muted hover:text-fg'"
              @click="toggleShizuku"
            >
              {{ useShizuku ? 'Enabled' : 'Off' }}
            </button>
          </div>
          <div v-if="useShizuku" class="flex items-center justify-between pt-2 border-t border-border/30 text-2xs">
            <span v-if="shizukuStatus.available" class="text-success font-semibold">Shizuku active &amp; authorized</span>
            <span v-else-if="shizukuStatus.running" class="text-amber-400 font-semibold">Shizuku running — permission needed</span>
            <span v-else class="text-amber-400 font-semibold">Shizuku service is not running</span>
            <button
              v-if="shizukuStatus.running && !shizukuStatus.permissionGranted"
              type="button"
              class="px-2.5 py-1 rounded-md bg-amber-500 text-black font-bold hover:brightness-105"
              @click="grantShizukuPermission"
            >
              Grant Permission
            </button>
          </div>
        </div>

        <!-- Unknown Sources Permission Warning (only needed for standard installer) -->
        <div v-if="!useShizuku && !canInstall && !isDownloading" class="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 text-xs">
          <div class="flex items-center space-x-2 text-amber-400 font-bold mb-1">
            <span class="material-symbols text-sm">security</span>
            <span>Install Permission Required</span>
          </div>
          <p class="text-fg-muted text-2xs mb-2 leading-relaxed">
            Android requires permission to install apps from CharcuterieShelf. Please enable "Install unknown apps" in system settings.
          </p>
          <button
            type="button"
            class="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-semibold text-2xs hover:brightness-105 active:scale-95 transition-transform"
            @click="openPermissionSettings"
          >
            Open Permission Settings
          </button>
        </div>

        <!-- Download Progress Area -->
        <div v-if="isDownloading" class="bg-primary/40 rounded-xl p-4 border border-border/50 space-y-2.5">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-fg flex items-center gap-1.5">
              <span class="material-symbols animate-spin text-accent text-sm">progress_activity</span>
              Downloading Update...
            </span>
            <span class="font-mono font-bold text-accent">{{ downloadProgress }}%</span>
          </div>
          <div class="w-full bg-bg rounded-full h-2.5 overflow-hidden border border-border/40">
            <div
              class="bg-accent h-full rounded-full transition-all duration-200"
              :style="{ width: `${downloadProgress}%` }"
            />
          </div>
          <p class="text-2xs text-fg-muted text-center">
            {{ useShizuku ? 'Installing silently via Shizuku once download and SHA-256 verification finish.' : 'The Android package installer will prompt automatically once the download finishes.' }}
          </p>
        </div>

        <!-- Error Message -->
        <div v-if="errorMessage" class="bg-error/10 border border-error/30 rounded-xl p-3 text-xs text-error">
          <div class="flex items-center space-x-1.5 font-bold mb-0.5">
            <span class="material-symbols text-sm">error</span>
            <span>Update Failed</span>
          </div>
          <p class="text-2xs opacity-90">{{ errorMessage }}</p>
        </div>
      </div>

      <!-- Action Buttons -->
      <div class="flex items-center justify-between pt-3 border-t border-border">
        <button
          type="button"
          class="px-3 py-2 rounded-lg bg-secondary text-fg-muted hover:text-fg text-xs font-medium transition-colors"
          :disabled="isDownloading"
          @click="openGitHub"
        >
          View on GitHub
        </button>

        <div class="flex items-center space-x-2">
          <button
            v-if="!isDownloading"
            type="button"
            class="px-3.5 py-2 rounded-lg bg-secondary text-fg text-xs font-semibold hover:bg-bg-hover transition-colors"
            @click="dismissModal"
          >
            Later
          </button>
          <button
            type="button"
            class="min-h-[44px] px-5 py-2 rounded-lg bg-accent text-on-accent text-xs font-bold hover:brightness-105 active:scale-95 transition-all flex items-center gap-1.5 shadow-md"
            :disabled="isDownloading || !hasApk"
            @click="startDownloadAndInstall"
          >
            <span v-if="!isDownloading" class="material-symbols text-sm">download</span>
            <span v-else class="material-symbols animate-spin text-sm">progress_activity</span>
            <span>{{ isDownloading ? 'Downloading...' : (useShizuku ? 'Install via Shizuku' : 'Download & Install') }}</span>
          </button>
        </div>
      </div>
    </div>
  </modals-modal>
</template>

<script>
export default {
  name: 'AppUpdateModal',
  data() {
    return {
      show: false,
      releaseData: null,
      canInstall: true,
      errorMessage: null,
      dismissedTag: null
    }
  },
  computed: {
    currentVersion() {
      return this.$appUpdater?.currentVersion || this.$config.version || '0.14.2-beta'
    },
    latestRelease() {
      return this.releaseData || this.$appUpdater?.latestRelease || null
    },
    releaseTag() {
      return this.latestRelease?.tagName || 'Latest'
    },
    releaseNotes() {
      return this.latestRelease?.body?.trim() || ''
    },
    releaseSizeFormatted() {
      const size = this.latestRelease?.apkSize
      return size && this.$bytesPretty ? this.$bytesPretty(size) : ''
    },
    hasApk() {
      return !!this.latestRelease?.apkUrl
    },
    hasSha256() {
      return !!this.latestRelease?.sha256
    },
    releaseChannel() {
      if (this.latestRelease?.channel) return this.latestRelease.channel
      if (this.latestRelease?.prerelease) return 'beta'
      return this.$appUpdater?.channel || 'stable'
    },
    isDownloading() {
      return this.$appUpdater?.isDownloading || false
    },
    downloadProgress() {
      return this.$appUpdater?.downloadProgress || 0
    },
    useShizuku() {
      return this.$appUpdater?.useShizuku || false
    },
    shizukuStatus() {
      return this.$appUpdater?.shizukuStatus || { installed: false, running: false, permissionGranted: false, available: false }
    }
  },
  watch: {
    show(val) {
      if (val) {
        this.errorMessage = null
        this.checkInstallPermission()
        this.refreshShizukuStatus()
      }
    }
  },
  methods: {
    async refreshShizukuStatus() {
      try {
        if (this.$appUpdater?.getShizukuStatus) {
          await this.$appUpdater.getShizukuStatus()
        }
      } catch (e) {
        console.warn('[AppUpdateModal] Failed to query Shizuku status', e)
      }
    },
    async toggleShizuku() {
      if (!this.$appUpdater?.setUseShizuku) return
      const next = !this.useShizuku
      await this.$appUpdater.setUseShizuku(next)
      if (next) {
        await this.refreshShizukuStatus()
      }
    },
    async grantShizukuPermission() {
      this.errorMessage = null
      try {
        await this.$appUpdater?.requestShizukuPermission()
      } catch (err) {
        this.errorMessage = err?.message || 'Unable to request Shizuku permission'
      }
    },
    async checkInstallPermission() {
      try {
        if (this.$appUpdater?.canRequestPackageInstalls) {
          this.canInstall = await this.$appUpdater.canRequestPackageInstalls()
        }
      } catch (e) {
        this.canInstall = true
      }
    },
    async openPermissionSettings() {
      try {
        await this.$appUpdater?.openInstallPermissionSettings()
      } catch (e) {
        console.error('Failed to open permission settings', e)
      }
    },
    async startDownloadAndInstall() {
      if (!this.hasApk) return
      this.errorMessage = null

      try {
        if (this.useShizuku) {
          const status = await this.$appUpdater.getShizukuStatus()
          if (!status?.running) {
            this.errorMessage = 'Shizuku is not running. Open the Shizuku app and start the service, or turn off Shizuku to use the standard installer.'
            return
          }
          if (!status?.permissionGranted) {
            const grantedStatus = await this.$appUpdater.requestShizukuPermission()
            if (!grantedStatus?.permissionGranted) {
              this.errorMessage = 'Shizuku permission was not granted.'
              return
            }
          }
          await this.$appUpdater.downloadAndInstall(null, { useShizuku: true })
          return
        }

        await this.checkInstallPermission()
        if (!this.canInstall) {
          await this.openPermissionSettings()
          return
        }

        await this.$appUpdater.downloadAndInstall(null, { useShizuku: false })
      } catch (err) {
        console.error('[AppUpdateModal] downloadAndInstall failed:', err)
        this.errorMessage = err?.message || 'Failed to download and install update. Please try again or download directly from GitHub.'
      }
    },
    openGitHub() {
      if (this.$appUpdater?.openReleaseInBrowser) {
        this.$appUpdater.openReleaseInBrowser()
      }
    },
    dismissModal() {
      this.dismissedTag = this.latestRelease?.tagName || this.releaseTag || '__dismissed__'
      this.show = false
    },
    onOpenUpdateModal(release) {
      if (release) this.releaseData = release
      this.show = true
    },
    onUpdateAvailable(release) {
      this.releaseData = release
      const incomingTag = release?.tagName || null
      if (!this.dismissedTag || (incomingTag && this.dismissedTag !== incomingTag)) {
        this.show = true
      }
    }
  },
  mounted() {
    this.$eventBus.$on('open-app-update-modal', this.onOpenUpdateModal)
    this.$eventBus.$on('app-update-available', this.onUpdateAvailable)

    const currentLatestTag = this.$appUpdater?.latestRelease?.tagName || null
    if (this.$appUpdater?.updateAvailable && this.$appUpdater?.latestRelease && (!this.dismissedTag || (currentLatestTag && this.dismissedTag !== currentLatestTag))) {
      this.releaseData = this.$appUpdater.latestRelease
      this.show = true
    }
  },
  beforeDestroy() {
    this.$eventBus.$off('open-app-update-modal', this.onOpenUpdateModal)
    this.$eventBus.$off('app-update-available', this.onUpdateAvailable)
  }
}
</script>
