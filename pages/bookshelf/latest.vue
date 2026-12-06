<template>
  <div class="w-full p-4">
    <div class="flex items-center justify-between mb-2">
      <h1 class="text-xl font-semibold">{{ $strings.HeaderLatestEpisodes }}</h1>
      <button
        type="button"
        class="min-h-[36px] px-2.5 py-1 rounded-lg bg-secondary text-xs font-semibold text-fg flex items-center gap-1"
        @click="$eventBus.$emit('open-podcast-inbox')"
      >
        <span class="material-symbols text-sm text-accent">inbox</span>
        <span>Inbox</span>
      </button>
    </div>

    <!-- Pocket Casts-style Smart Filter Chips -->
    <div class="flex items-center gap-1.5 overflow-x-auto pb-3 mb-2">
      <button
        v-for="chip in smartFilterChips"
        :key="chip.id"
        type="button"
        class="shrink-0 min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold transition-colors"
        :class="activeSmartFilter === chip.id ? 'bg-accent text-on-accent shadow-sm' : 'bg-secondary text-fg-muted hover:text-fg'"
        @click="activeSmartFilter = chip.id"
      >
        {{ chip.label }}
      </button>
    </div>

    <p v-if="!filteredRecentEpisodes.length && !processing" class="text-xs text-fg-muted py-6 text-center">
      No episodes match this filter.
    </p>

    <template v-for="episode in filteredRecentEpisodes">
      <tables-podcast-latest-episode-row :episode="episode" :local-episode="localEpisodeMap[episode.id]" :library-item-id="episode.libraryItemId" :local-library-item-id="localEpisodeMap[episode.id]?.localLibraryItemId" :key="episode.id" @addToPlaylist="addEpisodeToPlaylist" />
    </template>
  </div>
</template>

<script>
import { applySmartFilter } from '@/utils/podcastSmartFilters'

export default {
  data() {
    return {
      processing: false,
      recentEpisodes: [],
      totalEpisodes: 0,
      currentPage: 0,
      localLibraryItems: [],
      loadedLibraryId: null,
      activeSmartFilter: 'all',
      smartFilterChips: [
        { id: 'all', label: 'All' },
        { id: 'unplayed_downloaded', label: 'Unplayed & Downloaded' },
        { id: 'under_30_min', label: 'Under 30 min' },
        { id: 'new_this_week', label: 'New This Week' },
        { id: 'in_progress', label: 'In Progress' }
      ]
    }
  },
  watch: {},
  computed: {
    currentLibraryId() {
      return this.$store.state.libraries.currentLibraryId
    },
    localEpisodes() {
      const episodes = []
      this.localLibraryItems.forEach((li) => {
        if (li.media.episodes?.length) {
          li.media.episodes.map((ep) => {
            ep.localLibraryItemId = li.id
            episodes.push(ep)
          })
        }
      })
      return episodes
    },
    localEpisodeMap() {
      var epmap = {}
      this.localEpisodes.forEach((localEp) => {
        if (localEp.serverEpisodeId) {
          epmap[localEp.serverEpisodeId] = localEp
        }
      })
      return epmap
    },
    filteredRecentEpisodes() {
      if (this.activeSmartFilter === 'all') return this.recentEpisodes
      const enriched = this.recentEpisodes.map((ep) => ({
        ...ep,
        localEpisode: this.localEpisodeMap[ep.id] || null,
        isDownloaded: Boolean(this.localEpisodeMap[ep.id]),
        progress: this.$store.getters['user/getUserMediaProgress'](ep.libraryItemId, ep.id) || ep.progress || null
      }))
      return applySmartFilter(enriched, this.activeSmartFilter)
    }
  },
  methods: {
    async addEpisodeToPlaylist(episode) {
      const libraryItem = await this.$nativeHttp.get(`/api/items/${episode.libraryItemId}`).catch((error) => {
        console.error('Failed to get library item', error)
        this.$toast.error('Failed to get library item')
        return null
      })
      if (!libraryItem) return

      this.$store.commit('globals/setSelectedPlaylistItems', [{ libraryItem, episode }])
      this.$store.commit('globals/setShowPlaylistsAddCreateModal', true)
    },
    async loadRecentEpisodes(page = 0) {
      this.loadedLibraryId = this.currentLibraryId
      this.processing = true
      const episodePayload = await this.$nativeHttp.get(`/api/libraries/${this.currentLibraryId}/recent-episodes?limit=50&page=${page}`).catch((error) => {
        console.error('Failed to get recent episodes', error)
        this.$toast.error('Failed to get recent episodes')
        return null
      })
      this.processing = false
      let episodes = episodePayload?.episodes || []
      const userId = this.$store.state.user.user?.id
      const serverAddress = this.$store.getters['user/getServerAddress']
      if (userId && serverAddress) {
        const subs = (await this.$localStore.getUserPodcastSubscriptions(userId, serverAddress)) || []
        episodes = episodes.filter((ep) => subs.includes(ep.libraryItemId))
      }
      this.recentEpisodes = episodes
      this.totalEpisodes = episodes.length
      this.currentPage = page
    },
    libraryChanged(libraryId) {
      if (libraryId !== this.loadedLibraryId) {
        if (this.$store.getters['libraries/getCurrentLibraryMediaType'] === 'podcast') {
          this.loadRecentEpisodes()
        } else {
          this.$router.replace('/bookshelf')
        }
      }
    },
    async loadLocalPodcastLibraryItems() {
      this.localLibraryItems = await this.$db.getLocalLibraryItems('podcast')
    },
    newLocalLibraryItem(item) {
      if (item.mediaType !== 'podcast') {
        return
      }
      const matchingLocalLibraryItem = this.localLibraryItems.find((lli) => lli.id === item.id)
      if (matchingLocalLibraryItem) {
        matchingLocalLibraryItem.media.episodes = item.media.episodes
      } else {
        this.localLibraryItems.push(item)
      }
    },
    onPodcastSubscriptionChanged() {
      this.loadRecentEpisodes(0)
    }
  },
  mounted() {
    this.loadRecentEpisodes()
    this.loadLocalPodcastLibraryItems()
    this.$eventBus.$on('library-changed', this.libraryChanged)
    this.$eventBus.$on('new-local-library-item', this.newLocalLibraryItem)
    this.$eventBus.$on('podcast-subscription-changed', this.onPodcastSubscriptionChanged)
    this.$eventBus.$on('local-episode-deleted', this.loadLocalPodcastLibraryItems)
  },
  beforeDestroy() {
    this.$eventBus.$off('library-changed', this.libraryChanged)
    this.$eventBus.$off('new-local-library-item', this.newLocalLibraryItem)
    this.$eventBus.$off('podcast-subscription-changed', this.onPodcastSubscriptionChanged)
    this.$eventBus.$off('local-episode-deleted', this.loadLocalPodcastLibraryItems)
  }
}
</script>
