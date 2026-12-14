import { describe, expect, it } from 'vitest'
import type { Catalogue } from '#/catalogue/schema.ts'
import { expectedKills, reaperTasks } from './reaper.ts'

const item = (id: string) => ({ id, name: id, pet: false, wikiImage: '', image: '', aliases: [] })
const log = (id: string, entries: [string, string][]) => ({
  id,
  name: `${id} log`,
  title: id,
  page: id,
  wikiImage: '',
  image: '',
  aliases: [],
  entries: entries.map(([itemId, rarity]) => ({ itemId, rarity })),
})
const boss = (id: string, logId = id) => ({ id, name: `${id} boss`, logId, page: id, wikiImage: '', image: '' })

const catalogue: Catalogue = {
  items: ['a', 'b', 'c', 'd', 'e'].map(item),
  logs: [
    log('done', [['a', '1/2']]),
    log('dungeon', [['b', '1/50']]),
    log('cape', [['c', 'Always']]),
    log('telos', [['d', 'Varies']]),
    log('mixed', [
      ['e', '1/10'],
      ['d', 'Varies'],
    ]),
  ],
  bosses: [
    boss('done'),
    boss('second', 'dungeon'),
    boss('first', 'dungeon'),
    boss('cape'),
    boss('telos'),
    boss('mixed'),
  ],
  tasks: [],
}

describe('expectedKills', () => {
  it('waits for the last of several drops', () => {
    expect(expectedKills([1 / 50])).toBeCloseTo(50, 3)
    expect(expectedKills([1 / 2, 1 / 2])).toBeCloseTo(8 / 3, 3)
    expect(expectedKills([1])).toBe(1)
  })
})

describe('reaperTasks', () => {
  const { tasks, best } = reaperTasks(catalogue, { items: { a: 1 }, tasks: new Set() })

  it('lists unfinished logs in drop log order, labelled by their only boss or else the log', () => {
    expect(tasks.map((t) => [t.label, t.bossId])).toEqual([
      ['dungeon log', 'second'],
      ['cape boss', 'cape'],
      ['telos boss', 'telos'],
      ['mixed boss', 'mixed'],
    ])
  })

  it('counts Always as one kill and leaves drops with no rate out', () => {
    expect(tasks.map((t) => t.kills && Math.round(t.kills))).toEqual([50, 1, null, 10])
  })

  it('picks the fewest expected kills as best next', () => {
    expect(best?.label).toBe('cape boss')
    const onlyUnrated = reaperTasks(catalogue, { items: { a: 1, b: 1, c: 1, e: 1 }, tasks: new Set() })
    expect(onlyUnrated.best).toBeUndefined()
  })
})
