import { registerPlugin, WebPlugin } from '@capacitor/core'

class AbsPodcastSyncWeb extends WebPlugin {
  async saveSyncConfig() {
    return { success: true }
  }
  async scheduleSync() {
    return { scheduled: false }
  }
  async cancelSync() {
    return { cancelled: true }
  }
  async syncNow() {
    return { enqueued: false }
  }
}

const AbsPodcastSync = registerPlugin('AbsPodcastSync', {
  web: () => new AbsPodcastSyncWeb()
})

export { AbsPodcastSync }
