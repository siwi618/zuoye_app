import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CancelDialog } from '@/components/booking/CancelDialog'
import { MemberPicker } from '@/components/booking/MemberPicker'
import { WeekView, type Draft } from '@/components/booking/WeekView'
import { DepartmentEmblem, DepartmentPill } from '@/components/booking/Department'
import { DEPARTMENTS, DEPARTMENT_NAMES, DEPARTMENT_STYLE } from '@/lib/departments'
import {
  BOOKINGS_KEY,
  ROOMS,
  checkSlots,
  createBooking,
  updateBooking,
  useBookingDefaults,
  useBookings,
  useMyBookings,
  type Booking,
  type Department,
  type Room,
  type Scope,
  type Slot,
  type SlotCheck,
} from '@/api/booking'
import { useCouncil, type CouncilPerson } from '@/api/guide'
import {
  CLOSES,
  OPENS,
  STEP,
  addDays,
  bj,
  bookingTitle,
  hhmm,
  isoAt,
  lengthLabel,
  monthWeeks,
  slotAt,
  span,
  useNow,
  weekday,
} from '@/lib/booking'
import { CoralWait } from '@/components/CoralWait'
import { cn } from '@/lib/utils'

// What a jump to another room (「舞蹈房这个时段空着」) carries over.
interface Carry {
  date: string
  start: number
  end: number
  title: string
  people: CouncilPerson[]
  names: string[]
  booker: string
  contact: string
  department: Department | null
}

interface Time {
  date: string
  start: number
  end: number
}

// The first free-looking time to offer: the next half hour today, or tomorrow at 9.
function firstTime(now: number): Time {
  const { date, min } = bj(now)
  const start = Math.max(OPENS, Math.ceil((min + 1) / 30) * 30)
  if (start + 60 <= CLOSES) return { date, start, end: start + 60 }
  return { date: addDays(date, 1), start: 9 * 60, end: 10 * 60 }
}

const STARTS = Array.from({ length: (CLOSES - OPENS) / STEP }, (_, i) => OPENS + i * STEP)

// A length in whole steps, at least one (an old booking may be 25 minutes long).
const roundUp = (len: number) => Math.max(Math.ceil(len / STEP), 1) * STEP

// One room (/tools/booking/:room): its week, and the form to book it (?edit=id changes one of yours).
export function BookingRoom() {
  const { room: param } = useParams()
  const room = ROOMS.find((r) => r === param)
  return room ? <RoomPage key={room} room={room} /> : <Navigate to="/tools/booking" replace />
}

// Waits for what the form starts from: the booking being changed, or the caller's usual name and
// contact (or what a jump from another room carried over).
function RoomPage({ room }: { room: Room }) {
  const carried = (useLocation().state as Carry | null) ?? null
  const [params] = useSearchParams()
  const editId = params.get('edit')
  const mine = useMyBookings()
  const defaults = useBookingDefaults()
  const now = useNow()
  if (editId ? !mine.isFetched : !carried && !defaults.isFetched) {
    return (
      <div className="py-10 text-center">
        <CoralWait />
      </div>
    )
  }
  const editing = editId ? (mine.data?.find((b) => b.id === editId && b.mine) ?? null) : null
  let init: Carry
  if (carried) init = carried
  else if (editing) {
    init = {
      ...span(editing),
      title: editing.title,
      people: editing.members,
      names: editing.member_names,
      booker: editing.booker_name,
      contact: editing.contact,
      department: editing.department,
    }
  } else {
    init = {
      ...firstTime(now),
      title: '',
      people: [],
      names: [],
      booker: defaults.data?.booker_name ?? '',
      contact: defaults.data?.contact ?? '',
      department: defaults.data?.department ?? null,
    }
  }
  return (
    <Editor
      key={editId ?? 'new'}
      room={room}
      init={init}
      editId={editId}
      editing={editing}
      mine={mine.data ?? []}
    />
  )
}

