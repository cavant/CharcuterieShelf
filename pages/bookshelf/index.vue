<template>
  <div class="w-full h-full min-h-full relative">
    <div v-if="attemptingConnection" class="w-full pt-4 flex items-center justify-center">
      <widgets-loading-spinner />
      <p class="pl-4">{{ $strings.MessageAttemptingServerConnection }}</p>
    </div>
    <div v-if="shelves.length && isLoading" class="w-full pt-4 flex items-center justify-center">
      <widgets-loading-spinner />
      <p class="pl-4">{{ $strings.MessageLoadingServerData }}</p>
    </div>

    <div class="w-full" :class="{ 'py-6': altViewEnabled }">
      <template v-for="(shelf, index) in shelves">
        <bookshelf-shelf :key="shelf._renderKey || `${shelf.id}_${shelf.type}_${index}`" :label="getShelfLabel(shelf)" :entities="shelf.entities" :type="shelf.type" :style="{ zIndex: shelves.length - index }" />
      </template>
    </div>

    <div v-if="!shelves.length && !isLoading" class="absolute top-0 left-0 w-full h-full flex items-center justify-center">
      <div>
        <p class="mb-4 text-center text-xl">
          {{ $strings.MessageBookshelfEmpty }}
        </p>
        <div class="w-full" v-if="!user">
          <div class="flex justify-center items-center mb-3">
            <span class="material-symbols text-error text-lg">cloud_off</span>
            <p class="pl-2 text-error text-sm">{{ $strings.MessageAudiobookshelfServerNotConnected }}</p>
          </div>
        </div>
        <div class="flex justify-center">
          <ui-btn v-if="!user" small @click="$router.push('/connect')" class="w-32">{{ $strings.ButtonConnect }}</ui-btn>
        </div>
      </div>
    </div>
    <div v-else-if="!shelves.length && isLoading && !attemptingConnection" class="absolute top-0 left-0 z-50 w-full h-full flex items-center justify-center">
      <ui-loading-indicator :text="$strings.MessageLoading" />
    </div>
  </div>
</template>

<script>
import {
  filterLocalShelvesForSection,
  shouldSkipServerFetch,
  extractShelvesFromResponse,
  mergeHomeServerShelves,
  isStaleFetch
} from '@/utils/homeShelves'

