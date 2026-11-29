import { describe, expect, it } from 'vitest'
import { CHART_DAYS, perDay } from './days.ts'

describe('perDay', () => {
  it('sums points into local days ending today, leaving out older ones', () => {
    const now = new Date(2026, 10, 29, 15)
    const counts = perDay(
      [
        { at: new Date(2026, 10, 29, 0, 30).getTime(), n: 2 },
        { at: new Date(2026, 10, 28, 23, 30).getTime(), n: 1 },
        { at: new Date(2026, 10, 28, 1).getTime(), n: 4 },
        { at: new Date(2026, 9, 31).getTime(), n: 5 },
        { at: new Date(2026, 9, 30, 23).getTime(), n: 9 },
      ],
      now,
    )
    expect(counts).toHaveLength(CHART_DAYS)
    expect(counts.slice(-2)).toEqual([5, 2])
    expect(counts[0]).toBe(5)
    expect(counts.reduce((a, b) => a + b)).toBe(12)
  })
})
