function parseRgbString(rgb) {
  if (!rgb) return null
  const match = String(rgb).match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i)
  if (!match) return null
  return {
    r: Math.max(0, Math.min(255, Number(match[1]))),
    g: Math.max(0, Math.min(255, Number(match[2]))),
    b: Math.max(0, Math.min(255, Number(match[3])))
  }
}

function relativeLuminance({ r, g, b }) {
  const toLinear = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

function buildCoverArtPlayerTheme(rgbString) {
  const parsed = parseRgbString(rgbString)
  if (!parsed) return null

  const lum = relativeLuminance(parsed)
  // Darken backdrop slightly so white controls remain crisp
  const darkR = Math.round(parsed.r * 0.45)
  const darkG = Math.round(parsed.g * 0.45)
  const darkB = Math.round(parsed.b * 0.45)

  return {
    accentRgb: `rgb(${parsed.r}, ${parsed.g}, ${parsed.b})`,
    backdropGradient: `linear-gradient(180deg, rgb(${darkR}, ${darkG}, ${darkB}) 0%, rgb(16, 18, 22) 100%)`,
    onAccentHex: lum > 0.35 ? '#111111' : '#ffffff',
    isLightCover: lum > 0.45
  }
}

module.exports = {
  parseRgbString,
  relativeLuminance,
  buildCoverArtPlayerTheme
}