export default {
  props: {},
  data() {
    return {
      shelves: [],
      isFirstNetworkConnection: true,
      lastServerFetch: 0,
      lastServerFetchLibraryId: null,
      lastLocalFetch: 0,
      localLibraryItems: [],
      isLoading: false,
      fetchGeneration: 0,
      networkReconnectTimer: null
    }
  },
  watch: {
    networkConnected(newVal) {
      // Update shelves when network connect status changes
      console.log(`[categories] Network changed to ${newVal} - fetch categories. ${this.lastServerFetch}/${this.lastLocalFetch}`)

      if (newVal) {
        // Fetch right away the first time network connects
        if (this.isFirstNetworkConnection) {
          this.isFirstNetworkConnection = false
          console.log(`[categories] networkConnected true first network connection. lastServerFetch=${this.lastServerFetch}`)
          this.fetchCategories()
          return
        }

        clearTimeout(this.networkReconnectTimer)
        this.networkReconnectTimer = setTimeout(() => {
          // Using timeout because making this fetch as soon as network gets connected will often fail on Android
          console.log(`[categories] networkConnected true so fetching categories. lastServerFetch=${this.lastServerFetch}`)
          this.fetchCategories()
        }, 4000)
      } else {
        console.log(`[categories] networkConnected false so fetching categories`)
        this.fetchCategories()
      }
    },
    user(newVal, oldVal) {
      if ((newVal && !oldVal) || (!newVal && oldVal)) {
        console.log(`[categories] user changed so fetching categories`)
        this.fetchCategories()
      }
    }
  },
  computed: {
    user() {
      return this.$store.state.user.user
    },
    networkConnected() {
      return this.$store.state.networkConnected
    },
    isIos() {
      return this.$platform === 'ios'
    },
    currentLibrary() {
      return this.$store.getters['libraries/getCurrentLibrary'] || null
    },
    currentLibraryName() {
      return this.$store.getters['libraries/getCurrentLibraryName']
    },
    currentLibraryId() {
      return this.$store.state.libraries.currentLibraryId
    },
    currentLibraryMediaType() {
      return this.$store.getters['libraries/getCurrentLibraryMediaType']
    },
    currentLibraryIsPodcast() {
      return this.currentLibraryMediaType === 'podcast'
    },
    currentSection() {
      return this.$store.getters['libraries/getCurrentSection'] || 'home'
    },
    libraries() {
      return this.$store.state.libraries.libraries || []
    },
    altViewEnabled() {
      return this.$store.getters['getAltViewEnabled']
    },
    localMediaProgress() {
      return this.$store.state.globals.localMediaProgress
    },
    attemptingConnection() {
      return this.$store.state.attemptingConnection
    }
  },
  methods: {
    getShelfLabel(shelf) {
      if (shelf.labelStringKey && this.$strings[shelf.labelStringKey]) return this.$strings[shelf.labelStringKey]
      return shelf.label
    },
    getLocalMediaItemCategories() {
      const localMedia = this.localLibraryItems
      if (!localMedia?.length) return []

      const categories = []
      const books = []
      const podcasts = []
      const booksContinueListening = []
      const podcastEpisodesContinueListening = []
      localMedia.forEach((item) => {
        if (item.mediaType == 'book') {
          item.progress = this.$store.getters['globals/getLocalMediaProgressById'](item.id)
          if (item.progress && !item.progress.isFinished && item.progress.progress > 0) booksContinueListening.push(item)
          books.push(item)
        } else if (item.mediaType == 'podcast') {
          const podcastEpisodeItemCloner = { ...item }
          const episodes = Array.isArray(item.media?.episodes) ? item.media.episodes : []
          item.media.episodes = episodes.map((ep) => {
            ep.progress = this.$store.getters['globals/getLocalMediaProgressById'](item.id, ep.id)
            if (ep.progress && !ep.progress.isFinished && ep.progress.progress > 0) {
              podcastEpisodesContinueListening.push({
                ...podcastEpisodeItemCloner,
                recentEpisode: ep
              })
            }
            return ep
          })
          podcasts.push(item)
        }
      })

      // Local continue listening shelves, only shown offline
      if (booksContinueListening.length) {
        categories.push({
          id: 'local-books-continue',
          label: this.$strings.LabelContinueBooks,
          type: 'book',
          localOnly: true,
          entities: booksContinueListening.sort((a, b) => {
            if (a.progress && b.progress) {
              return b.progress.lastUpdate > a.progress.lastUpdate ? 1 : -1
            }
            return 0
          })
        })
      }
      if (podcastEpisodesContinueListening.length) {
        categories.push({
          id: 'local-episodes-continue',
          label: this.$strings.LabelContinueEpisodes,
          type: 'episode',
          localOnly: true,
          entities: podcastEpisodesContinueListening.sort((a, b) => {
            if (a.recentEpisode.progress && b.recentEpisode.progress) {
              return b.recentEpisode.progress.lastUpdate > a.recentEpisode.progress.lastUpdate ? 1 : -1
            }
            return 0
          })
        })
      }

      // Local books and local podcast shelves
      if (books.length) {
        categories.push({
          id: 'local-books',
          label: this.$strings.LabelLocalBooks,
          type: 'book',
          entities: books.sort((a, b) => {
            if (a.progress && a.progress.isFinished) return 1
            else if (b.progress && b.progress.isFinished) return -1
            else if (a.progress && b.progress) {
              return b.progress.lastUpdate > a.progress.lastUpdate ? 1 : -1
            }
            return 0
          })
        })
      }
      if (podcasts.length) {
        categories.push({
          id: 'local-podcasts',
          label: this.$strings.LabelLocalPodcasts,
          type: 'podcast',
          entities: podcasts
        })
      }

      return categories
    },
    async fetchCategories(options = {}) {
      const force = !!(options && typeof options === 'object' && options.force)
      const targetSection = this.currentSection
      const hasLibraries = Array.isArray(this.libraries) && this.libraries.length > 0
      console.log(`[categories] fetchCategories networkConnected=${this.networkConnected}, lastServerFetch=${this.lastServerFetch}, lastLocalFetch=${this.lastLocalFetch}, section=${targetSection}, hasLibraries=${hasLibraries}, force=${force}`)

      const isConnectedToServerWithInternet = this.user && this.networkConnected
      if (isConnectedToServerWithInternet) {
        const fetchKey = `${this.currentLibraryId}_${targetSection}`
        if (shouldSkipServerFetch({
          lastServerFetch: this.lastServerFetch,
          lastServerFetchKey: this.lastServerFetchLibraryId,
          fetchKey,
          hasLibraries,
          force
        })) {
          console.log(`[categories] fetchCategories server fetch was ${Date.now() - this.lastServerFetch}ms ago so not doing it.`)
          return
        }
        if (hasLibraries) {
          this.lastServerFetchLibraryId = fetchKey
          this.lastServerFetch = Date.now()
          this.lastLocalFetch = 0
        }
      } else {
        if (!force && this.lastLocalFetch && Date.now() - this.lastLocalFetch < 5000) {
          return
        } else {
          this.lastServerFetchLibraryId = null
          this.lastServerFetch = 0
          this.lastLocalFetch = Date.now()
        }
      }

      const requestGen = ++this.fetchGeneration
      this.isLoading = true

      // Set local library items first, filtered strictly to the active section to prevent cross-section flashes
      this.localLibraryItems = await this.$db.getLocalLibraryItems()
      if (isStaleFetch(requestGen, this.fetchGeneration)) return

      const localCategories = this.getLocalMediaItemCategories()
      const sectionLocalCategories = filterLocalShelvesForSection(localCategories, targetSection, { includeLocalOnly: true })
      this.shelves = sectionLocalCategories

      if (isConnectedToServerWithInternet && hasLibraries) {
        let rawCategories = []
        let subs = null
        const serverAddress = this.$store.getters['user/getServerAddress']
        if (this.user?.id && serverAddress) {
          subs = await this.$localStore.getUserPodcastSubscriptions(this.user.id, serverAddress)
          if ((subs === null || !subs.length) && this.user) {
            subs = await this.$localStore.syncUserSubscriptionsFromServer(this.user.id, serverAddress, this.user, this.$nativeHttp)
          }
          if (!subs) subs = []
        }
        if (isStaleFetch(requestGen, this.fetchGeneration) || this.currentSection !== targetSection) return

        if (targetSection === 'home') {
          // Combined Home: fetch personalized data for both books and podcasts
          const bookLib = this.libraries.find(l => l.mediaType === 'book')
          const podcastLib = this.libraries.find(l => l.mediaType === 'podcast')

          const requests = []
          if (bookLib) {
            requests.push(this.$nativeHttp.get(`/api/libraries/${bookLib.id}/personalized?minified=1`, { connectTimeout: 10000 }).catch(() => []))
          }
          if (podcastLib) {
            requests.push(this.$nativeHttp.get(`/api/libraries/${podcastLib.id}/personalized?minified=1&include=rssfeed,numEpisodesIncomplete`, { connectTimeout: 10000 }).catch(() => []))
          }

          const results = await Promise.all(requests)
          rawCategories = mergeHomeServerShelves(results)
        } else if (targetSection === 'podcast') {
          const podcastLib = (this.currentLibraryMediaType === 'podcast' ? this.currentLibrary : null) || this.libraries.find(l => l.mediaType === 'podcast')
          if (podcastLib) {
            const res = await this.$nativeHttp.get(`/api/libraries/${podcastLib.id}/personalized?minified=1&include=rssfeed,numEpisodesIncomplete`, { connectTimeout: 10000 }).catch(() => [])
            rawCategories = extractShelvesFromResponse(res)
          }
        } else {
          const bookLib = (this.currentLibraryMediaType === 'book' ? this.currentLibrary : null) || this.libraries.find(l => l.mediaType === 'book')
          if (bookLib) {
            const res = await this.$nativeHttp.get(`/api/libraries/${bookLib.id}/personalized?minified=1`, { connectTimeout: 10000 }).catch(() => [])
            rawCategories = extractShelvesFromResponse(res)
          }
        }

        if (isStaleFetch(requestGen, this.fetchGeneration) || this.currentSection !== targetSection) return

        if (rawCategories.length) {
          this.shelves = rawCategories.map((cat, idx) => {
            const shelf = {
              ...cat,
              _renderKey: cat._renderKey || `${cat.id || 'shelf'}_${cat.type || 'media'}_${idx}`
            }
            if (shelf.type == 'book' || shelf.type == 'podcast' || shelf.type == 'episode') {
              // Map localLibraryItem to entities
              shelf.entities = (shelf.entities || []).map((entity) => {
                const localLibraryItem = this.localLibraryItems.find((lli) => {
                  return lli.libraryItemId == entity.id
                })
                if (localLibraryItem) {
                  entity.localLibraryItem = localLibraryItem
                }
                return entity
              })

              // Filter by user subscriptions if podcast
              if ((shelf.type === 'podcast' || shelf.type === 'episode') && Array.isArray(subs)) {
                shelf.entities = shelf.entities.filter((entity) => {
                  const podcastId = (shelf.type === 'episode' ? entity.libraryItemId : entity.id) || entity.libraryItemId || entity.id
                  return subs.includes(podcastId)
                })
              }
            }
            return shelf
          }).filter((cat) => cat.entities && cat.entities.length)

          // Append local shelves scoped to the active section
          const localShelves = filterLocalShelvesForSection(localCategories, targetSection, { includeLocalOnly: false })
          this.shelves.push(...localShelves)
        }
      }

      if (!isStaleFetch(requestGen, this.fetchGeneration)) {
        this.isLoading = false
      }
    },
    sectionChanged() {
      this.fetchCategories({ force: true })
    },
    libraryChanged() {
      if (this.currentLibraryId) {
        console.log(`[categories] libraryChanged so fetching categories`)
        this.fetchCategories()
      }
    },
    audiobookAdded(audiobook) {
      if (!this.search) {
        this.fetchCategories()
      }
    },
    audiobookUpdated(audiobook) {
      this.shelves.forEach((shelf) => {
        if (shelf.type === 'books') {
          shelf.entities = shelf.entities.map((ent) => {
            if (ent.id === audiobook.id) {
              return audiobook
            }
            return ent
          })
        } else if (shelf.type === 'series') {
          shelf.entities.forEach((ent) => {
            ent.books = ent.books.map((book) => {
              if (book.id === audiobook.id) return audiobook
              return book
            })
          })
        }
      })
    },
    removeBookFromShelf(audiobook) {
      this.shelves.forEach((shelf) => {
        if (shelf.type === 'books') {
          shelf.entities = shelf.entities.filter((ent) => {
            return ent.id !== audiobook.id
          })
        } else if (shelf.type === 'series') {
          shelf.entities.forEach((ent) => {
            ent.books = ent.books.filter((book) => {
              return book.id !== audiobook.id
            })
          })
        }
      })
    },
    initListeners() {
      this.$eventBus.$on('library-changed', this.libraryChanged)
      this.$eventBus.$on('section-changed', this.sectionChanged)
      this.$eventBus.$on('podcast-subscription-changed', this.sectionChanged)
    },
    removeListeners() {
      this.$eventBus.$off('library-changed', this.libraryChanged)
      this.$eventBus.$off('section-changed', this.sectionChanged)
      this.$eventBus.$off('podcast-subscription-changed', this.sectionChanged)
    }
  },
  async mounted() {
    if (this.$route.query.error) {
      this.$toast.error(this.$route.query.error)
    }

    this.initListeners()
    const savedSection = await this.$localStore.getDefaultHomeSection()
    if (savedSection && savedSection !== this.currentSection) {
      this.$store.commit('libraries/setCurrentSection', savedSection)
    }
    await this.$store.dispatch('globals/loadLocalMediaProgress')
    console.log(`[categories] mounted so fetching categories`)
    this.fetchCategories()
  },
  beforeDestroy() {
    clearTimeout(this.networkReconnectTimer)
    this.removeListeners()
  }
}
</script>
