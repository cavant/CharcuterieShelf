<template>
  <modals-modal v-model="show" :width="520" max-width="95%" :persistent="isStripping">
    <div class="w-full rounded-2xl bg-bg border border-border p-4 shadow-2xl text-fg">
      <!-- Header -->
      <div class="flex items-center justify-between pb-3 border-b border-border">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-9 h-9 rounded-xl bg-accent/20 flex items-center justify-center text-accent shrink-0">
            <span class="material-symbols text-xl">content_cut</span>
          </div>
          <div class="min-w-0">
            <h3 class="text-base font-bold text-fg leading-tight">Remove Episode Ads</h3>
            <p class="text-xs text-fg-muted truncate">{{ episodeTitle }}</p>
          </div>
        </div>
        <button
          v-if="!isStripping"
          type="button"
          class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-secondary transition-colors"
          aria-label="Close ad remover"
          @click="show = false"
        >
          <span class="material-symbols text-xl">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="py-3 space-y-3 max-h-[62vh] overflow-y-auto pr-0.5">
        <div v-if="strippedInfo" class="bg-success/10 border border-success/30 rounded-xl p-3 text-xs text-success flex items-center gap-2">
          <span class="material-symbols text-base">check_circle</span>
          <span>Previously stripped {{ Math.round(strippedInfo.removedSeconds || 0) }}s ({{ formatBytes(strippedInfo.bytesSaved || 0) }} saved).</span>
        </div>

        <!-- Detection toolbar -->
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="min-h-[44px] px-3 py-2 rounded-xl bg-secondary text-fg text-xs font-semibold hover:bg-bg-hover flex items-center gap-1.5"
            :disabled="isDetecting || isStripping"
            @click="runOfflineDetection"
          >
            <span class="material-symbols text-base">auto_fix_high</span>
            <span>Scan Chapters & Notes</span>
          </button>
          <button
            v-if="adSettings.endpointUrl"
            type="button"
            class="min-h-[44px] px-3 py-2 rounded-xl bg-secondary text-fg text-xs font-semibold hover:bg-bg-hover flex items-center gap-1.5"
            :disabled="isDetecting || isStripping"
            @click="runEndpointDetection"
          >
            <span v-if="isDetecting" class="material-symbols animate-spin text-base">progress_activity</span>
            <span v-else class="material-symbols text-base">psychology</span>
            <span>AI / Endpoint Scan</span>
          </button>
        </div>

        <!-- Detected & manual segments list -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <p class="text-xs font-bold text-fg">Ad Segments ({{ selectedSegments.length }} selected)</p>
            <p class="text-xs font-mono text-accent font-semibold">-{{ totalSelectedSeconds }}s saved</p>
          </div>

          <div v-if="!segments.length" class="rounded-xl bg-primary/40 border border-border/40 p-4 text-center text-xs text-fg-muted">
            No ad segments detected automatically yet. Add a custom time range below or configure an optional AI/Podly endpoint in Settings.
          </div>

          <div
            v-for="(seg, idx) in segments"
            :key="`${seg.start}-${seg.end}-${idx}`"
            class="flex items-center gap-2.5 p-2.5 rounded-xl bg-primary/50 border border-border/40"
          >
            <input v-model="seg.selected" type="checkbox" class="w-5 h-5 accent-accent cursor-pointer shrink-0" />
            <div class="flex-1 min-w-0">
              <p class="text-xs font-semibold text-fg truncate">{{ seg.label || 'Ad Break' }}</p>
              <p class="text-2xs font-mono text-fg-muted">
                {{ formatTs(seg.start) }} – {{ formatTs(seg.end) }} ({{ Math.round(seg.end - seg.start) }}s · {{ seg.source || 'manual' }})
              </p>
            </div>
            <button
              type="button"
              class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-error"
              aria-label="Remove segment"
              @click="segments.splice(idx, 1)"
            >
              <span class="material-symbols text-lg">delete</span>
            </button>
          </div>
        </div>

        <!-- Manual range add -->
        <div class="rounded-xl bg-primary/30 border border-border/40 p-3 space-y-2">
          <p class="text-2xs font-semibold uppercase text-fg-muted">Add Manual Cut Range (MM:SS or HH:MM:SS)</p>
          <div class="flex items-center gap-2">
            <input
              v-model="manualStart"
              type="text"
              placeholder="00:00"
              class="w-24 px-2.5 py-2 rounded-lg bg-bg border border-border text-xs font-mono text-fg"
            />
            <span class="text-fg-muted text-xs">to</span>
            <input
              v-model="manualEnd"
              type="text"
              placeholder="01:15"
              class="w-24 px-2.5 py-2 rounded-lg bg-bg border border-border text-xs font-mono text-fg"
            />
            <button
              type="button"
              class="min-h-[44px] px-3 rounded-lg bg-secondary text-fg text-xs font-semibold hover:bg-bg-hover"
              @click="addManualRange"
            >
              + Add
            </button>
          </div>
        </div>

        <div v-if="errorMessage" class="rounded-xl bg-error/10 border border-error/30 p-3 text-xs text-error">
          {{ errorMessage }}
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
        <button
          type="button"
          class="min-h-[44px] px-3.5 py-2 rounded-xl bg-secondary text-fg text-xs font-semibold hover:bg-bg-hover disabled:opacity-50"
          :disabled="isStripping"
          @click="saveAutoSkipOnly"
        >
          Save Auto-Skip Rules
        </button>
        <button
          v-if="canStripLocalFile"
          type="button"
          class="min-h-[44px] px-4 py-2 rounded-xl bg-accent text-on-accent text-xs font-bold hover:brightness-105 active:scale-95 transition-transform flex items-center gap-1.5 disabled:opacity-50"
          :disabled="isStripping || !selectedSegments.length"
          @click="stripFromDownloadedFile"
        >
          <span v-if="isStripping" class="material-symbols animate-spin text-sm">progress_activity</span>
          <span v-else class="material-symbols text-sm">content_cut</span>
          <span>{{ isStripping ? 'Stripping Ads...' : 'Strip from Downloaded File' }}</span>
        </button>
      </div>
    </div>
  </modals-modal>