function Editor({
  room,
  init,
  editId,
  editing,
  mine,
}: {
  room: Room
  init: Carry
  editId: string | null
  editing: Booking | null
  mine: Booking[]
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const now = useNow()
  const today = bj(now).date
  const council = useCouncil()
  const president = council.data?.role === 'president'

  const [time, setTime] = useState<Time>({ date: init.date, start: init.start, end: init.end })
  const [weekStart, setWeekStart] = useState(init.date < today ? today : init.date)
  const [title, setTitle] = useState(init.title)
  const [people, setPeople] = useState<CouncilPerson[]>(init.people)
  const [names, setNames] = useState<string[]>(init.names)
  const [booker, setBooker] = useState(init.booker)
  const [contact, setContact] = useState(init.contact)
  const [department, setDepartment] = useState<Department | null>(init.department)
  const [repeat, setRepeat] = useState(false)
  const [skipped, setSkipped] = useState<string[]>([])
  const [overrides, setOverrides] = useState<Record<string, [number, number]>>({})
  const [scope, setScope] = useState<Scope>('one')
  const [picked, setPicked] = useState<{ b: Booking; x: number; y: number } | null>(null)
  const [cancel, setCancel] = useState<{ b: Booking; president: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const week = useBookings(isoAt(weekStart, 0), isoAt(addDays(weekStart, 7), 0))
  const roomBookings = (week.data ?? []).filter((b) => b.room === room)

  // The weeks of the series after the one being changed (scope 'following').
  const hasLater =
    !!editing?.series_index && !!editing.series_total && editing.series_index < editing.series_total
  const later = useMemo(
    () =>
      editing?.series_id && scope === 'following'
        ? mine.filter(
            (b) => b.mine && b.series_id === editing.series_id && b.starts_at >= editing.starts_at,
          )
        : [],
    [editing, scope, mine],
  )

  // The times being booked: one, the weeks of 「本月每周 X」 not skipped (some moved), or when
  // changing the later weeks too, each of their days at the new time.
  const weeks = monthWeeks(time.date)
  const times: Time[] = editing
    ? later.length > 1
      ? later.map((b) => ({ date: span(b).date, start: time.start, end: time.end }))
      : [time]
    : repeat
      ? weeks
          .filter((d) => !skipped.includes(d))
          .map((d) => ({
            date: d,
            start: overrides[d]?.[0] ?? time.start,
            end: overrides[d]?.[1] ?? time.end,
          }))
      : [time]
  const ignore = editing ? (later.length > 1 ? later.map((b) => b.id) : [editing.id]) : []
  const valid =
    times.length > 0 &&
    times.every((x) => x.end > x.start && Date.parse(isoAt(x.date, x.end)) > now)

  // Ask who is in the way, a moment after the times stop changing.
  const key = JSON.stringify([room, times, ignore])
  const [asked, setAsked] = useState(key)
  useEffect(() => {
    const id = setTimeout(() => setAsked(key), 350)
    return () => clearTimeout(id)
  }, [key])
  const check = useQuery({
    queryKey: ['booking-check', asked],
    queryFn: () => {
      const [r, ts, ig] = JSON.parse(asked) as [Room, Time[], string[]]
      return checkSlots(r, ts.map((x) => slotAt(x.date, x.start, x.end)), ig)
    },
    enabled: valid && asked === key,
    staleTime: 0,
  })
  const checks = asked === key && valid ? check.data : undefined
  const clashing = (checks ?? []).map((c) => c.conflicts.length > 0)
  const anyClash = clashing.some(Boolean)

  const drafts: Draft[] = times.map((x, i) => ({ ...x, clash: !!clashing[i] }))

  const setDate = (date: string) => {
    setTime((x) => ({ ...x, date }))
    setSkipped([])
    setOverrides({})
    if (date < weekStart || date > addDays(weekStart, 6)) setWeekStart(date < today ? today : date)
  }
  const setStart = (start: number) =>
    setTime((x) => ({ ...x, start, end: Math.min(start + roundUp(x.end - x.start), CLOSES) }))
  const applySlot = (s: Slot) => {
    const x = span(s)
    setTime({ date: x.date, start: x.start, end: x.end })
  }

  const pickTime = (date: string, min: number) => {
    if (date < today || (editing && later.length > 1 && date !== time.date)) return
    const len = roundUp(time.end - time.start)
    setTime({ date, start: min, end: Math.min(min + len, CLOSES) })
    if (date !== time.date) {
      setSkipped([])
      setOverrides({})
    }
    if (window.innerWidth < 1024) formRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const fields = () => ({
    title: title.trim(),
    booker_name: booker.trim(),
    contact: contact.trim(),
    member_ids: people.map((p) => p.id),
    member_names: names,
    department: department!, // ready only once one is chosen
  })

  const submit = async () => {
    setBusy(true)
    try {
      if (editing) {
        await updateBooking(
          editing.id,
          hasLater ? scope : 'one',
          room,
          slotAt(time.date, time.start, time.end),
          fields(),
        )
        toast.success(t('booking.form.saved'))
      } else {
        await createBooking(room, times.map((x) => slotAt(x.date, x.start, x.end)), fields())
        toast.success(
          times.length > 1
            ? t('booking.form.bookedMany', { n: times.length })
            : t('booking.form.booked'),
        )
      }
      await qc.invalidateQueries({ queryKey: BOOKINGS_KEY })
      navigate('/tools/booking')
    } catch (e) {
      toast.error((e as Error).message)
      await qc.invalidateQueries({ queryKey: ['booking-check'] })
    } finally {
      setBusy(false)
    }
  }

  const goRoom = (r: Room) =>
    navigate(`/tools/booking/${r}${editId ? `?edit=${editId}` : ''}`, {
      state: { ...time, title, people, names, booker, contact, department } satisfies Carry,
    })

  const ready =
    valid && !!checks && !anyClash && !!title.trim() && !!booker.trim() && !!contact.trim() && !!department

  return (
    <div className="space-y-5">
      <Link to="/tools/booking" className="text-sm text-muted-foreground hover:text-foreground">
        ‹ {t('booking.title')}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{t(`booking.rooms.${room}`)}</h1>
          <p className="text-muted-foreground">{t('booking.roomHint')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant="outline"
            disabled={weekStart <= today}
            aria-label={t('booking.prevWeek')}
            onClick={() => {
              const d = addDays(weekStart, -7)
              setWeekStart(d < today ? today : d)
            }}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {weekStart.slice(5)} – {addDays(weekStart, 6).slice(5)}
          </span>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label={t('booking.nextWeek')}
            onClick={() => setWeekStart(addDays(weekStart, 7))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_380px]">
        <div className="relative min-w-0 rounded-2xl border border-border/60 bg-card p-3 shadow-soft">
          {week.isPending && (
            // The week is empty until its bookings arrive: say so, or it looks all free.
            <div className="absolute inset-x-0 top-12 z-10 flex justify-center">
              <CoralWait className="rounded-full border bg-background/95 px-3 py-1.5 shadow-sm" />
            </div>
          )}
          <WeekView
            days={days}
            bookings={roomBookings}
            drafts={drafts.filter((d) => days.includes(d.date))}
            selected={picked?.b.id ?? editing?.id}
            now={now}
            onPickTime={pickTime}
            onPickBooking={(b, at) => setPicked({ b, ...at })}
          />
          {times.some((x) => !days.includes(x.date)) && (
            <p className="mt-2 text-xs text-muted-foreground">{t('booking.otherWeeks')}</p>
          )}
        </div>

        <div ref={formRef} className="min-w-0 scroll-mt-20 rounded-2xl border border-border/60 bg-card p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">
              {editing ? t('booking.form.editTitle') : t('booking.form.newTitle')}
            </h2>
            {editId && (
              <Link to={`/tools/booking/${room}`} className="text-xs text-muted-foreground hover:text-foreground">
                {t('booking.form.newInstead')}
              </Link>
            )}
          </div>
          {editId && !editing && (
            <p className="mt-2 text-sm text-destructive">{t('booking.form.editGone')}</p>
          )}

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bk-title">{t('booking.form.title')}</Label>
              <Input
                id="bk-title"
                value={title}
                maxLength={60}
                placeholder={t('booking.form.titlePlaceholder')}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {hasLater && (
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 text-sm">
                {(['one', 'following'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setScope(s)
                      if (s === 'following' && editing) setDate(span(editing).date)
                    }}
                    className={cn(
                      'rounded-lg px-2 py-1.5 text-muted-foreground',
                      scope === s && 'bg-background font-semibold text-foreground shadow-sm',
                    )}
                  >
                    {t(`booking.scope.${s}`)}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>
                {t('booking.form.time')}{' '}
                <span className="font-normal text-muted-foreground">{t('booking.form.timeHint')}</span>
              </Label>
              <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
                <Input
                  type="date"
                  value={time.date}
                  min={today}
                  disabled={editing ? later.length > 1 : false}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                />
                <TimeSelect value={time.start} options={STARTS} onChange={setStart} label={t('booking.form.start')} />
                <TimeSelect
                  value={time.end}
                  options={STARTS.map((m) => m + STEP).filter((m) => m > time.start)}
                  onChange={(end) => setTime((x) => ({ ...x, end }))}
                  label={t('booking.form.end')}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {t(`booking.weekdays.${weekday(time.date)}`)} · {t('booking.form.length', { len: lengthLabel(time.end - time.start, t) })}
              </p>
            </div>

            {!editing && (
              <div className="space-y-1.5">
                <Label>{t('booking.form.repeat')}</Label>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary p-1 text-sm">
                  {[false, true].map((r) => (
                    <button
                      key={String(r)}
                      type="button"
                      onClick={() => {
                        setRepeat(r)
                        setSkipped([])
                        setOverrides({})
                      }}
                      className={cn(
                        'rounded-lg px-2 py-1.5 text-muted-foreground',
                        repeat === r && 'bg-background font-semibold text-foreground shadow-sm',
                      )}
                    >
                      {r
                        ? t('booking.form.weekly', {
                            day: t(`booking.weekdays.${weekday(time.date)}`),
                            to: weeks[weeks.length - 1].slice(5),
                          })
                        : t('booking.form.once')}
                    </button>
                  ))}
                </div>
                {repeat && (
                  <p className="text-xs text-muted-foreground">
                    {weeks.length === 1
                      ? t('booking.form.weeklyOnlyThis')
                      : t('booking.form.weeklyDates', {
                          n: times.length,
                          dates: times.map((x) => x.date.slice(5)).join('、'),
                        })}
                    {skipped.length > 0 && (
                      <>
                        {' '}
                        {t('booking.form.skipped', { dates: skipped.map((d) => d.slice(5)).join('、') })}{' '}
                        <button type="button" className="underline" onClick={() => setSkipped([])}>
                          {t('booking.form.unskip')}
                        </button>
                      </>
                    )}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>
                {t('booking.form.department')}{' '}
                <span className="font-normal text-muted-foreground">{t('booking.form.departmentHint')}</span>
              </Label>
              <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-xl bg-secondary p-1 text-sm">
                {DEPARTMENTS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={department === d}
                    onClick={() => setDepartment(d)}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-transparent py-1.5 font-semibold transition-colors',
                      department === d
                        ? cn('bg-background text-foreground shadow-sm', DEPARTMENT_STYLE[d].chosen)
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <DepartmentEmblem department={d} className="size-4" />
                    {DEPARTMENT_NAMES[d]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>
                {t('booking.form.members')}{' '}
                <span className="font-normal text-muted-foreground">{t('booking.form.membersHint')}</span>
              </Label>
              <MemberPicker people={people} names={names} onPeople={setPeople} onNames={setNames} />
            </div>

            <div className="space-y-1.5">
              <Label>
                {t('booking.form.booker')}
                <span className="block text-xs font-normal text-muted-foreground">
                  {t('booking.form.bookerHint')}
                </span>
              </Label>
              <div className="grid grid-cols-[1fr_1.4fr] gap-2">
                <Input
                  value={booker}
                  maxLength={30}
                  placeholder={t('booking.form.bookerName')}
                  onChange={(e) => setBooker(e.target.value)}
                />
                <Input
                  value={contact}
                  maxLength={60}
                  placeholder={t('booking.form.contact')}
                  onChange={(e) => setContact(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted-foreground">{t('booking.form.bookerRemembered')}</p>
            </div>

            <CheckPanel
              times={times}
              checks={checks}
              valid={valid}
              room={room}
              canMove={!editing}
              onUse={(i, s) => {
                if (times.length === 1) applySlot(s)
                else {
                  const x = span(s)
                  setOverrides((o) => ({ ...o, [times[i].date]: [x.start, x.end] }))
                }
              }}
              onSkip={(dates) => setSkipped((k) => [...k, ...dates])}
              onRoom={goRoom}
            />

            <Button className="w-full" disabled={!ready || busy} onClick={submit}>
              {busy
                ? '…'
                : editing
                  ? t('booking.form.save')
                  : times.length > 1
                    ? t('booking.form.submitMany', { n: times.length })
                    : t('booking.form.submit')}
            </Button>
          </div>
        </div>
      </div>

      {picked && (
        <Popover
          picked={picked}
          president={president}
          onClose={() => setPicked(null)}
          onEdit={(b) => {
            setPicked(null)
            navigate(`/tools/booking/${b.room}?edit=${b.id}`, { replace: true })
          }}
          onCancel={(b, asPresident) => {
            setPicked(null)
            setCancel({ b, president: asPresident })
          }}
        />
      )}
      <CancelDialog
        booking={cancel?.b ?? null}
        asPresident={cancel?.president}
        onClose={() => setCancel(null)}
      />
    </div>
  )
}

function TimeSelect({
  value,
  options,
  onChange,
  label,
}: {
  value: number
  options: number[]
  onChange: (m: number) => void
  label: string
}) {
  // An old booking may start or end between the half hours: keep its time in the list.
  const list = options.includes(value) ? options : [...options, value].sort((a, b) => a - b)
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="h-10 rounded-md border border-input bg-background px-2 text-sm tabular-nums"
    >
      {list.map((m) => (
        <option key={m} value={m}>
          {hhmm(m)}
        </option>
      ))}
    </select>
  )
}

// Under the form: free, or who has the time (name, contact, when) with the nearest free times of
// the same length that day and the other rooms free then; for weekly bookings, per week.
function CheckPanel({
  times,
  checks,
  valid,
  room,
  canMove,
  onUse,
  onSkip,
  onRoom,
}: {
  times: Time[]
  checks: SlotCheck[] | undefined
  valid: boolean
  room: Room
  canMove: boolean
  onUse: (i: number, s: Slot) => void
  onSkip: (dates: string[]) => void
  onRoom: (r: Room) => void
}) {
  const { t } = useTranslation()
  if (!valid) {
    return (
      <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">
        {times.length ? t('booking.check.past') : t('booking.check.allSkipped')}
      </p>
    )
  }
  if (!checks) return <p className="px-1 text-sm text-muted-foreground">{t('booking.check.checking')}</p>
  const bad = checks.map((c, i) => ({ c, i })).filter(({ c }) => c.conflicts.length > 0)
  if (!bad.length) {
    return (
      <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
        ✓ {times.length > 1 ? t('booking.check.allFree', { n: times.length }) : t('booking.check.free')}
      </p>
    )
  }
  const multi = times.length > 1
  const length = times[0].end - times[0].start
  const suggest = (s: Slot | null, i: number, tag: string) =>
    s && (
      <button
        type="button"
        onClick={() => onUse(i, s)}
        className="flex w-full items-center justify-between rounded-lg border bg-background px-3 py-1.5 text-left text-sm hover:border-primary"
      >
        <b className="text-brand-700 tabular-nums">
          {hhmm(span(s).start)}–{hhmm(span(s).end)}
        </b>
        <span className="text-xs text-muted-foreground">{tag}</span>
      </button>
    )

  return (
    <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-3 text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
      <h4 className="text-sm font-semibold">
        {multi ? t('booking.check.someTaken', { n: times.length, m: bad.length }) : t('booking.check.taken')}
      </h4>
      {bad.map(({ c, i }) => (
        <div key={times[i].date} className="space-y-2">
          {c.conflicts.map((b) => {
            const s = span(b)
            return (
              <div key={b.id} className="rounded-lg bg-background px-3 py-2 text-sm text-foreground">
                {multi && <b>{times[i].date.slice(5)} {t(`booking.weekdays.${weekday(times[i].date)}`)} · </b>}
                <b>{b.booker_name}</b> · {bookingTitle(b, t)} <DepartmentPill department={b.department} />
                <br />
                <span className="text-muted-foreground">
                  {s.date.slice(5)} {hhmm(s.start)}–{hhmm(s.end)}
                  {b.contact && ` · ${b.contact}`}
                </span>
              </div>
            )
          })}
          {canMove && (c.before || c.after) && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {multi
                  ? t('booking.check.thatDay', { date: times[i].date.slice(5) })
                  : t('booking.check.nearest', { len: lengthLabel(length, t) })}
              </p>
              {suggest(c.before, i, t('booking.check.before'))}
              {suggest(c.after, i, t('booking.check.after'))}
            </div>
          )}
          {canMove && !c.before && !c.after && (
            <p className="text-xs text-muted-foreground">{t('booking.check.noneThatDay')}</p>
          )}
          {!multi && c.free_rooms.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">{t('booking.check.otherRooms')}</p>
              {c.free_rooms
                .filter((r) => r !== room)
                .map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onRoom(r)}
                    className="flex w-full items-center justify-between rounded-lg border bg-background px-3 py-1.5 text-left text-sm hover:border-primary"
                  >
                    <b className="text-brand-700">
                      {t(`booking.rooms.${r}`)} {hhmm(times[0].start)}–{hhmm(times[0].end)}
                    </b>
                    <span className="text-xs text-muted-foreground">{t('booking.check.freeThen')}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      ))}
      {multi && canMove && bad.length < times.length && (
        <Button
          size="sm"
          className="w-full"
          onClick={() => onSkip(bad.map(({ i }) => times[i].date))}
        >
          {t('booking.check.skip', {
            dates: bad.map(({ i }) => times[i].date.slice(5)).join('、'),
            n: times.length - bad.length,
          })}
        </Button>
      )}
      {!canMove && <p className="text-xs text-muted-foreground">{t('booking.check.editHint')}</p>}
    </div>
  )
}

// A booking picked on the week: what, when, who and how to reach them; yours can be changed or
// cancelled here, and the president can cancel anyone's.
function Popover({
  picked,
  president,
  onClose,
  onEdit,
  onCancel,
}: {
  picked: { b: Booking; x: number; y: number }
  president: boolean
  onClose: () => void
  onEdit: (b: Booking) => void
  onCancel: (b: Booking, asPresident: boolean) => void
}) {
  const { t } = useTranslation()
  const { b } = picked
  const s = span(b)
  const members = [...b.members.map((m) => m.display_name), ...b.member_names]
  const left = Math.max(8, Math.min(picked.x - 20, window.innerWidth - 300))
  const top = Math.min(picked.y + 10, window.innerHeight - 240)
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className="fixed z-50 w-[290px] rounded-2xl border bg-popover p-4 text-sm shadow-xl"
        style={{ left, top }}
      >
        <button
          type="button"
          aria-label={t('common.cancel')}
          className="absolute top-3 right-3 text-muted-foreground"
          onClick={onClose}
        >
          <X className="size-4" />
        </button>
        <p className="pr-6 font-semibold">
          {bookingTitle(b, t)} <DepartmentPill department={b.department} />
        </p>
        <p className="text-muted-foreground">
          {s.date.slice(5)} {t(`booking.weekdays.${weekday(s.date)}`)} {hhmm(s.start)}–{hhmm(s.end)}
          {b.series_total && b.series_total > 1
            ? ` · ${t('booking.weekOf', { i: b.series_index, n: b.series_total })}`
            : ''}
        </p>
        <p className="mt-2">
          <b>{b.booker_name}</b>
          {b.contact && ` · ${b.contact}`}
        </p>
        {b.hidden && <p className="mt-1 text-xs text-muted-foreground">{t('booking.hiddenNote')}</p>}
        {members.length > 0 && (
          <p className="text-muted-foreground">{t('booking.membersList', { list: members.join('、') })}</p>
        )}
        {(b.mine || president) && (
          <div className="mt-3 flex gap-2">
            {b.mine ? (
              <>
                <Button size="sm" variant="outline" onClick={() => onEdit(b)}>
                  {t('booking.edit')}
                </Button>
                <Button size="sm" variant="outline" className="text-destructive" onClick={() => onCancel(b, false)}>
                  {t('booking.delete')}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" className="text-destructive" onClick={() => onCancel(b, true)}>
                {t('booking.cancel.asPresident')}
              </Button>
            )}
          </div>
        )}
      </div>
    </>
  )
}
