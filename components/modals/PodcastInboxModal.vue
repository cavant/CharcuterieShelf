<template>
  <modals-modal v-model="show" :width="520" max-width="95%">
    <div class="w-full rounded-2xl bg-bg border border-border p-5 shadow-2xl text-fg">
      <div class="flex items-center justify-between pb-3 border-b border-border">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-accent/20 text-accent flex items-center justify-center">
            <span class="material-symbols text-xl">inbox</span>
          </div>
          <div>
            <h3 class="text-base font-bold text-fg leading-tight">Episode Inbox</h3>
            <p class="text-2xs text-fg-muted">Triage new episodes: Play Next, Queue Last, or Archive</p>
          </div>
        </div>
        <button
          type="button"
          class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-secondary"
          aria-label="Close episode inbox"
          @click="show = false"
        >
          <span class="material-symbols text-xl">close</span>
        </button>
      </div>

      <div class="py-3 max-h-[60vh] overflow-y-auto space-y-2.5">
        <div v-if="!items.length" class="py-10 text-center space-y-2">
          <span class="material-symbols text-4xl text-fg-muted/50">done_all</span>
          <p class="text-sm font-semibold text-fg">Inbox Zero</p>
          <p class="text-xs text-fg-muted">New podcast episodes will appear here for quick triage.</p>
        </div>

        <div
          v-for="ep in items"
          :key="`${ep.libraryItemId}_${ep.episodeId}`"
          class="rounded-xl bg-primary/40 border border-border/50 p-3 space-y-2"
        >
          <div>
            <p class="text-2xs font-semibold text-accent truncate">{{ ep.podcastTitle || 'Podcast' }}</p>
            <p class="text-xs font-bold text-fg leading-snug">{{ ep.title }}</p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-accent text-on-accent text-2xs font-bold flex items-center justify-center gap-1"
              @click="triage(ep, 'playNext')"
            >
              <span class="material-symbols text-sm">queue_play_next</span>
              <span>Play Next</span>
            </button>
            <button
              type="button"
              class="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-secondary text-fg text-2xs font-semibold flex items-center justify-center gap-1"
              @click="triage(ep, 'queueLast')"
            >
              <span class="material-symbols text-sm">add_to_queue</span>
              <span>Queue Last</span>
            </button>
            <button
              type="button"
              class="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-secondary/70 text-fg-muted hover:text-fg text-2xs font-semibold flex items-center justify-center"
              title="Archive"
              @click="triage(ep, 'archive')"
            >
              <span class="material-symbols text-sm">archive</span>
            </button>
          </div>
        </div>
      </div>

      <div v-if="items.length" class="flex items-center justify-between pt-3 border-t border-border">
        <span class="text-2xs text-fg-muted">{{ items.length }} episode(s) in inbox</span>
        <button
          type="button"
          class="px-3 py-1.5 rounded-lg bg-secondary text-fg-muted hover:text-fg text-xs font-semibold"
          @click="archiveAll"
        >
          Archive All
        </button>
      </div>
    </div>
  </modals-modal>
</template>

<script>
import { triageInboxEpisode } from '@/utils/podcastInbox'

export default {
  name: 'PodcastInboxModal',
  data() {
    return {
      show: false,
      items: []
    }
  },
  computed: {
    scopeKey() {
      const cfg = this.$store.state.user?.serverConnectionConfig
      const userId = this.$store.state.user?.user?.id || 'local'
      return `${cfg?.id || cfg?.address || 'local'}_${userId}`
    }
  },
  methods: {
    async loadInbox() {
      if (!this.$localStore?.getPodcastInbox) return
      this.items = await this.$localStore.getPodcastInbox(this.scopeKey)
    },
    async triage(ep, action) {
      await this.$hapticsImpact()
      const currentQueue = (await this.$localStore?.getPlaybackQueue?.(this.scopeKey)) || []
      const { nextInbox, nextQueue } = triageInboxEpisode(this.items, currentQueue, {
        libraryItemId: ep.libraryItemId,
        episodeId: ep.episodeId,
        action
      })
      this.items = nextInbox
      await this.$localStore?.setPodcastInbox?.(this.scopeKey, nextInbox)
      if (action !== 'archive') {
        await this.$localStore?.setPlaybackQueue?.(this.scopeKey, nextQueue)
        this.$store.commit('globals/setPlaybackQueue', nextQueue)
        this.$toast.success(action === 'playNext' ? 'Added to top of Up Next' : 'Added to end of Up Next')
      }
    },
    async archiveAll() {
      await this.$hapticsImpact()
      this.items = []
      await this.$localStore?.setPodcastInbox?.(this.scopeKey, [])
      this.$toast.info('Inbox cleared')
    },
    openModal() {
      this.show = true
      this.loadInbox()
    }
  },
  mounted() {
    this.$eventBus.$on('open-podcast-inbox', this.openModal)
  },
  beforeDestroy() {
    this.$eventBus.$off('open-podcast-inbox', this.openModal)
  }
}
</script>
