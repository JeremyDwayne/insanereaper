import { and, count, desc, eq, gt, gte, sql } from 'drizzle-orm'
import { nameSlug } from '#/characters/name.ts'
import type { Db } from '#/db/client.ts'
import {
  character,
  group,
  groupCharacter,
  groupLeader,
  itemProgress,
  killCount,
  pendingEdit,
  session,
  taskProgress,
  user,
} from '#/db/schema.ts'

export const HOUR = 60 * 60 * 1000
export const DAY = 24 * HOUR

/** Days the activity charts show. */
export const CHART_DAYS = 30

/**
 * Everything the admin page shows, as of `now`: accounts newest first with their characters and the groups they
 * lead, characters nobody claimed, groups, totals, and achievement ticks per hour so the browser can chart them by
 * its own days. Times are epoch ms. Last seen is the account's latest session update, which better-auth makes at
 * most once a day while the account is in use.
 */
export async function adminData(db: Db, now: number) {
  const week = new Date(now - 7 * DAY)
  // One day more than the charts show, so every local day is whole.
  const chartStart = new Date(now - (CHART_DAYS + 1) * DAY)
  const hourOf = sql<number>`${taskProgress.completedAt} / ${HOUR}`
  const [accounts, characters, memberships, groups, leaders, waiting, kills, ticksWeek, ticks] = await Promise.all([
    db
      .select({
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
        lastSeen: sql<number | null>`max(${session.updatedAt})`,
      })
      .from(user)
      .leftJoin(session, eq(session.userId, user.id))
      .groupBy(user.id)
      .orderBy(desc(user.createdAt)),
    db
      .select({
        id: character.id,
        userId: character.userId,
        name: character.name,
        createdAt: character.createdAt,
        drops: db.$count(itemProgress, and(eq(itemProgress.characterId, character.id), gt(itemProgress.count, 0))),
        tasks: db.$count(taskProgress, eq(taskProgress.characterId, character.id)),
      })
      .from(character)
      .orderBy(desc(character.createdAt)),
    // In group name order, so each character lists its groups alphabetically.
    db
      .select({ groupId: groupCharacter.groupId, characterId: groupCharacter.characterId })
      .from(groupCharacter)
      .innerJoin(group, eq(group.id, groupCharacter.groupId))
      .orderBy(group.nameKey),
    db.select({ id: group.id, name: group.name, createdAt: group.createdAt }).from(group).orderBy(group.nameKey),
    db.select().from(groupLeader),
    db.select({ groupId: pendingEdit.groupId, n: count() }).from(pendingEdit).groupBy(pendingEdit.groupId),
    db.$count(killCount, gt(killCount.value, 0)),
    db.$count(taskProgress, gte(taskProgress.completedAt, week)),
    db
      .select({ hour: hourOf, n: count() })
      .from(taskProgress)
      .where(gte(taskProgress.completedAt, chartStart))
      .groupBy(hourOf)
      .orderBy(hourOf),
  ])

  const owner = new Map(characters.map((c) => [c.id, c.userId]))
  const groupName = new Map(groups.map((g) => [g.id, g.name]))
  const groupsOf = new Map<string, string[]>()
  const members = new Map<string, { size: number; unclaimed: number }>()
  for (const m of memberships) {
    groupsOf.set(m.characterId, [...(groupsOf.get(m.characterId) ?? []), groupName.get(m.groupId) ?? ''])
    const sum = members.get(m.groupId) ?? { size: 0, unclaimed: 0 }
    members.set(m.groupId, { size: sum.size + 1, unclaimed: sum.unclaimed + (owner.get(m.characterId) ? 0 : 1) })
  }

  const rows = characters.map((c) => ({
    name: c.name,
    slug: nameSlug(c.name),
    createdAt: c.createdAt.getTime(),
    drops: c.drops,
    tasks: c.tasks,
    groups: groupsOf.get(c.id) ?? [],
  }))
  const byOwner = new Map<string, typeof rows>()
  characters.forEach((c, i) => {
    if (c.userId) byOwner.set(c.userId, [...(byOwner.get(c.userId) ?? []), rows[i]])
  })

  const email = new Map(accounts.map((a) => [a.id, a.email]))
  const groupRows = new Map(
    groups.map((g) => [
      g.id,
      {
        name: g.name,
        slug: nameSlug(g.name),
        createdAt: g.createdAt.getTime(),
        ...(members.get(g.id) ?? { size: 0, unclaimed: 0 }),
        waiting: waiting.find((w) => w.groupId === g.id)?.n ?? 0,
        leaders: [] as string[],
      },
    ]),
  )
  const led = new Map<string, { name: string; slug: string; size: number }[]>()
  for (const l of leaders) {
    const g = groupRows.get(l.groupId)
    if (!g) continue
    // A leader shows as their first character, or their email when they have none.
    g.leaders.push(byOwner.get(l.userId)?.at(-1)?.name ?? email.get(l.userId) ?? '')
    led.set(l.userId, [...(led.get(l.userId) ?? []), { name: g.name, slug: g.slug, size: g.size }])
  }

  const since = (t: number | null, days: number) => t !== null && t >= now - days * DAY
  const list = accounts.map((a) => ({
    email: a.email,
    createdAt: a.createdAt.getTime(),
    lastSeen: a.lastSeen,
    characters: byOwner.get(a.id) ?? [],
    leads: led.get(a.id) ?? [],
  }))
  return {
    totals: {
      accounts: list.length,
      newWeek: list.filter((a) => since(a.createdAt, 7)).length,
      newMonth: list.filter((a) => since(a.createdAt, 30)).length,
      activeWeek: list.filter((a) => since(a.lastSeen, 7)).length,
      activeMonth: list.filter((a) => since(a.lastSeen, 30)).length,
      characters: characters.length,
      claimed: characters.filter((c) => c.userId).length,
      inGroups: groupsOf.size,
      groups: groups.length,
      waiting: waiting.reduce((sum, w) => sum + w.n, 0),
      drops: rows.reduce((sum, c) => sum + c.drops, 0),
      achievements: rows.reduce((sum, c) => sum + c.tasks, 0),
      achievementsWeek: ticksWeek,
      kills,
    },
    accounts: list,
    unclaimed: rows.filter((_, i) => !characters[i].userId),
    groups: [...groupRows.values()].map((g) => ({ ...g, leaders: g.leaders.sort((a, b) => a.localeCompare(b)) })),
    ticks: ticks.map((t) => ({ at: t.hour * HOUR, n: t.n })),
  }
}

export type AdminData = Awaited<ReturnType<typeof adminData>>
