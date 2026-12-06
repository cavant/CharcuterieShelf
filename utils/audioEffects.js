// 5-band millibel presets (60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz) in mB (-1200..+1200)
const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0],
  voice: [-300, 100, 500, 400, -100],
  bass: [500, 300, 0, -100, -100],
  treble: [-100, 0, 200, 400, 500],
  late_night: [-400, 0, 350, 250, -300]
}

function clampBandLevels(levels) {
  if (!Array.isArray(levels) || !levels.length) return [...EQ_PRESETS.flat]
  const out = []
  for (let i = 0; i < 5; i++) {
    const raw = Number(levels[i] ?? 0)
    const clamped = Number.isFinite(raw) ? Math.max(-1200, Math.min(1200, Math.round(raw))) : 0
    out.push(clamped)
  }
  return out
}

function getPresetBands(presetName) {
  const key = String(presetName || 'flat').toLowerCase()
  return [...(EQ_PRESETS[key] || EQ_PRESETS.flat)]
}

function normalizeBookSpeed(speed) {
  const val = Number(speed)
  if (!Number.isFinite(val) || val <= 0) return null
  return Number(Math.max(0.5, Math.min(3.5, val)).toFixed(2))
}

module.exports = {
  EQ_PRESETS,
  clampBandLevels,
  getPresetBands,
  normalizeBookSpeed
}
