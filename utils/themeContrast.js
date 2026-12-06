/**
 * WCAG 2.1 color contrast & dynamic on-accent foreground utilities.
 */

export function parseRgbTriplet(input) {
  if (!input) return null
  if (Array.isArray(input) && input.length === 3) {
    const nums = input.map((v) => Number(v))
    if (nums.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)) return nums
    return null
  }
  const str = String(input).trim()
  if (str.startsWith('#')) {
    const hex = str.slice(1)
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16)
      ]
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16)
      ]
    }
    return null
  }
  const parts = str.split(/[\s,]+/).filter(Boolean).map((v) => Number(v))
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)) {
    return parts
  }
  return null
}

function linearizeChannel(channel255) {
  const srgb = channel255 / 255
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4)
}

export function relativeLuminance(rgbInput) {
  const rgb = parseRgbTriplet(rgbInput)
  if (!rgb) return 0
  const [r, g, b] = rgb.map(linearizeChannel)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(colorA, colorB) {
  const lumA = relativeLuminance(colorA)
  const lumB = relativeLuminance(colorB)
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Picks '0 0 0' or '255 255 255' (Tailwind RGB triplet) with higher WCAG contrast on the given accent.
 */
export function pickOnAccentColor(accentInput) {
  const rgb = parseRgbTriplet(accentInput)
  if (!rgb) return '0 0 0'
  const contrastBlack = contrastRatio(rgb, [0, 0, 0])
  const contrastWhite = contrastRatio(rgb, [255, 255, 255])
  return contrastBlack >= contrastWhite ? '0 0 0' : '255 255 255'
}

export default {
  parseRgbTriplet,
  relativeLuminance,
  contrastRatio,
  pickOnAccentColor
}
