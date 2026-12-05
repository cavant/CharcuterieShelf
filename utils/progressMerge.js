/**
 * Frontend media progress timestamp merge utilities.
 */

/**
 * Selects the progress entry with the highest `lastUpdate` timestamp from candidates.
 * Ignores null/undefined/invalid entries, coerces `lastUpdate` numerically (treating
 * missing/non-finite values as 0), and prefers earlier arguments on ties.
 *
 * @param {...(Object|null|undefined)} candidates
 * @returns {Object|null}
 */
export function pickLatestProgress(...candidates) {
  let best = null
  let bestTs = -Infinity

  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue

    const rawTs = candidate.lastUpdate
    const parsedTs = rawTs !== undefined && rawTs !== null && rawTs !== '' ? Number(rawTs) : 0
    const ts = Number.isFinite(parsedTs) ? parsedTs : 0

    if (best === null || ts > bestTs) {
      best = candidate
      bestTs = ts
    }
  }

  return best
}

export default {
  pickLatestProgress
}
