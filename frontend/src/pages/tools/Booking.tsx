import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CancelDialog } from '@/components/booking/CancelDialog'
import { RoomCard } from '@/components/booking/RoomCard'
import { DepartmentPill } from '@/components/booking/Department'
import { ROOMS, useBookings, useMyBookings, type Booking } from '@/api/booking'
import { addDays, bj, hhmm, isoAt, span, useNow, weekday } from '@/lib/booking'
import { CoralWait } from '@/components/CoralWait'
import { cn } from '@/lib/utils'

// 场地预约 (/tools/booking; studycoral.com/booking leads here): the three rooms as they stand now, and the caller's bookings.
export function BookingHome() {
  const { t } = useTranslation()
  const now = useNow()
  const today = bj(now).date
  // Today and tomorrow: tomorrow's first shows once the rooms close.
  const all = useBookings(isoAt(today, 0), isoAt(addDays(today, 2), 0))

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText('https://studycoral.com/booking')
      toast.success(t('booking.linkCopied'))
    } catch {
      toast.error('https://studycoral.com/booking')
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img src="/tools/booking.svg" alt="" className="size-14 shrink-0 drop-shadow-sm" />
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight">{t('booking.title')}</h1>
            <p className="text-muted-foreground">{t('booking.subtitle')}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={copyLink}>
          <Link2 className="size-4" />
          {t('booking.copyLink')}
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        {ROOMS.map((room) => (
          <RoomCard
            key={room}
            room={room}
            now={now}
            loading={all.isPending}
            bookings={(all.data ?? []).filter((b) => b.room === room)}
          />
        ))}
      </div>

      <MyBookings today={today} />
    </div>
  )
}

function MyBookings({ today }: { today: string }) {
  const { t } = useTranslation()
  const [showPast, setShowPast] = useState(false)
  const [cancel, setCancel] = useState<Booking | null>(null)
  const mine = useMyBookings()
  const past = useMyBookings(true, showPast)

  return (
    <section className="rounded-2xl border border-border/60 bg-card p-5 shadow-soft">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('booking.mine.title')}</h2>
        <span className="text-xs text-muted-foreground">{t('booking.mine.hint')}</span>
      </div>
      {mine.isLoading ? (
        <div className="py-6">
          <CoralWait />
        </div>
      ) : !mine.data?.length ? (
        <p className="py-6 text-sm text-muted-foreground">{t('booking.mine.empty')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border/70">
          {mine.data.map((b) => (
            <Row key={b.id} b={b} today={today} onCancel={() => setCancel(b)} />
          ))}
        </ul>
      )}
      <button
        type="button"
        className="mt-3 text-sm text-muted-foreground hover:text-foreground"
        onClick={() => setShowPast(!showPast)}
      >
        {t(showPast ? 'booking.mine.hidePast' : 'booking.mine.showPast')} {showPast ? '‹' : '›'}
      </button>
      {showPast && (
        <ul className="mt-1 divide-y divide-border/70 opacity-70">
          {past.isPending && (
            <li className="py-3">
              <CoralWait />
            </li>
          )}
          {(past.data ?? []).map((b) => (
            <Row key={b.id} b={b} today={today} past />
          ))}
          {past.data?.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">{t('booking.mine.noPast')}</li>
          )}
        </ul>
      )}
      <CancelDialog booking={cancel} onClose={() => setCancel(null)} />
    </section>
  )
}

function Row({
  b,
  today,
  past,
  onCancel,
}: {
  b: Booking
  today: string
  past?: boolean
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const s = span(b)
  const day =
    s.date === today
      ? t('booking.today')
      : s.date === addDays(today, 1)
        ? t('booking.tomorrow')
        : `${s.date.slice(5)} ${t(`booking.weekdays.${weekday(s.date)}`)}`
  const members = [...b.members.map((m) => m.display_name), ...b.member_names]

  return (
    <li className="grid grid-cols-[minmax(92px,auto)_1fr] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[110px_1fr_auto]">
      <div>
        <b className="block">{day}</b>
        <span className="text-sm text-muted-foreground">
          {hhmm(s.start)}–{hhmm(s.end)}
        </span>
      </div>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-1.5">
          <b className="truncate">{b.title}</b>
          <DepartmentPill department={b.department} />
          {b.series_total && b.series_total > 1 && (
            <span className="rounded-md bg-brand-100 px-1.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
              {t('booking.weekly', { day: t(`booking.weekdays.${weekday(s.date)}`) })} ·{' '}
              {t('booking.weekOf', { i: b.series_index, n: b.series_total })}
            </span>
          )}
          {!b.mine && (
            <span className="rounded-md bg-secondary px-1.5 text-[11px] text-muted-foreground">
              {t('booking.mine.member', { name: b.booker_name })}
            </span>
          )}
        </p>
        <p className="truncate text-sm text-muted-foreground">
          {t(`booking.rooms.${b.room}`)}
          {members.length > 0 && ` · ${t('booking.membersList', { list: members.join('、') })}`}
        </p>
      </div>
      {!past && (
        <div className={cn('col-span-2 flex gap-2 sm:col-span-1', !b.mine && 'text-xs text-muted-foreground')}>
          {b.mine ? (
            <>
              <Link to={`/tools/booking/${b.room}?edit=${b.id}`}>
                <Button size="sm" variant="outline">
                  {t('booking.edit')}
                </Button>
              </Link>
              <Button size="sm" variant="outline" className="text-destructive" onClick={onCancel}>
                {t('booking.delete')}
              </Button>
            </>
          ) : (
            t('booking.mine.onlyBooker')
          )}
        </div>
      )}
    </li>
  )
}