</template>

<script>
import { AbsAdRemover } from '@/plugins/capacitor'
import {
  detectAdSegmentsFromChapters,
  detectAdSegmentsFromDescription,
  mergeAdSegments,
  parseTimestampToSeconds,
  formatSecondsToTimestamp,
  detectAdSegmentsViaEndpoint
} from '@/utils/podcastAdDetector'

export default {
  name: 'AdRemoverModal',
  data() {
    return {
      show: false,
      payload: null,
      segments: [],
      manualStart: '',
      manualEnd: '',
      isDetecting: false,
      isStripping: false,
      errorMessage: null,
      strippedInfo: null,
      adSettings: {}
    }
  },
  computed: {
    episodeTitle() {
      return this.payload?.episode?.title || 'Podcast Episode'
    },
    episodeKey() {
      const lid = this.payload?.localLibraryItemId || this.payload?.libraryItemId || ''
      const eid = this.payload?.localEpisode?.id || this.payload?.episode?.id || ''
      return lid && eid ? `${lid}_${eid}` : ''
    },
    totalDuration() {
      return Number(this.payload?.localEpisode?.duration || this.payload?.episode?.duration || 0)
    },
    canStripLocalFile() {
      return Boolean(this.payload?.localLibraryItemId && (this.payload?.localEpisode?.id || this.payload?.isLocal))
    },
    selectedSegments() {
      return this.segments.filter((s) => s.selected)
    },
    totalSelectedSeconds() {
      return Math.round(this.selectedSegments.reduce((sum, s) => sum + Math.max(0, s.end - s.start), 0))
    }
  },
  methods: {
    formatTs(sec) {
      return formatSecondsToTimestamp(sec)
    },
    formatBytes(bytes) {
      return this.$bytesPretty ? this.$bytesPretty(bytes) : `${bytes} B`
    },
    async openWithPayload(payload) {
      this.payload = payload
      this.errorMessage = null
      this.manualStart = ''
      this.manualEnd = ''
      this.adSettings = (await this.$localStore?.getAdRemovalSettings?.()) || {}
      this.strippedInfo = this.episodeKey ? await this.$localStore?.getEpisodeAdsStrippedInfo?.(this.episodeKey) : null
      const saved = this.episodeKey ? await this.$localStore?.getEpisodeAdSegments?.(this.episodeKey) : []
      if (saved && saved.length) {
        this.segments = saved.map((s) => ({ ...s, selected: true }))
      } else {
        this.runOfflineDetection()
      }
      this.show = true
    },
    runOfflineDetection() {
      this.errorMessage = null
      const ep = this.payload?.localEpisode || this.payload?.episode || {}
      const chapters = ep.chapters || this.payload?.episode?.chapters || []
      const description = this.payload?.episode?.description || ep.description || ''
      const found = [
        ...detectAdSegmentsFromChapters(chapters),
        ...detectAdSegmentsFromDescription(description, this.totalDuration)
      ]
      try {
        const merged = mergeAdSegments(found, this.totalDuration)
        this.segments = merged.map((s) => ({ ...s, selected: true }))
      } catch (e) {
        this.errorMessage = e.message
      }
    },
    async runEndpointDetection() {
      this.isDetecting = true
      this.errorMessage = null
      try {
        const ep = this.payload?.episode || this.payload?.localEpisode || {}
        const detected = await detectAdSegmentsViaEndpoint(this.adSettings, {
          title: ep.title || '',
          podcastTitle: this.payload?.podcastTitle || '',
          duration: this.totalDuration,
          chapters: ep.chapters || [],
          description: ep.description || ''
        })
        const combined = mergeAdSegments([...this.segments, ...detected], this.totalDuration)
        this.segments = combined.map((s) => ({ ...s, selected: true }))
      } catch (e) {
        this.errorMessage = e.message || 'Endpoint detection failed'
      } finally {
        this.isDetecting = false
      }
    },
    addManualRange() {
      this.errorMessage = null
      const start = parseTimestampToSeconds(this.manualStart)
      const end = parseTimestampToSeconds(this.manualEnd)
      if (start === null || end === null || end <= start) {
        this.errorMessage = 'Enter valid start and end timestamps (e.g. 01:10 to 02:25).'
        return
      }
      try {
        const merged = mergeAdSegments([...this.segments, { start, end, label: 'Manual Ad Cut', source: 'manual' }], this.totalDuration)
        this.segments = merged.map((s) => ({ ...s, selected: true }))
        this.manualStart = ''
        this.manualEnd = ''
      } catch (e) {
        this.errorMessage = e.message
      }
    },
    async saveAutoSkipOnly() {
      if (!this.episodeKey) return
      const chosen = this.selectedSegments.map(({ start, end, label, source }) => ({ start, end, label, source }))
      await this.$localStore?.setEpisodeAdSegments?.(this.episodeKey, chosen)
      this.$toast.success(chosen.length ? `Saved ${chosen.length} auto-skip ad rule(s)` : 'Cleared auto-skip ad rules')
      this.show = false
    },
    async stripFromDownloadedFile() {
      if (!this.canStripLocalFile || !this.selectedSegments.length) return
      this.isStripping = true
      this.errorMessage = null
      try {
        const merged = mergeAdSegments(this.selectedSegments, this.totalDuration)
        const localEpisodeId = this.payload?.localEpisode?.id || this.payload?.episode?.id
        const res = await AbsAdRemover.stripAdSegments({
          localLibraryItemId: this.payload.localLibraryItemId,
          localEpisodeId,
          segments: merged.map((s) => ({ start: s.start, end: s.end }))
        })
        if (this.episodeKey) {
          await this.$localStore?.setEpisodeAdSegments?.(this.episodeKey, [])
          await this.$localStore?.setEpisodeAdsStrippedInfo?.(this.episodeKey, {
            strippedAt: Date.now(),
            removedSeconds: res.removedSeconds || 0,
            bytesSaved: res.bytesSaved || 0,
            format: res.format || ''
          })
        }
        await this.$store.dispatch('globals/loadLocalMediaProgress')
        this.$toast.success(`Removed ${Math.round(res.removedSeconds || 0)}s of ads (${this.formatBytes(res.bytesSaved || 0)} saved)`)
        this.show = false
      } catch (e) {
        this.errorMessage = e?.message || 'Failed to strip ads from downloaded file'
      } finally {
        this.isStripping = false
      }
    }
  },
  mounted() {
    this.$eventBus.$on('open-ad-remover-modal', this.openWithPayload)
  },
  beforeDestroy() {
    this.$eventBus.$off('open-ad-remover-modal', this.openWithPayload)
  }
}
</script>
