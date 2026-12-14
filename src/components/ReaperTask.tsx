import { Link } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { imageUrl } from '#/catalogue/images.ts'
import { catalogue, itemsById } from '#/catalogue/index.ts'
import { reaperTasks, type ReaperTask as Task } from '#/progress/reaper.ts'
import type { Progress } from '#/progress/summary.ts'
import { counted } from '#/text.ts'
import { CloseIcon, WheelIcon } from './icons.tsx'

declare module 'react' {
  interface CSSProperties {
    [variable: `--${string}`]: string | number
  }
}

/** Reel row height in px, matching `h-11`. */
const ROW = 44
/** Copies of the log list on the reel, so a spin can scroll past several before landing. */
const COPIES = 8
/** The reel's transition in styles.css, plus a little slack. */
const SPIN_MS = 3700
/** The confetti animation in styles.css, plus a little slack. */
const BURST_MS = 1600
const CONFETTI_COLORS = ['var(--gold)', 'var(--text)', 'var(--ach)']

type Burst = { x: number; y: number; bits: ReturnType<typeof confetti> }

/** One burst's pieces: where each flies to, then where it falls to as it fades. */
function confetti() {
  return Array.from({ length: 70 }, (_, id) => {
    const angle = Math.random() * Math.PI * 2
    const reach = 90 + Math.random() * 230
    const x = Math.cos(angle) * reach * 1.4
    const y = Math.sin(angle) * reach * 0.7 - 60
    return {
      id,
      x,
      y,
      fallY: y + 160 + Math.random() * 80,
      turn: Math.random() * 540 - 270,
      color: CONFETTI_COLORS[id % CONFETTI_COLORS.length],
      wide: id % 3 === 0,
    }
  })
}

const estimate = (t: Task) => (t.kills === null ? 'no rates' : `about ${Math.round(t.kills).toLocaleString()} kills`)

/** The profile toolbar's Reaper task button, opening the best next log and a reel to spin for a random unfinished log. */
export function ReaperTask({ progress, slug }: { progress: Progress; slug: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true)
          dialog.current?.showModal()
        }}
        className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border-2 border-gold bg-surface px-3.5 font-bold"
      >
        <WheelIcon size={18} />
        Reaper task
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-labelledby="reaper-task"
        className="mx-auto mt-4 w-[720px] max-w-[calc(100%-32px)] rounded-md border border-line2 bg-surface text-text backdrop:bg-black/70 sm:mt-18"
      >
        {open && <Reel progress={progress} slug={slug} close={() => dialog.current?.close()} />}
      </dialog>
    </>
  )
}

