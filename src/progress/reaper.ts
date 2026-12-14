import type { Catalogue, Log } from '#/catalogue/schema.ts'
import { dropRate } from './kills.ts'
import { obtained, type Progress } from './summary.ts'

/** A log with drops still missing, as the Reaper task dialog lists it. */
export type ReaperTask = {
  log: Log
  /** The log's only boss's name, or the log's name when bosses share it. */
  label: string
  /** The log's first boss in game order, whose profile row opens the log. */
  bossId: string
  missing: Log['entries']
  /** Expected kills to get every missing drop that has a rate, or null when none has one. */
  kills: number | null
}

/**
 * Expected kills until every drop has dropped at least once, for independent drops with these chances per kill:
 * the sum over kills so far of the chance that a drop is still missing. Chances of 0 are skipped.
 */
export function expectedKills(rates: number[]): number {
  const chances = rates.filter((p) => p > 0)
  const notYet = chances.map(() => 1)
  let kills = 0
  for (;;) {
    let allIn = 1
    for (const left of notYet) allIn *= 1 - left
    if (1 - allIn < 1e-6) return kills
    kills += 1 - allIn
    for (let i = 0; i < chances.length; i++) notYet[i] *= 1 - chances[i]
  }
}

/** Unfinished logs in drop log order, and the one with the fewest expected kills, if any has an estimate. */
export function reaperTasks(catalogue: Catalogue, progress: Progress) {
  const tasks = catalogue.logs.flatMap((log): ReaperTask[] => {
    const missing = log.entries.filter((e) => !obtained(progress, e.itemId))
    const bosses = catalogue.bosses.filter((b) => b.logId === log.id)
    if (missing.length === 0 || !bosses[0]) return []
    const rates = missing.flatMap((e) => (e.rarity === 'Always' ? 1 : (dropRate(e.rarity) ?? [])))
    const label = bosses.length === 1 ? bosses[0].name : log.name
    return [{ log, label, bossId: bosses[0].id, missing, kills: rates.length ? expectedKills(rates) : null }]
  })
  const best = tasks.reduce<ReaperTask | undefined>(
    (b, t) => (t.kills !== null && (b?.kills == null || t.kills < b.kills) ? t : b),
    undefined,
  )
  return { tasks, best }
}
