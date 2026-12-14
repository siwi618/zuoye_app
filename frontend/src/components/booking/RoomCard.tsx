import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Booking, Room } from '@/api/booking'
import { CLOSES, OPENS, bj, bookingTitle, hhmm, roomState, span, type RoomState } from '@/lib/booking'
import { DepartmentPill } from '@/components/booking/Department'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/auth'
import { CoralWait } from '@/components/CoralWait'

const LOOK: Record<RoomState['kind'], { card: string; state: string }> = {
  busy: {
    card: 'border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10',
    state: 'text-red-700 dark:text-red-300',
  },
  soon: {
    card: 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10',
    state: 'text-amber-700 dark:text-amber-300',
  },
  free: {
    card: 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10',
    state: 'text-emerald-700 dark:text-emerald-300',
  },
  closed: { card: 'border-border bg-muted/60', state: 'text-muted-foreground' },
}

// One room on the 场地预约 page: red while someone has it, yellow when someone will within the
// hour, green when free, grey when closed; who has it (or next) and today's bookings as a bar.
export function RoomCard({
  room,
  bookings,
  now,
  loading = false,
}: {
  room: Room
  bookings: Booking[]
  now: number
  loading?: boolean
}) {
  const { t } = useTranslation()
  const userId = useAuthStore((s) => s.user?.id)
  if (loading) return <LoadingCard room={room} />
  const state = roomState(bookings, now)
  const look = LOOK[state.kind]
  const today = bj(now).date
  const shown = state.kind === 'busy' || state.kind === 'soon' ? state.booking : null
  // Said to you when it's yours: your booking, or a meeting you're a member of.
  const whose = !shown
    ? ''
    : shown.mine
      ? 'mine'
      : shown.members.some((m) => m.id === userId)
        ? 'member'
        : ''

  return (
    <Link
      to={`/tools/booking/${room}`}
      className={cn(
        'flex min-h-[190px] flex-col gap-3 rounded-2xl border p-5 transition-shadow hover:shadow-md',
        look.card,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{t(`booking.rooms.${room}`)}</h3>
        <span className={cn('inline-flex items-center gap-1.5 text-sm font-semibold', look.state)}>
          <span className="size-2 rounded-full bg-current" />
          {state.kind === 'soon'
            ? t(`booking.state.${whose ? `${whose}Soon` : 'soon'}`, { n: state.inMin })
            : state.kind === 'busy' && whose
              ? t(`booking.state.${whose}Busy`)
              : t(`booking.state.${state.kind}`)}
        </span>
      </div>

      <div className="rounded-xl bg-background/70 px-3 py-2.5 text-sm">
        {shown ? (
          <>
            <p className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">
                <b>{shown.booker_name}</b> · {bookingTitle(shown, t)}
              </span>
              <DepartmentPill department={shown.department} />
            </p>
            <p className="truncate text-muted-foreground">
              {hhmm(span(shown).start)}–{hhmm(span(shown).end)}
              {shown.contact && ` · ${shown.contact}`}
            </p>
          </>
        ) : state.kind === 'closed' ? (
          <>
            <p>{t('booking.opensAt')}</p>
            <p className="truncate text-muted-foreground">
              {state.next
                ? t('booking.firstNext', {
                    time: hhmm(span(state.next).start),
                    title: bookingTitle(state.next, t),
                  })
                : t('booking.noneNext')}
            </p>
          </>
        ) : (
          <>
            <p>{t('booking.freeHour')}</p>
            <p className="truncate text-muted-foreground">
              {state.kind === 'free' && state.next
                ? t('booking.nextToday', {
                    time: hhmm(span(state.next).start),
                    title: bookingTitle(state.next, t),
                  })
                : t('booking.noneToday')}
            </p>
          </>
        )}
      </div>

      {state.kind !== 'closed' && (
        <DayBar bookings={bookings.filter((b) => span(b).date === today)} now={bj(now).min} />
      )}
      <span className="mt-auto text-sm font-semibold text-brand-700">
        {t('booking.open')} ›
      </span>
    </Link>
  )
}

// Until the bookings arrive: no colour, so a busy room never shows as free.
function LoadingCard({ room }: { room: Room }) {
  const { t } = useTranslation()
  return (
    <Link
      to={`/tools/booking/${room}`}
      className="flex min-h-[190px] flex-col gap-3 rounded-2xl border border-border bg-card p-5"
    >
      <h3 className="text-lg font-bold">{t(`booking.rooms.${room}`)}</h3>
      <CoralWait className="my-auto" />
    </Link>
  )
}

const pct = (min: number) => `${((min - OPENS) / (CLOSES - OPENS)) * 100}%`

// Today from 7:30 to 22:00: the booked stretches, and a tick for now.
function DayBar({ bookings, now }: { bookings: Booking[]; now: number }) {
  return (
    <div>
      <div className="relative h-2 overflow-hidden rounded-full bg-background/80">
        {bookings.map((b) => {
          const s = span(b)
          return (
            <i
              key={b.id}
              className="absolute inset-y-0 bg-slate-400/60"
              style={{ left: pct(s.start), width: `calc(${pct(s.end)} - ${pct(s.start)})` }}
            />
          )
        })}
        {now > OPENS && now < CLOSES && (
          <s className="absolute -inset-y-0.5 w-0.5 bg-foreground" style={{ left: pct(now) }} />
        )}
      </div>
      <div className="relative mt-0.5 h-3.5 text-[10px] text-muted-foreground">
        {[OPENS, 12 * 60, 17 * 60, CLOSES].map((m, i, all) => (
          <span
            key={m}
            className="absolute"
            style={{
              left: pct(m),
              transform: i === 0 ? 'none' : i === all.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
            }}
          >
            {hhmm(m).replace(/^0/, '')}
          </span>
        ))}
      </div>
    </div>
  )
}
