import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Booking } from '@/api/booking'
import { CLOSES, OPENS, STEP, bj, hhmm, span, weekday } from '@/lib/booking'
import { DEPARTMENT_NAMES, DEPARTMENT_STYLE } from '@/lib/departments'
import { cn } from '@/lib/utils'

const PX = 0.62 // pixels per minute
const HEIGHT = (CLOSES - OPENS) * PX

export interface Draft {
  date: string
  start: number
  end: number
  clash: boolean
}

// A room's week, 7:30 to 22:00 down each day: its bookings, the one being made (`drafts`, red where
// it clashes) and a line for now. Clicking free space picks that time; clicking a booking picks it.
export function WeekView({
  days,
  bookings,
  drafts,
  selected,
  now,
  onPickTime,
  onPickBooking,
}: {
  days: string[]
  bookings: Booking[]
  drafts: Draft[]
  selected?: string | null
  now: number
  onPickTime: (date: string, min: number) => void
  onPickBooking: (b: Booking, at: { x: number; y: number }) => void
}) {
  const { t } = useTranslation()
  const today = bj(now)
  const hours = Array.from({ length: 15 }, (_, i) => 8 + i)

  const pick = (date: string) => (e: MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return
    const y = e.nativeEvent.offsetY
    const min = OPENS + Math.floor(y / PX / STEP) * STEP
    onPickTime(date, Math.min(Math.max(min, OPENS), CLOSES - STEP))
  }

  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[620px] grid-cols-[40px_repeat(7,1fr)]">
        <div />
        {days.map((d) => (
          <div key={d} className="pb-2 text-center text-xs text-muted-foreground">
            <b className={cn('block text-sm text-foreground', d === today.date && 'text-brand-600')}>
              {t(`booking.weekdays.${weekday(d)}`)}
            </b>
            {d.slice(5)}
          </div>
        ))}

        <div className="relative" style={{ height: HEIGHT }}>
          {hours.slice(0, -1).map((h) => (
            <span
              key={h}
              className="absolute right-1.5 -translate-y-1/2 text-[10px] text-muted-foreground"
              style={{ top: (h * 60 - OPENS) * PX }}
            >
              {h}:00
            </span>
          ))}
        </div>

        {days.map((d) => {
          const past = d < today.date
          return (
            <div
              key={d}
              onClick={pick(d)}
              className={cn(
                'relative cursor-pointer border-l border-border/70',
                past && 'cursor-default bg-muted/40',
              )}
              style={{ height: HEIGHT }}
            >
              {hours.map((h) => (
                <div
                  key={h}
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border/50"
                  style={{ top: (h * 60 - OPENS) * PX }}
                />
              ))}
              {d === today.date && today.min > OPENS && today.min < CLOSES && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-20 h-0.5 bg-red-500 before:absolute before:-top-[3px] before:-left-1 before:size-2 before:rounded-full before:bg-red-500"
                  style={{ top: (today.min - OPENS) * PX }}
                />
              )}
              {bookings
                .filter((b) => span(b).date === d)
                .map((b) => {
                  const s = span(b)
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={(e) => onPickBooking(b, { x: e.clientX, y: e.clientY })}
                      className={cn(
                        'absolute inset-x-0.5 z-10 overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-[11px] leading-tight',
                        // By department; bookings from before departments as before (green yours, grey others').
                        b.department
                          ? DEPARTMENT_STYLE[b.department].block
                          : b.mine
                            ? 'border-brand-600 bg-brand-100 text-brand-800 dark:bg-brand-500/20 dark:text-brand-100'
                            : 'border-slate-500 bg-slate-200/80 text-slate-700 dark:bg-slate-500/25 dark:text-slate-200',
                        b.department && b.mine && 'ring-[1.5px] ring-brand-600 ring-inset dark:ring-brand-400',
                        selected === b.id && 'ring-2 ring-foreground',
                      )}
                      style={{ top: (s.start - OPENS) * PX, height: Math.max((s.end - s.start) * PX, 14) }}
                    >
                      {b.department && b.mine && (
                        <span className="absolute top-0 right-0 hidden rounded-bl-md bg-brand-600 px-1 text-[10px] leading-[14px] font-semibold whitespace-nowrap text-white sm:block">
                          {t('booking.mineTag')}
                        </span>
                      )}
                      {hhmm(s.start)}–{hhmm(s.end)}
                      <br />
                      {b.title}
                      {b.department && ` · ${DEPARTMENT_NAMES[b.department]}`}
                    </button>
                  )
                })}
              {drafts
                .filter((x) => x.date === d)
                .map((x) => (
                  <div
                    key={`${x.date}-${x.start}`}
                    className={cn(
                      'pointer-events-none absolute inset-x-0.5 z-[15] overflow-hidden rounded-md border-2 border-dashed px-1.5 py-0.5 text-[11px] leading-tight font-semibold',
                      x.clash
                        ? 'border-red-500 bg-red-100/70 text-red-700 dark:bg-red-500/20 dark:text-red-200'
                        : 'border-brand-600 bg-brand-100/70 text-brand-800 dark:bg-brand-500/20 dark:text-brand-100',
                    )}
                    style={{ top: (x.start - OPENS) * PX, height: Math.max((x.end - x.start) * PX, 14) }}
                  >
                    {hhmm(x.start)}–{hhmm(x.end)}
                  </div>
                ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
