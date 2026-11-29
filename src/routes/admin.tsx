import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import type { AdminData } from '#/admin/data.ts'
import { perDay } from '#/admin/days.ts'
import { catalogue } from '#/catalogue/index.ts'
import { Header } from '#/components/Header.tsx'
import { ClockIcon, LeaderIcon, UnclaimedIcon } from '#/components/icons.tsx'
import { Meter } from '#/components/Meter.tsx'
import { getAdmin } from '#/server/admin.ts'
import { counted, list } from '#/text.ts'

export const Route = createFileRoute('/admin')({
  // The lists render in the browser, so a long one never runs into the Worker's CPU limit.
  ssr: 'data-only',
  loader: async () => {
    const data = await getAdmin()
    if (!data) throw notFound()
    return data
  },
  head: () => ({ meta: [{ title: 'Admin, Insane Reaper' }, { name: 'robots', content: 'noindex' }] }),
  component: Admin,
  notFoundComponent: () => (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="font-extrabold text-2xl">Nothing here</h1>
      <Link to="/">Go to the home page</Link>
    </main>
  ),
})

type Account = AdminData['accounts'][number]
type Character = Account['characters'][number]

const dayFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const yearFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** "Nov 25", with the year when it is not this year. */
const date = (t: number) => (new Date(t).getFullYear() === new Date().getFullYear() ? dayFormat : yearFormat).format(t)

/** "Today", "Yesterday", or the date. */
function day(t: number) {
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (t >= today.getTime()) return 'Today'
  return t >= new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime() ? 'Yesterday' : date(t)
}

const has = (q: string, ...texts: string[]) => texts.some((t) => t.toLowerCase().includes(q))

const ACCOUNT = 'grid grid-cols-[36px_minmax(0,1.3fr)_90px_100px_minmax(0,1fr)] items-center gap-3 px-2'

