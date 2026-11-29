import { afterAll, beforeAll, describe, expect, it } from 'vitest'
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
import { testDb } from '#/db/test-db.ts'
import { type AdminData, adminData } from './data.ts'
import { DAY, HOUR } from './days.ts'

const now = Date.UTC(2026, 10, 29, 12)
const ago = (ms: number) => new Date(now - ms)

let db: Db
let dispose: () => Promise<void>
let data: AdminData

/** Three accounts a day, 20 days and 40 days old; one group with a claimed and an unclaimed character. */
beforeAll(async () => {
  ;({ db, dispose } = await testDb())
  await db.insert(user).values([
    { id: 'new', name: 'new', email: 'new@example.com', createdAt: ago(DAY) },
    { id: 'mid', name: 'mid', email: 'mid@example.com', createdAt: ago(20 * DAY) },
    { id: 'old', name: 'old', email: 'old@example.com', createdAt: ago(40 * DAY) },
  ])
  const sessionAt = (id: string, userId: string, at: Date) => ({
    id,
    token: id,
    userId,
    expiresAt: new Date(now + DAY),
    createdAt: at,
    updatedAt: at,
  })
  await db
    .insert(session)
    .values([
      sessionAt('s1', 'new', ago(3 * DAY)),
      sessionAt('s2', 'new', ago(2 * HOUR)),
      sessionAt('s3', 'mid', ago(10 * DAY)),
    ])
  await db.insert(character).values([
    { id: 'ash', userId: 'new', name: 'Ash Vale', nameKey: 'ash vale', createdAt: ago(DAY) },
    { id: 'alt', userId: 'new', name: 'Ash Alt', nameKey: 'ash alt', createdAt: ago(HOUR) },
    { id: 'oldie', userId: 'old', name: 'Old Timer', nameKey: 'old timer', createdAt: ago(40 * DAY) },
    { id: 'grim', name: 'Grim Toast', nameKey: 'grim toast', createdAt: ago(2 * DAY) },
  ])
  await db.insert(itemProgress).values([
    { characterId: 'ash', itemId: 'seismic-wand', count: 2 },
    { characterId: 'ash', itemId: 'seismic-singularity', count: 0 },
    { characterId: 'grim', itemId: 'seismic-wand', count: 1 },
  ])
  await db.insert(taskProgress).values([
    { characterId: 'ash', taskId: 'a', completedAt: ago(HOUR) },
    { characterId: 'ash', taskId: 'b', completedAt: ago(HOUR) },
    { characterId: 'oldie', taskId: 'a', completedAt: ago(10 * DAY) },
    { characterId: 'oldie', taskId: 'b', completedAt: ago(60 * DAY) },
  ])
  await db.insert(killCount).values([
    { characterId: 'ash', bossId: 'vorago', kind: 'normal', value: 40 },
    { characterId: 'ash', bossId: 'vorago', kind: 'hard', value: 0 },
  ])
  await db.insert(group).values([
    { id: 'rs', name: 'Reaper Squad', nameKey: 'reaper squad', createdAt: ago(2 * DAY) },
    { id: 'empty', name: 'Alone', nameKey: 'alone', createdAt: ago(DAY) },
  ])
  await db.insert(groupLeader).values([
    { groupId: 'rs', userId: 'new' },
    { groupId: 'rs', userId: 'mid' },
  ])
  await db.insert(groupCharacter).values([
    { groupId: 'rs', characterId: 'ash' },
    { groupId: 'rs', characterId: 'grim' },
  ])
  await db.insert(pendingEdit).values({
    characterId: 'ash',
    target: 'item:seismic-wand',
    edit: { itemId: 'seismic-wand', count: 3 },
    groupId: 'rs',
  })
  data = await adminData(db, now)
})
afterAll(() => dispose())

describe('adminData', () => {
  it('lists accounts newest first with last seen, characters and the groups they lead', () => {
    expect(data.accounts.map((a) => [a.email, a.lastSeen])).toEqual([
      ['new@example.com', now - 2 * HOUR],
      ['mid@example.com', now - 10 * DAY],
      ['old@example.com', null],
    ])
    expect(data.accounts[0].characters.map((c) => [c.name, c.drops, c.tasks, c.groups])).toEqual([
      ['Ash Alt', 0, 0, []],
      ['Ash Vale', 1, 2, ['Reaper Squad']],
    ])
    expect(data.accounts[1]).toMatchObject({ characters: [], leads: [{ name: 'Reaper Squad', size: 2 }] })
  })

  it('lists characters nobody claimed with the groups that track them', () => {
    expect(data.unclaimed).toEqual([
      {
        name: 'Grim Toast',
        slug: 'grim_toast',
        createdAt: now - 2 * DAY,
        drops: 1,
        tasks: 0,
        groups: ['Reaper Squad'],
      },
    ])
  })

  it('sums each group, naming leaders by their first character or else their email', () => {
    expect(data.groups).toEqual([
      { name: 'Alone', slug: 'alone', createdAt: now - DAY, size: 0, unclaimed: 0, waiting: 0, leaders: [] },
      {
        name: 'Reaper Squad',
        slug: 'reaper_squad',
        createdAt: now - 2 * DAY,
        size: 2,
        unclaimed: 1,
        waiting: 1,
        leaders: ['Ash Vale', 'mid@example.com'],
      },
    ])
  })

  it('counts totals over the last 7 and 30 days, and ticks per hour inside the charts', () => {
    expect(data.totals).toEqual({
      accounts: 3,
      newWeek: 1,
      newMonth: 2,
      activeWeek: 1,
      activeMonth: 2,
      characters: 4,
      claimed: 3,
      inGroups: 2,
      groups: 2,
      waiting: 1,
      drops: 2,
      achievements: 4,
      achievementsWeek: 2,
      kills: 1,
    })
    expect(data.ticks).toEqual([
      { at: now - 10 * DAY, n: 1 },
      { at: now - HOUR, n: 2 },
    ])
  })
})
