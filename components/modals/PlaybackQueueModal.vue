<template>
  <modals-modal v-model="show" :width="500" max-width="95%">
    <div class="w-full rounded-2xl bg-bg border border-border p-4 shadow-2xl text-fg">
      <!-- Header -->
      <div class="flex items-center justify-between pb-3 border-b border-border">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-accent/20 flex items-center justify-center text-accent">
            <span class="material-symbols text-xl">queue_music</span>
          </div>
          <div>
            <h3 class="text-base font-bold text-fg leading-tight">Up Next Queue</h3>
            <p class="text-xs text-fg-muted">{{ queue.length }} {{ queue.length === 1 ? 'item' : 'items' }} queued</p>
          </div>
        </div>
        <div class="flex items-center gap-1">
          <button
            v-if="queue.length > 0"
            type="button"
            class="min-h-[44px] px-3 rounded-lg text-xs font-semibold text-error hover:bg-error/10 transition-colors"
            @click="clearAll"
          >
            Clear
          </button>
          <button
            type="button"
            class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-secondary transition-colors"
            aria-label="Close queue"
            @click="show = false"
          >
            <span class="material-symbols text-xl">close</span>
          </button>
        </div>
      </div>

      <!-- Queue List -->
      <div class="py-3 max-h-[60vh] overflow-y-auto">
        <div v-if="!queue.length" class="py-10 text-center">
          <span class="material-symbols text-4xl text-fg-muted/50 mb-2 block">playlist_play</span>
          <p class="text-sm font-semibold text-fg">Your Up Next queue is empty</p>
          <p class="text-xs text-fg-muted mt-1">Use Play Next or Add to Queue on any podcast episode.</p>
        </div>

        <draggable v-else v-model="draggableQueue" handle=".queue-drag-handle" :animation="180" class="space-y-2">
          <div
            v-for="(entry, idx) in draggableQueue"
            :key="entry.key || `${entry.item?.id || idx}-${entry.episode?.id || idx}`"
            class="flex items-center gap-2.5 p-2.5 rounded-xl bg-primary/50 border border-border/40"
          >
            <button
              type="button"
              class="queue-drag-handle min-w-[44px] min-h-[44px] flex items-center justify-center text-fg-muted hover:text-fg cursor-grab"
              aria-label="Reorder queued item"
            >
              <span class="material-symbols text-lg">drag_indicator</span>
            </button>

            <button
              type="button"
              class="flex-1 min-w-0 text-left py-1"
              @click="playEntry(entry, idx)"
            >
              <p class="text-xs font-bold text-fg truncate">
                {{ entry.episode ? entry.episode.title : entry.item?.media?.metadata?.title || 'Untitled' }}
              </p>
              <p class="text-2xs text-fg-muted truncate">
                {{ entry.item?.media?.metadata?.title || 'Podcast' }}
                <span v-if="entry.episode?.duration"> · {{ $elapsedPretty(entry.episode.duration) }}</span>
              </p>
            </button>

            <button
              type="button"
              class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-error hover:bg-error/10 transition-colors"
              aria-label="Remove from queue"
              @click="removeEntry(idx)"
            >
              <span class="material-symbols text-lg">close</span>
            </button>
          </div>
        </draggable>
      </div>
    </div>
  </modals-modal>
</template>

<script>
import draggable from 'vuedraggable'

export default {
  name: 'PlaybackQueueModal',
  components: {
    draggable
  },
  data() {
    return {
      show: false
    }
  },
  computed: {
    queue() {
      return this.$store.getters['globals/getPlaybackQueue'] || []
    },
    queueScopeKey() {
      const cfg = this.$store.state.user?.serverConnectionConfig
      const userId = this.$store.state.user?.user?.id || 'guest'
      return `${cfg?.id || cfg?.address || 'local'}_${userId}`
    },
    draggableQueue: {
      get() {
        return this.queue
      },
      set(val) {
        this.$store.commit('globals/setPlaybackQueue', val)
        this.$localStore?.setPlaybackQueue?.(this.queueScopeKey, val)
      }
    }
  },
  methods: {
    async persistQueue() {
      await this.$localStore?.setPlaybackQueue?.(this.queueScopeKey, this.queue)
    },
    async playEntry(entry, idx) {
      await this.$hapticsImpact()
      this.$store.commit('globals/removeFromQueue', idx)
      await this.persistQueue()
      this.show = false
      if (!entry?.item?.id) return
      const payload = {
        libraryItemId: entry.item.id,
        episodeId: entry.episode?.id || null,
        serverLibraryItemId: entry.item.libraryItemId || entry.item.id,
        serverEpisodeId: entry.episode?.serverEpisodeId || entry.episode?.id || null
      }
      if (entry.episode?.isRssOnly && entry.episode?.enclosure?.url) {
        payload.streamUrl = entry.episode.enclosure.url
        payload.title = entry.episode.title || ''
        payload.author = entry.item?.media?.metadata?.title || ''
        payload.duration = entry.episode.duration || 0
        payload.coverUrl = entry.item?.coverContentUrl || ''
      }
      this.$eventBus.$emit('play-item', payload)
    },
    async removeEntry(idx) {
      await this.$hapticsImpact()
      this.$store.commit('globals/removeFromQueue', idx)
      await this.persistQueue()
    },
    async clearAll() {
      await this.$hapticsImpact()
      this.$store.commit('globals/clearQueue')
      await this.persistQueue()
    }
  },
  mounted() {
    this.$eventBus.$on('open-playback-queue-modal', () => {
      this.show = true
    })
  },
  beforeDestroy() {
    this.$eventBus.$off('open-playback-queue-modal')
  }
}
</script>