/** The dialog's content, mounted while it is open so the ranking runs once per opening. */
function Reel({ progress, slug, close }: { progress: Progress; slug: string; close: () => void }) {
  const { tasks, best } = useMemo(() => reaperTasks(catalogue, progress), [progress])
  const n = tasks.length
  const strip = useMemo(
    () =>
      Array.from({ length: COPIES }, (_, copy) =>
        tasks.map((task) => ({ task, key: `${copy}-${task.log.id}` })),
      ).flat(),
    [tasks],
  )
  // `at` is the strip row in the middle of the window; `moving` turns the transition on.
  const [spin, setSpin] = useState({ at: n, moving: false, landed: false })
  const [burst, setBurst] = useState<Burst | null>(null)
  const band = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms))

  const go = () => {
    const pick = Math.floor(Math.random() * n)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    setBurst(null)
    setSpin({ at: n * (COPIES - 2) + pick, moving: true, landed: false })
    later(still ? 0 : SPIN_MS, () => {
      setSpin((s) => ({ ...s, landed: true }))
      const box = band.current?.getBoundingClientRect()
      if (!still && box) setBurst({ x: box.left + box.width / 2, y: box.top + box.height / 2, bits: confetti() })
      // Back to the same log in the second copy, without the transition, so the next spin has room to run.
      later(50, () => setSpin({ at: n + pick, moving: false, landed: true }))
      later(BURST_MS, () => setBurst(null))
    })
  }
  // Spin stays off until the reel is back in the second copy, or the next spin would start from the end of the strip.
  const spinning = spin.moving
  const picked = spin.landed ? tasks[spin.at % n] : undefined

  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex items-center gap-3">
        <h2 id="reaper-task" className="m-0 font-extrabold text-xl">
          Reaper task
        </h2>
        <span className="text-muted">{counted(n, 'log')} left</span>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="ml-auto flex size-11 cursor-pointer items-center justify-center rounded"
        >
          <CloseIcon size={20} />
        </button>
      </div>
      {best && <BestNext task={best} slug={slug} close={close} />}
      {n === 0 ? (
        <p className="m-0">Every drop log is done.</p>
      ) : (
        <>
          <div
            role="img"
            aria-label={`Reel of ${counted(n, 'unfinished log')}`}
            className="relative h-[220px] overflow-hidden rounded border border-line2 bg-bg"
          >
            <div
              className={spin.moving ? 'reel-moving' : ''}
              style={{ transform: `translateY(${-(spin.at - 2) * ROW}px)` }}
            >
              {strip.map(({ task, key }, i) => {
                const won = spin.landed && i === spin.at
                return (
                  <div
                    key={key}
                    className={`flex h-11 flex-col justify-center border-bg border-b px-8 leading-tight sm:flex-row sm:items-center sm:gap-3 sm:px-11 ${won ? 'bg-gold text-on-gold' : i % 2 ? 'bg-raise' : 'bg-surface'}`}
                  >
                    <span className={`truncate text-sm sm:text-[15px] ${won ? 'font-extrabold' : 'font-semibold'}`}>
                      {task.label}
                    </span>
                    <span
                      className={`flex-none text-xs tabular-nums sm:ml-auto sm:text-[13px] ${won ? '' : 'text-muted'}`}
                    >
                      {task.missing.length} left, {estimate(task)}
                    </span>
                  </div>
                )
              })}
            </div>
            <div ref={band} className="pointer-events-none absolute inset-x-0 top-[86px] h-12 border-gold border-y-2" />
            <Pointer side="left" dark={spin.landed} />
            <Pointer side="right" dark={spin.landed} />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={go}
              disabled={spinning}
              className="min-h-11 min-w-40 cursor-pointer rounded bg-gold px-5 font-extrabold text-[15px] text-on-gold disabled:cursor-default"
            >
              {picked ? 'Spin again' : spinning ? 'Spinning' : 'Spin'}
            </button>
            <div aria-live="polite" className="flex flex-wrap items-baseline gap-2.5">
              {picked && (
                <>
                  <span className="font-bold text-gold-text text-xs">Your task</span>
                  <span className="font-extrabold text-lg">{picked.label}</span>
                  <OpenLog task={picked} slug={slug} close={close} />
                </>
              )}
            </div>
          </div>
        </>
      )}
      <p className="m-0 text-muted text-xs">
        Best next has the fewest expected kills to finish its log, from the wiki's drop rates. Every unfinished log has
        the same chance on the reel.
      </p>
      {burst && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
          {burst.bits.map((b) => (
            <span
              key={b.id}
              className="confetti"
              style={{
                left: burst.x,
                top: burst.y,
                width: b.wide ? 10 : 7,
                background: b.color,
                '--x': `${b.x}px`,
                '--y': `${b.y}px`,
                '--x2': `${b.x * 1.15}px`,
                '--y2': `${b.fallY}px`,
                '--r': `${b.turn}deg`,
                '--r2': `${b.turn * 2}deg`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** The log to aim for, with its first six missing drops on wider screens. */
function BestNext({ task, slug, close }: { task: Task; slug: string; close: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="font-bold text-gold-text text-xs">Best next</span>
        <span className="font-extrabold text-lg">{task.label}</span>
        <span className="text-muted">
          {counted(task.missing.length, 'drop')} left, {estimate(task)}
        </span>
        <span className="ml-auto">
          <OpenLog task={task} slug={slug} close={close} />
        </span>
      </div>
      <div className="hidden flex-wrap gap-1.5 sm:flex">
        {task.missing.slice(0, 6).map((e) => {
          const item = itemsById.get(e.itemId)
          return (
            <span
              key={e.itemId}
              className="flex min-h-8 items-center gap-1.5 rounded border border-line2 border-dashed px-2 py-0.5 text-xs"
            >
              {item && <img src={imageUrl(item)} alt="" className="size-5 object-contain" loading="lazy" />}
              {item?.name}
              <span className="text-muted">{e.rarity}</span>
            </span>
          )
        })}
        {task.missing.length > 6 && (
          <span className="self-center text-muted text-xs">{task.missing.length - 6} more</span>
        )}
      </div>
    </div>
  )
}

/** Closes the dialog and opens the log's boss row on the profile, leaving tier order, which has no rows. */
function OpenLog({ task, slug, close }: { task: Task; slug: string; close: () => void }) {
  return (
    <Link
      to="/$character"
      params={{ character: slug }}
      search={(s) => ({ ...s, boss: task.bossId, sort: s.sort === 'tier' ? undefined : s.sort })}
      resetScroll={false}
      replace
      onClick={close}
      className="font-semibold"
    >
      Open log
    </Link>
  )
}

/** A triangle at one end of the reel's middle row, dark once that row turns gold. */
function Pointer({ side, dark }: { side: 'left' | 'right'; dark: boolean }) {
  return (
    <svg
      width="16"
      height="20"
      viewBox="0 0 16 20"
      aria-hidden="true"
      className={`absolute top-[100px] ${side === 'left' ? 'left-2.5' : 'right-2.5 rotate-180'} ${dark ? 'text-on-gold' : 'text-gold'}`}
    >
      <path d="M2 2l12 8-12 8z" fill="currentColor" />
    </svg>
  )
}
