<template>
  <modals-modal v-model="show" :width="520" max-width="95%">
    <div class="w-full rounded-2xl bg-bg border border-border p-5 shadow-2xl text-fg">
      <div class="flex items-center justify-between pb-3 border-b border-border">
        <div>
          <h3 class="text-base font-bold text-fg leading-tight">Characters &amp; Plot Notes</h3>
          <p class="text-2xs text-fg-muted truncate max-w-[280px]">{{ bookTitle || 'Audiobook' }}</p>
        </div>
        <button
          type="button"
          class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-fg-muted hover:text-fg hover:bg-secondary"
          aria-label="Close book notes"
          @click="show = false"
        >
          <span class="material-symbols text-xl">close</span>
        </button>
      </div>

      <!-- Tabs -->
      <div class="flex gap-2 my-3">
        <button
          type="button"
          class="flex-1 min-h-[38px] rounded-lg text-xs font-bold transition-colors"
          :class="activeTab === 'characters' ? 'bg-accent text-on-accent' : 'bg-secondary text-fg-muted hover:text-fg'"
          @click="activeTab = 'characters'"
        >
          Characters ({{ notes.characters.length }})
        </button>
        <button
          type="button"
          class="flex-1 min-h-[38px] rounded-lg text-xs font-bold transition-colors"
          :class="activeTab === 'plot' ? 'bg-accent text-on-accent' : 'bg-secondary text-fg-muted hover:text-fg'"
          @click="activeTab = 'plot'"
        >
          Plot Notes ({{ notes.plotNotes.length }})
        </button>
      </div>

      <!-- Characters Tab -->
      <div v-if="activeTab === 'characters'" class="space-y-3">
        <div class="bg-primary/30 rounded-xl p-3 border border-border/40 space-y-2">
          <div class="flex gap-2">
            <input
              v-model="newCharName"
              type="text"
              placeholder="Character name"
              class="flex-1 px-3 py-2 rounded-lg bg-bg border border-border text-xs text-fg"
            />
            <input
              v-model="newCharRole"
              type="text"
              placeholder="Role / House"
              class="w-32 px-3 py-2 rounded-lg bg-bg border border-border text-xs text-fg"
            />
          </div>
          <div class="flex gap-2">
            <input
              v-model="newCharNotes"
              type="text"
              placeholder="Quick note..."
              class="flex-1 px-3 py-2 rounded-lg bg-bg border border-border text-xs text-fg"
              @keyup.enter="addCharacter"
            />
            <button
              type="button"
              class="px-3.5 py-2 rounded-lg bg-accent text-on-accent text-xs font-bold"
              @click="addCharacter"
            >
              Add
            </button>
          </div>
        </div>

        <div class="max-h-[42vh] overflow-y-auto space-y-2">
          <p v-if="!notes.characters.length" class="text-xs text-fg-muted text-center py-6">No characters saved for this book yet.</p>
          <div
            v-for="ch in notes.characters"
            :key="ch.id"
            class="rounded-xl bg-primary/40 border border-border/40 p-3 flex items-start justify-between gap-2"
          >
            <div>
              <p class="text-xs font-bold text-fg">
                {{ ch.name }}
                <span v-if="ch.role" class="ml-1.5 px-1.5 py-0.5 rounded bg-secondary text-2xs font-medium text-accent">{{ ch.role }}</span>
              </p>
              <p v-if="ch.notes" class="text-2xs text-fg-muted mt-1">{{ ch.notes }}</p>
            </div>
            <button
              type="button"
              class="p-1.5 rounded-lg text-fg-muted hover:text-error"
              aria-label="Delete character"
              @click="deleteCharacter(ch.id)"
            >
              <span class="material-symbols text-base">delete</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Plot Notes Tab -->
      <div v-else class="space-y-3">
        <div class="bg-primary/30 rounded-xl p-3 border border-border/40 space-y-2">
          <input
            v-model="newPlotTitle"
            type="text"
            placeholder="Chapter or plot thread title"
            class="w-full px-3 py-2 rounded-lg bg-bg border border-border text-xs text-fg"
          />
          <div class="flex gap-2">
            <input
              v-model="newPlotBody"
              type="text"
              placeholder="Plot detail or theory..."
              class="flex-1 px-3 py-2 rounded-lg bg-bg border border-border text-xs text-fg"
              @keyup.enter="addPlotNote"
            />
            <button
              type="button"
              class="px-3.5 py-2 rounded-lg bg-accent text-on-accent text-xs font-bold"
              @click="addPlotNote"
            >
              Add
            </button>
          </div>
        </div>

        <div class="max-h-[42vh] overflow-y-auto space-y-2">
          <p v-if="!notes.plotNotes.length" class="text-xs text-fg-muted text-center py-6">No plot notes saved for this book yet.</p>
          <div
            v-for="note in notes.plotNotes"
            :key="note.id"
            class="rounded-xl bg-primary/40 border border-border/40 p-3 flex items-start justify-between gap-2"
          >
            <div>
              <p class="text-xs font-bold text-fg">{{ note.title }}</p>
              <p v-if="note.body" class="text-2xs text-fg-muted mt-1">{{ note.body }}</p>
            </div>
            <button
              type="button"
              class="p-1.5 rounded-lg text-fg-muted hover:text-error"
              aria-label="Delete plot note"
              @click="deletePlotNote(note.id)"
            >
              <span class="material-symbols text-base">delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </modals-modal>
</template>

<script>
import { normalizeBookNotes, upsertCharacter, removeCharacter, upsertPlotNote, removePlotNote } from '@/utils/bookNotes'

export default {
  name: 'BookNotesModal',
  data() {
    return {
      show: false,
      libraryItemId: null,
      bookTitle: '',
      activeTab: 'characters',
      notes: { characters: [], plotNotes: [] },
      newCharName: '',
      newCharRole: '',
      newCharNotes: '',
      newPlotTitle: '',
      newPlotBody: ''
    }
  },
  methods: {
    async openModal(payload) {
      if (!payload?.libraryItemId) return
      this.libraryItemId = payload.libraryItemId
      this.bookTitle = payload.title || ''
      this.show = true
      const saved = await this.$localStore?.getBookNotes?.(this.libraryItemId)
      this.notes = normalizeBookNotes(saved)
    },
    async persist() {
      if (!this.libraryItemId) return
      await this.$localStore?.setBookNotes?.(this.libraryItemId, this.notes)
    },
    async addCharacter() {
      if (!this.newCharName.trim()) return
      this.notes = upsertCharacter(this.notes, {
        name: this.newCharName,
        role: this.newCharRole,
        notes: this.newCharNotes
      })
      this.newCharName = ''
      this.newCharRole = ''
      this.newCharNotes = ''
      await this.persist()
    },
    async deleteCharacter(id) {
      this.notes = removeCharacter(this.notes, id)
      await this.persist()
    },
    async addPlotNote() {
      if (!this.newPlotTitle.trim() && !this.newPlotBody.trim()) return
      this.notes = upsertPlotNote(this.notes, {
        title: this.newPlotTitle,
        body: this.newPlotBody
      })
      this.newPlotTitle = ''
      this.newPlotBody = ''
      await this.persist()
    },
    async deletePlotNote(id) {
      this.notes = removePlotNote(this.notes, id)
      await this.persist()
    }
  },
  mounted() {
    this.$eventBus.$on('open-book-notes', this.openModal)
  },
  beforeDestroy() {
    this.$eventBus.$off('open-book-notes', this.openModal)
  }
}
</script>