/** Mock C: accounts with their characters nested under each, characters nobody claimed, groups, and totals beside. */
function Admin() {
  const data = Route.useLoaderData()
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const q = filter.trim().toLowerCase()
  const accounts = data.accounts.filter(
    (a) =>
      has(q, a.email) || a.characters.some((c) => has(q, c.name, ...c.groups)) || a.leads.some((g) => has(q, g.name)),
  )
  const unclaimed = data.unclaimed.filter((c) => has(q, c.name, ...c.groups))
  const groups = data.groups.filter((g) => has(q, g.name, ...g.leaders))
  const allOpen = accounts.length > 0 && accounts.every((a) => open.has(a.email))
  const toggle = (email: string) =>
    setOpen((was) => {
      const next = new Set(was)
      if (!next.delete(email)) next.add(email)
      return next
    })

  return (
    <>
      <Header signedIn />
      <main className="mx-auto flex max-w-[1240px] flex-wrap items-start gap-8 px-4 py-6 sm:px-8">
        <Totals data={data} />
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-7">
          <div className="flex flex-wrap items-center gap-3 pt-1.5">
            <label htmlFor="admin-filter" className="font-semibold">
              Filter
            </label>
            <input
              id="admin-filter"
              type="search"
              placeholder="Email, character or group"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="max-w-[420px] flex-[1_1_260px] rounded border border-line2 bg-surface px-2.5 py-2"
            />
            <span className="flex-auto" />
            <button
              type="button"
              className="min-h-10 cursor-pointer rounded border border-line2 bg-transparent px-3.5 font-semibold"
              onClick={() => setOpen(allOpen ? new Set() : new Set(accounts.map((a) => a.email)))}
            >
              {allOpen ? 'Close all' : 'Open all'}
            </button>
          </div>

          <section className="flex flex-col">
            <h2 className="mt-0 mb-2 font-bold text-base">
              Accounts <span className="font-normal text-muted">{data.accounts.length}, newest first</span>
            </h2>
            <div className="overflow-x-auto">
              <div className="flex min-w-[720px] flex-col">
                <div className={`${ACCOUNT} pb-1.5 text-muted text-xs`}>
                  <span />
                  <span>Email</span>
                  <span>Signed up</span>
                  <span>Last seen</span>
                  <span>Has</span>
                </div>
                {accounts.map((a) => (
                  <AccountRow key={a.email} a={a} open={open.has(a.email)} toggle={() => toggle(a.email)} />
                ))}
              </div>
            </div>
          </section>

          <section className="flex flex-col">
            <h2 className="mt-0 mb-2 font-bold text-base">
              Not claimed <span className="font-normal text-muted">{counted(data.unclaimed.length, 'character')}</span>
            </h2>
            {unclaimed.map((c) => (
              <div
                key={c.slug}
                className="grid min-h-10 grid-cols-[24px_minmax(0,1fr)_90px_minmax(0,1fr)] items-center gap-3 border-line border-t px-2"
              >
                <UnclaimedIcon className="text-muted" />
                <CharacterLink c={c} />
                <span className="tabular-nums">{date(c.createdAt)}</span>
                <span className="text-muted">{c.groups.length > 0 && `In ${list(c.groups)}`}</span>
              </div>
            ))}
          </section>

          <section className="flex flex-col">
            <h2 className="mt-0 mb-2 font-bold text-base">
              Groups <span className="font-normal text-muted">{data.groups.length}</span>
            </h2>
            <div className="overflow-x-auto">
              <div className="flex min-w-[640px] flex-col">
                {groups.map((g) => (
                  <div
                    key={g.slug}
                    className="grid min-h-10 grid-cols-[minmax(0,1fr)_90px_minmax(0,1.2fr)_minmax(0,1fr)_110px] items-center gap-3 border-line border-t px-2"
                  >
                    <Link
                      to="/groups/$group"
                      params={{ group: g.slug }}
                      className="truncate font-semibold text-text no-underline"
                    >
                      {g.name}
                    </Link>
                    <span className="tabular-nums">{date(g.createdAt)}</span>
                    <span>
                      <strong>{g.size}</strong>{' '}
                      <span className="text-muted">
                        {g.size === 1 ? 'character' : 'characters'}, {g.unclaimed} not claimed
                      </span>
                    </span>
                    <span className="truncate text-muted">{list(g.leaders)}</span>
                    {g.waiting > 0 ? (
                      <span className="flex items-center gap-2">
                        <ClockIcon className="flex-none text-gold-text" />
                        {g.waiting} waiting
                      </span>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>
    </>
  )
}

/** Totals in groups, then signups and achievement ticks per day. */
function Totals({ data }: { data: AdminData }) {
  const t = data.totals
  const sections: [string, [string, number][]][] = [
    [
      'Accounts',
      [
        ['All', t.accounts],
        ['New this week', t.newWeek],
        ['New in 30 days', t.newMonth],
        ['Active this week', t.activeWeek],
        ['Active in 30 days', t.activeMonth],
      ],
    ],
    [
      'Characters',
      [
        ['All', t.characters],
        ['Claimed', t.claimed],
        ['Only in groups', t.characters - t.claimed],
      ],
    ],
    [
      'Groups',
      [
        ['All', t.groups],
        ['Characters in groups', t.inGroups],
        ['Edits waiting', t.waiting],
      ],
    ],
    [
      'Ticked',
      [
        ['Drops', t.drops],
        ['Achievements', t.achievements],
        ['Achievements this week', t.achievementsWeek],
        ['Kill counts', t.kills],
      ],
    ],
  ]
  const now = new Date()
  return (
    <aside className="flex flex-[1_1_260px] flex-col gap-5 sm:max-w-[300px]">
      <h1 className="m-0 font-extrabold text-[34px]">Admin</h1>
      {sections.map(([title, rows]) => (
        <section key={title} className="flex flex-col">
          <h2 className="mt-0 mb-1 font-bold text-[15px]">{title}</h2>
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 border-line border-t py-1.5">
              <span className="text-muted">{label}</span>
              <span className="font-bold tabular-nums">{value.toLocaleString()}</span>
            </div>
          ))}
        </section>
      ))}
      <DayBars
        title="Signups, 30 days"
        counts={perDay(
          data.accounts.map((a) => ({ at: a.createdAt, n: 1 })),
          now,
        )}
        bar="bg-gold"
      />
      <DayBars title="Achievements ticked, 30 days" counts={perDay(data.ticks, now)} bar="bg-ach segmented-up" />
    </aside>
  )
}

/** One bar per day, oldest on the left; `bar` styles the bars. */
function DayBars({ title, counts, bar }: { title: string; counts: number[]; bar: string }) {
  const max = Math.max(1, ...counts)
  const first = new Date()
  first.setDate(first.getDate() - (counts.length - 1))
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="m-0 font-bold text-[15px]">{title}</h2>
      <div
        role="img"
        aria-label={`${counts.reduce((a, b) => a + b, 0).toLocaleString()} in all, at most ${max.toLocaleString()} in a day`}
        className="grid h-16 items-end gap-0.5 border-line2 border-b"
        style={{ gridTemplateColumns: `repeat(${counts.length}, minmax(0, 1fr))` }}
      >
        {counts.map((n, i) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: one bar per day, in a fixed order.
            key={i}
            title={n.toLocaleString()}
            className={`block ${bar}`}
            style={{ height: n ? `max(2px, ${(n / max) * 100}%)` : 0 }}
          />
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-muted">
        <span>{dayFormat.format(first)}</span>
        <span>Today</span>
      </div>
    </section>
  )
}

/** An account's row, and when open, its characters with their progress and the groups it leads. */
function AccountRow({ a, open, toggle }: { a: Account; open: boolean; toggle: () => void }) {
  const summary = [
    a.characters.length === 1
      ? a.characters[0].name
      : a.characters.length
        ? counted(a.characters.length, 'character')
        : 'No character yet',
    ...(a.leads.length ? [`leads ${list(a.leads.map((g) => g.name))}`] : []),
  ].join(', ')
  return (
    <div className="flex flex-col border-line border-t">
      <div className={`${ACCOUNT} min-h-11 py-0.5`}>
        <button
          type="button"
          aria-label={`Show characters and groups for ${a.email}`}
          aria-expanded={open}
          onClick={toggle}
          className="flex size-8 cursor-pointer items-center justify-center rounded border border-line2 bg-transparent text-text"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <path d={open ? 'M6 9l6 6 6-6' : 'M9 6l6 6-6 6'} />
          </svg>
        </button>
        <span className="truncate font-semibold">{a.email}</span>
        <span className="tabular-nums">{date(a.createdAt)}</span>
        <span className={a.lastSeen === null ? 'text-muted' : ''}>
          {a.lastSeen === null ? 'Not seen' : day(a.lastSeen)}
        </span>
        <span className="truncate text-muted">{summary}</span>
      </div>
      {open && (
        <div className="mr-2 mb-2.5 ml-14 flex flex-col border-line2 border-l-2">
          {a.characters.map((c) => (
            <div
              key={c.slug}
              className="grid min-h-9 grid-cols-[minmax(0,1fr)_160px_160px_minmax(0,1fr)] items-center gap-3 px-3"
            >
              <CharacterLink c={c} />
              <Meter got={c.drops} total={catalogue.items.length} kind="drops" />
              <Meter got={c.tasks} total={catalogue.tasks.length} kind="tasks" />
              <span className="truncate text-muted">{list(c.groups)}</span>
            </div>
          ))}
          {a.leads.map((g) => (
            <div key={g.slug} className="flex min-h-9 items-center gap-2 px-3">
              <LeaderIcon className="flex-none text-gold-text" />
              Leads
              <Link to="/groups/$group" params={{ group: g.slug }} className="font-semibold text-text no-underline">
                {g.name}
              </Link>
              <span className="text-muted">{counted(g.size, 'character')}</span>
            </div>
          ))}
          {a.characters.length + a.leads.length === 0 && (
            <span className="px-3 py-2 text-muted">No characters or groups yet</span>
          )}
        </div>
      )}
    </div>
  )
}

function CharacterLink({ c }: { c: Character }) {
  return (
    <Link to="/$character" params={{ character: c.slug }} className="truncate font-semibold text-text no-underline">
      {c.name}
    </Link>
  )
}
