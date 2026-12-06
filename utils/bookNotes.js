function makeNoteId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

function normalizeBookNotes(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const characters = Array.isArray(src.characters)
    ? src.characters
        .filter((c) => c && c.name)
        .map((c) => ({
          id: String(c.id || makeNoteId('char')),
          name: String(c.name).trim(),
          role: String(c.role || '').trim(),
          notes: String(c.notes || '').trim(),
          updatedAt: Number(c.updatedAt) || Date.now()
        }))
    : []

  const plotNotes = Array.isArray(src.plotNotes)
    ? src.plotNotes
        .filter((n) => n && (n.title || n.body))
        .map((n) => ({
          id: String(n.id || makeNoteId('plot')),
          title: String(n.title || 'Note').trim(),
          body: String(n.body || '').trim(),
          timestampSec: Number.isFinite(Number(n.timestampSec)) ? Number(n.timestampSec) : null,
          updatedAt: Number(n.updatedAt) || Date.now()
        }))
    : []

  return { characters, plotNotes }
}

function upsertCharacter(rawNotes, entry) {
  const data = normalizeBookNotes(rawNotes)
  const name = String(entry?.name || '').trim()
  if (!name) return data

  const nextEntry = {
    id: String(entry.id || makeNoteId('char')),
    name,
    role: String(entry.role || '').trim(),
    notes: String(entry.notes || '').trim(),
    updatedAt: Date.now()
  }

  const idx = data.characters.findIndex((c) => c.id === nextEntry.id)
  if (idx >= 0) {
    data.characters.splice(idx, 1, nextEntry)
  } else {
    data.characters.unshift(nextEntry)
  }
  return data
}

function removeCharacter(rawNotes, id) {
  const data = normalizeBookNotes(rawNotes)
  data.characters = data.characters.filter((c) => c.id !== String(id))
  return data
}

function upsertPlotNote(rawNotes, entry) {
  const data = normalizeBookNotes(rawNotes)
  const title = String(entry?.title || '').trim()
  const body = String(entry?.body || '').trim()
  if (!title && !body) return data

  const nextEntry = {
    id: String(entry.id || makeNoteId('plot')),
    title: title || 'Plot Note',
    body,
    timestampSec: Number.isFinite(Number(entry.timestampSec)) ? Number(entry.timestampSec) : null,
    updatedAt: Date.now()
  }

  const idx = data.plotNotes.findIndex((n) => n.id === nextEntry.id)
  if (idx >= 0) {
    data.plotNotes.splice(idx, 1, nextEntry)
  } else {
    data.plotNotes.unshift(nextEntry)
  }
  return data
}

function removePlotNote(rawNotes, id) {
  const data = normalizeBookNotes(rawNotes)
  data.plotNotes = data.plotNotes.filter((n) => n.id !== String(id))
  return data
}

module.exports = {
  normalizeBookNotes,
  upsertCharacter,
  removeCharacter,
  upsertPlotNote,
  removePlotNote
}
