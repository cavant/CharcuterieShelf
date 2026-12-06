<template>
  <modals-modal v-model="show" :width="600" max-width="100%">
    <div class="w-full min-h-[70vh] rounded-2xl bg-black text-white border border-white/15 p-6 flex flex-col justify-between shadow-2xl select-none">
      <!-- Top Bar -->
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-accent">
          <span class="material-symbols text-2xl">directions_car</span>
          <span class="text-sm font-bold uppercase tracking-wider">Car Mode</span>
        </div>
        <button
          type="button"
          class="min-w-[56px] min-h-[56px] rounded-2xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white active:scale-95 transition-transform"
          aria-label="Exit Car Mode"
          @click="show = false"
        >
          <span class="material-symbols text-3xl">close</span>
        </button>
      </div>

      <!-- Now Playing Title -->
      <div class="my-6 text-center space-y-2 px-2">
        <p class="text-xl sm:text-2xl font-extrabold leading-tight line-clamp-2">
          {{ title }}
        </p>
        <p class="text-sm text-white/70 truncate">
          {{ author }}
        </p>
      </div>

      <!-- Oversized Driving Controls -->
      <div class="space-y-4">
        <div class="grid grid-cols-3 gap-4 items-center">
          <button
            type="button"
            class="h-24 rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
            @click="jumpBackward"
          >
            <span class="material-symbols text-4xl">replay</span>
            <span class="text-xs font-bold">{{ jumpBackwardTime }}s</span>
          </button>

          <button
            type="button"
            class="h-28 rounded-3xl bg-accent text-on-accent flex items-center justify-center shadow-lg active:scale-95 transition-transform"
            @click="togglePlayPause"
          >
            <span class="material-symbols fill text-6xl">{{ isPlaying ? 'pause' : 'play_arrow' }}</span>
          </button>

          <button
            type="button"
            class="h-24 rounded-2xl bg-white/10 hover:bg-white/20 flex flex-col items-center justify-center gap-1 active:scale-95 transition-transform"
            @click="jumpForward"
          >
            <span class="material-symbols text-4xl">forward_media</span>
            <span class="text-xs font-bold">{{ jumpForwardTime }}s</span>
          </button>
        </div>

        <button
          type="button"
          class="w-full h-14 rounded-2xl bg-white/10 hover:bg-white/20 text-sm font-bold flex items-center justify-center gap-2 active:scale-95 transition-transform"
          @click="openQueue"
        >
          <span class="material-symbols text-xl">queue_music</span>
          <span>Up Next Queue</span>
        </button>
      </div>
    </div>
  </modals-modal>
</template>

<script>
import { AbsAudioPlayer } from '@/plugins/capacitor'

export default {
  name: 'CarModeModal',
  data() {
    return {
      show: false
    }
  },
  computed: {
    session() {
      return this.$store.state.currentPlaybackSession || null
    },
    isPlaying() {
      return !!this.$store.state.playerIsPlaying
    },
    title() {
      return this.session?.displayTitle || 'Nothing Playing'
    },
    author() {
      return this.session?.displayAuthor || 'Select an audiobook or podcast to begin'
    },
    jumpForwardTime() {
      return this.$store.getters['getJumpForwardTime'] || 10
    },
    jumpBackwardTime() {
      return this.$store.getters['getJumpBackwardsTime'] || 10
    }
  },
  methods: {
    async togglePlayPause() {
      await this.$hapticsImpact()
      await AbsAudioPlayer.playPause()
    },
    async jumpForward() {
      await this.$hapticsImpact()
      await AbsAudioPlayer.seekForward({ value: this.jumpForwardTime })
    },
    async jumpBackward() {
      await this.$hapticsImpact()
      await AbsAudioPlayer.seekBackward({ value: this.jumpBackwardTime })
    },
    openQueue() {
      this.show = false
      this.$eventBus.$emit('open-playback-queue-modal')
    },
    openModal() {
      this.show = true
    }
  },
  mounted() {
    this.$eventBus.$on('open-car-mode', this.openModal)
  },
  beforeDestroy() {
    this.$eventBus.$off('open-car-mode', this.openModal)
  }
}
</script>
