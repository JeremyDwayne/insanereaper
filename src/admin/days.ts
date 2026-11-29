export const HOUR = 60 * 60 * 1000
export const DAY = 24 * HOUR

/** Days the admin page's activity charts show. */
export const CHART_DAYS = 30

/**
 * Sums counts into the viewer's own days, for the last CHART_DAYS days up to `now`, oldest first. Each point counts
 * `n` at time `at` (epoch ms); points before the first day are left out.
 */
export function perDay(points: { at: number; n: number }[], now: Date): number[] {
  const starts = Array.from({ length: CHART_DAYS }, (_, i) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - (CHART_DAYS - 1 - i)).getTime(),
  )
  const counts = starts.map(() => 0)
  for (const p of points) {
    const i = starts.filter((start) => start <= p.at).length - 1
    if (i >= 0) counts[i] += p.n
  }
  return counts
}
