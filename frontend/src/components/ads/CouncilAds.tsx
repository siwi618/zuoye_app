import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, EyeOff, Megaphone, RotateCcw, Undo2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  COUNCIL_ADS_KEY,
  HOME_ADS_KEY,
  createAd,
  listCouncilAds,
  reviewAd,
  reviewStudentAd,
  withdrawAd,
  type AdManaged,
  type AdStatus,
  type HomeAd,
  type StudentAd,
  type SystemAdRead,
} from '@/api/ads'
import { COUNCIL_KEY, beijingToday, type GuideEventSummary } from '@/api/guide'
import { PALETTES, POST_PALETTES } from '@/lib/adPalettes'
import { AdBanner } from './AdBanner'

const LEAD_DAYS = 14 // services/ads.py LEAD_DAYS
const LINE_MAX = 60

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const STATUS_STYLE: Record<AdStatus, string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  hidden: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300',
  rejected: 'bg-secondary text-muted-foreground',
  removed: 'bg-secondary text-muted-foreground',
  withdrawn: 'bg-secondary text-muted-foreground',
  ended: 'bg-secondary text-muted-foreground',
}

const AI_STYLE = {
  pass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  reject: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
  unsure: 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300',
  none: 'bg-secondary text-muted-foreground',
}
const RECENT = 8 // students' ads already decided, shown before 「显示全部」

// 学生会 › 主页广告: put one of the council's events on everyone's home page, and (president and
// vice) look at the ones waiting. ?event= picks the event (from the guide's 「投到主页」).
export function CouncilAdsSection({ events }: { events: GuideEventSummary[] | undefined }) {
  const { t } = useTranslation()
  const ads = useQuery({ queryKey: COUNCIL_ADS_KEY, queryFn: listCouncilAds })
  const data = ads.data

  if (ads.isPending) return <p className="text-muted-foreground">{t('common.loading')}</p>
  if (ads.isError) return <p className="text-destructive">{ads.error.message}</p>
  const waiting = data!.ads.filter((a) => a.status === 'pending' || a.status === 'hidden')
  const rest = data!.ads.filter((a) => !waiting.includes(a))

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{t('ads.council.hint')}</p>
      {data!.students !== undefined && <StudentAds ads={data!.students} />}
      <PostForm
        events={events}
        taken={
          new Set(
            data!.ads
              .filter((a) => ['pending', 'approved', 'hidden'].includes(a.status))
              .map((a) => a.guide_event_id),
          )
        }
        trusted={data!.trusted}
        weekLeft={data!.week_left}
      />
      {waiting.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            {data!.can_review ? t('ads.council.toReview') : t('ads.council.waiting')}
          </h2>
          {waiting.map((a) => (
            <AdRow key={a.id} ad={a} canReview={data!.can_review} />
          ))}
        </section>
      )}
      {!!data!.system?.length && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">{t('ads.council.system')}</h2>
            <p className="text-xs text-muted-foreground">{t('ads.council.systemHint')}</p>
          </div>
          {data!.system.map((a) => (
            <SystemRow key={a.id} ad={a} />
          ))}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('ads.council.all')}</h2>
        {rest.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('ads.council.none')}</p>
        ) : (
          rest.map((a) => <AdRow key={a.id} ad={a} canReview={data!.can_review} />)
        )}
      </section>
    </div>
  )
}

function PostForm({
  events,
  taken,
  trusted,
  weekLeft,
}: {
  events: GuideEventSummary[] | undefined
  taken: Set<string> // events that already have an ad up or waiting (one each)
  trusted: boolean
  weekLeft: number
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [params] = useSearchParams()
  const today = beijingToday()
  const usable = (events ?? [])
    .filter((e) => e.open_from && e.open_to && e.open_to >= today)
    .sort((a, b) => a.open_from!.localeCompare(b.open_from!))
  const [eventId, setEventId] = useState(() => {
    const asked = params.get('event') ?? ''
    return taken.has(asked) ? '' : asked
  })
  const [line, setLine] = useState('')
  const [palette, setPalette] = useState<(typeof POST_PALETTES)[number]>('festive')
  const [from, setFrom] = useState('')
  const [look, setLook] = useState<'first' | 'day'>('first') // the preview: its first day, or the event's
  const event = usable.find((e) => e.id === eventId)
  const earliest = event ? [today, addDays(event.open_from!, -LEAD_DAYS)].sort()[1] : today

  const create = useMutation({
    mutationFn: () =>
      createAd({ guide_event_id: eventId, line: line.trim(), palette, show_from: from || null }),
    onSuccess: (ad) => {
      void queryClient.invalidateQueries({ queryKey: COUNCIL_ADS_KEY })
      void queryClient.invalidateQueries({ queryKey: HOME_ADS_KEY })
      void queryClient.invalidateQueries({ queryKey: COUNCIL_KEY })
      toast.success(t(ad.status === 'approved' ? 'ads.council.postedLive' : 'ads.council.postedWaiting'))
      setLine('')
      setFrom('')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const preview: HomeAd | null = event
    ? {
        id: 'preview',
        kind: 'event',
        title: event.title,
        line: line.trim() || t('ads.council.linePlaceholder'),
        link: `/tools/guide/${event.id}`,
        palette,
        starts_on: event.open_from,
        ends_on: event.open_to,
        champion: null,
        cheers: 0,
        cheered: false,
      }
    : null

  return (
    <section className="space-y-4 rounded-2xl border border-border/60 bg-card/70 p-4 shadow-soft sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Megaphone className="size-5 text-brand-600" />
        <h2 className="text-lg font-semibold">{t('ads.council.post')}</h2>
        <span className="ml-auto text-xs text-muted-foreground">
          {t(trusted ? 'ads.council.trusted' : 'ads.council.reviewed')} ·{' '}
          {t('ads.council.weekLeft', { count: weekLeft })}
        </span>
      </div>
      {usable.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('ads.council.noEvents')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{t('ads.council.event')}</span>
            <select
              value={eventId}
              onChange={(e) => {
                setEventId(e.target.value)
                setFrom('')
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-2"
            >
              <option value="">{t('ads.council.pickEvent')}</option>
              {usable.map((e) => (
                <option key={e.id} value={e.id} disabled={taken.has(e.id)}>
                  {e.title} · {e.open_from === e.open_to ? e.open_from : `${e.open_from} – ${e.open_to}`}
                  {taken.has(e.id) && ` · ${t('ads.council.hasAd')}`}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{t('ads.council.from')}</span>
            <Input
              type="date"
              value={from}
              min={earliest}
              max={event?.open_to ?? undefined}
              disabled={!event}
              onChange={(e) => setFrom(e.target.value)}
            />
            <span className="block text-xs text-muted-foreground">
              {t('ads.council.fromHint', { date: earliest })}
            </span>
          </label>
          <label className="space-y-1.5 text-sm md:col-span-2">
            <span className="flex font-medium">
              {t('ads.council.line')}
              <span className="ml-auto text-xs font-normal text-muted-foreground">
                {line.length}/{LINE_MAX}
              </span>
            </span>
            <Input
              value={line}
              maxLength={LINE_MAX}
              placeholder={t('ads.council.linePlaceholder')}
              onChange={(e) => setLine(e.target.value)}
            />
          </label>
          <div className="space-y-1.5 text-sm md:col-span-2">
            <span className="font-medium">{t('ads.council.palette')}</span>
            <div className="flex flex-wrap gap-2">
              {POST_PALETTES.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={palette === k}
                  title={t(`ads.palette.${k}`)}
                  onClick={() => setPalette(k)}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs',
                    palette === k ? 'border-foreground' : 'border-border',
                  )}
                >
                  <span
                    className="h-3.5 w-7 rounded-sm"
                    style={{
                      background: `linear-gradient(90deg, ${PALETTES[k].c1} 0 40%, ${PALETTES[k].c2} 40% 60%, ${PALETTES[k].base} 60%)`,
                    }}
                  />
                  {t(`ads.palette.${k}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {preview && event && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">{t('ads.council.preview')}</span>
            {(['first', 'day'] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={look === k}
                onClick={() => setLook(k)}
                className={cn(
                  'rounded-full border px-2.5 py-0.5',
                  look === k ? 'border-foreground font-medium' : 'border-border text-muted-foreground',
                )}
              >
                {t(`ads.council.look.${k}`, { date: from || earliest })}
              </button>
            ))}
          </div>
          {/* Everything above shows here as it is typed; a new event, colour, day or look plays the
              way in again. */}
          <AdBanner
            key={`${eventId}-${palette}-${look}-${from}`}
            ads={[preview]}
            preview
            asOf={look === 'day' ? event.open_from! : from || earliest}
          />
          <p className="text-xs text-muted-foreground">
            {t(look === 'day' ? 'ads.council.lookHint.day' : 'ads.council.lookHint.first')}
          </p>
        </div>
      )}
      {usable.length > 0 && (
        <div className="flex justify-end">
          <Button
            disabled={!event || !line.trim() || weekLeft === 0 || create.isPending}
            onClick={() => create.mutate()}
          >
            {t('ads.council.submit')}
          </Button>
        </div>
      )}
    </section>
  )
}

function SystemRow({ ad }: { ad: SystemAdRead }) {
  const { t } = useTranslation()
  const p = PALETTES[ad.palette]
  const style = {
    live: STATUS_STYLE.approved,
    upcoming: STATUS_STYLE.pending,
    ended: STATUS_STYLE.withdrawn,
  }[ad.state]
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-4">
      <span
        className="mt-1 h-10 w-3 shrink-0 rounded-sm"
        style={{ background: `linear-gradient(${p.c1} 0 50%, ${p.c2} 50% 65%, ${p.base} 65%)` }}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">
            {ad.kind === 'champion' ? t('ads.council.championAd', { name: ad.title }) : ad.title}
          </span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
            {t(`ads.council.kind.${ad.kind}`)}
          </span>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', style)}>
            {t(`ads.council.state.${ad.state}`)}
          </span>
        </div>
        {ad.line && <p className="text-sm">{ad.line}</p>}
        <p className="text-xs text-muted-foreground">
          {t('ads.council.systemMeta', { from: ad.show_from, to: ad.show_to })}
          {` · ${t(ad.kind === 'champion' ? 'ads.council.statsChampion' : 'ads.council.statsNotice', {
            seen: ad.seen,
            dismissed: ad.dismissed,
            cheers: ad.cheers,
          })}`}
        </p>
      </div>
    </div>
  )
}

function AdRow({ ad, canReview }: { ad: AdManaged; canReview: boolean }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const done = (msg: string) => () => {
    void queryClient.invalidateQueries({ queryKey: COUNCIL_ADS_KEY })
    void queryClient.invalidateQueries({ queryKey: HOME_ADS_KEY })
    void queryClient.invalidateQueries({ queryKey: COUNCIL_KEY }) // the waiting count and dot
    toast.success(t(msg))
  }
  const review = useMutation({
    mutationFn: ({ action, note }: { action: 'approve' | 'reject' | 'remove'; note?: string }) =>
      reviewAd(ad.id, action, note),
    onSuccess: (_, v) => done(`ads.council.did.${v.action}`)(),
    onError: (e: Error) => toast.error(e.message),
  })
  const withdraw = useMutation({
    mutationFn: () => withdrawAd(ad.id),
    onSuccess: done('ads.council.did.withdraw'),
    onError: (e: Error) => toast.error(e.message),
  })
  const ask = (action: 'reject' | 'remove') => {
    const note = window.prompt(t(`ads.council.ask.${action}`))
    if (note === null) return
    review.mutate({ action, note: note.trim().slice(0, 200) })
  }
  const busy = review.isPending || withdraw.isPending
  const days =
    ad.starts_on && (ad.starts_on === ad.ends_on ? ad.starts_on : `${ad.starts_on} – ${ad.ends_on}`)
  const p = PALETTES[ad.palette]

  return (
    <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-border/60 bg-card p-4">
      <span
        className="mt-1 h-10 w-3 shrink-0 rounded-sm"
        style={{ background: `linear-gradient(${p.c1} 0 50%, ${p.c2} 50% 65%, ${p.base} 65%)` }}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{ad.event_title || t('council.stars.unnamed')}</span>
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_STYLE[ad.status])}>
            {ad.live ? t('ads.council.live') : t(`ads.status.${ad.status}`)}
          </span>
          {ad.status === 'approved' && !ad.reviewed_by && (
            <span className="text-xs text-muted-foreground">{t('ads.council.noReview')}</span>
          )}
        </div>
        <p className="text-sm">{ad.line}</p>
        <p className="text-xs text-muted-foreground">
          {t('ads.council.meta', {
            who: ad.created_by?.display_name ?? '—',
            from: ad.show_from,
            days: days ?? '—',
          })}
          {ad.seen > 0 &&
            ` · ${t('ads.council.stats', { seen: ad.seen, dismissed: ad.dismissed, cheers: ad.cheers })}`}
        </p>
        {ad.review_note && (
          <p className="text-xs text-muted-foreground">
            {t('ads.council.note', { who: ad.reviewed_by?.display_name ?? '—', note: ad.review_note })}
          </p>
        )}
        {ad.reports.length > 0 && (
          <ul className="list-inside list-disc text-xs text-red-700 dark:text-red-300">
            {ad.reports.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {canReview && (ad.status === 'pending' || ad.status === 'hidden') && (
          <Button size="sm" disabled={busy} onClick={() => review.mutate({ action: 'approve' })}>
            <Check className="size-4" />
            {t(ad.status === 'hidden' ? 'ads.council.restore' : 'ads.council.approve')}
          </Button>
        )}
        {canReview && ad.status === 'pending' && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => ask('reject')}>
            <X className="size-4" />
            {t('ads.council.reject')}
          </Button>
        )}
        {canReview && (ad.status === 'approved' || ad.status === 'hidden') && (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={busy}
            onClick={() => ask('remove')}
          >
            <EyeOff className="size-4" />
            {t('ads.council.remove')}
          </Button>
        )}
        {ad.mine && ['pending', 'approved', 'hidden'].includes(ad.status) && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => confirm(t('ads.council.withdrawConfirm')) && withdraw.mutate()}
          >
            <Undo2 className="size-4" />
            {t('ads.council.withdraw')}
          </Button>
        )}
      </div>
    </div>
  )
}

// 同学的申请: students promoting their own polls and discussions (migration 0045). The AI looks
// first; anyone on the council decides the ones it wasn't sure about, takes one down, or puts back
// one the AI turned down.
function StudentAds({ ads }: { ads: StudentAd[] }) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const waiting = ads.filter((a) => a.status === 'pending' || a.status === 'hidden')
  const rest = ads.filter((a) => !waiting.includes(a))
  const shown = all ? rest : rest.slice(0, RECENT)
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">
          {t('ads.students.title')}
          {waiting.length > 0 && (
            <span className="ml-2 rounded-full bg-rose-500 px-2 py-0.5 align-middle text-xs font-medium text-white">
              {t('ads.students.waiting', { count: waiting.length })}
            </span>
          )}
        </h2>
        <p className="text-xs text-muted-foreground">{t('ads.students.hint')}</p>
      </div>
      {ads.length === 0 && <p className="text-sm text-muted-foreground">{t('ads.students.none')}</p>}
      {[...waiting, ...shown].map((a) => (
        <StudentRow key={a.id} ad={a} />
      ))}
      {rest.length > RECENT && (
        <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
          {t(all ? 'ads.students.fewer' : 'ads.students.all', { count: rest.length })}
        </Button>
      )}
    </section>
  )
}

function StudentRow({ ad }: { ad: StudentAd }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const review = useMutation({
    mutationFn: ({ action, note }: { action: 'approve' | 'reject' | 'remove'; note?: string }) =>
      reviewStudentAd(ad.id, action, note),
    onSuccess: (_, v) => {
      void queryClient.invalidateQueries({ queryKey: COUNCIL_ADS_KEY })
      void queryClient.invalidateQueries({ queryKey: HOME_ADS_KEY })
      void queryClient.invalidateQueries({ queryKey: COUNCIL_KEY })
      toast.success(t(`ads.council.did.${v.action}`))
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const ask = (action: 'reject' | 'remove') => {
    const note = window.prompt(t(`ads.students.ask.${action}`))
    if (note === null) return
    review.mutate({ action, note: note.trim().slice(0, 200) })
  }
  const p = PALETTES[ad.palette]
  const byAi = !ad.reviewed_by
  const state = ad.live
    ? t('ads.council.live')
    : ad.queue_ahead !== null
      ? t('ads.students.queued', { count: ad.queue_ahead })
      : ad.ended && ad.status === 'approved'
        ? t('ads.status.ended')
        : t(`ads.status.${ad.status}`)
  const ai = ad.ai_verdict ?? 'none'
  return (
    <div className="flex flex-wrap items-start gap-3 rounded-2xl border border-border/60 bg-card p-4">
      <span
        className="mt-1 h-10 w-3 shrink-0 rounded-sm"
        style={{ background: `linear-gradient(${p.c1} 0 50%, ${p.c2} 50% 65%, ${p.base} 65%)` }}
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/forum/${ad.post_id}`} className="font-semibold hover:underline">
            {ad.post_title || t('ads.students.gone')}
          </Link>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
            {t(`ads.students.kind.${ad.kind}`)}
          </span>
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              ad.live ? STATUS_STYLE.approved : STATUS_STYLE[ad.ended ? 'ended' : ad.status],
            )}
          >
            {state}
          </span>
          <span className={cn('rounded-full px-2 py-0.5 text-xs', AI_STYLE[ai])}>
            {t(`ads.students.ai.${ai}`)}
          </span>
        </div>
        <p className="text-sm">{ad.line || <span className="text-muted-foreground">{t('ads.students.noLine')}</span>}</p>
        <p className="text-xs text-muted-foreground">
          {t('ads.students.meta', {
            who: ad.created_by?.display_name ?? '—',
            days: ad.days,
            n: ad.month_count,
          })}
          {ad.show_from && ` · ${ad.show_from} – ${ad.show_to}`}
          {ad.seen > 0 &&
            ` · ${t('ads.council.statsNotice', { seen: ad.seen, dismissed: ad.dismissed })}`}
        </p>
        {ad.ai_note && (
          <p className="text-xs text-muted-foreground">{t('ads.students.aiNote', { note: ad.ai_note })}</p>
        )}
        {ad.reviewed_by && (
          <p className="text-xs text-muted-foreground">
            {ad.review_note
              ? t('ads.council.note', { who: ad.reviewed_by.display_name, note: ad.review_note })
              : t('ads.students.decidedBy', { who: ad.reviewed_by.display_name })}
          </p>
        )}
        {ad.reports.length > 0 && (
          <ul className="list-inside list-disc text-xs text-red-700 dark:text-red-300">
            {ad.reports.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {(ad.status === 'pending' || ad.status === 'hidden') && (
          <Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ action: 'approve' })}>
            <Check className="size-4" />
            {t(ad.status === 'hidden' ? 'ads.council.restore' : 'ads.council.approve')}
          </Button>
        )}
        {ad.status === 'pending' && (
          <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => ask('reject')}>
            <X className="size-4" />
            {t('ads.council.reject')}
          </Button>
        )}
        {ad.status === 'rejected' && byAi && (
          <Button
            size="sm"
            variant="outline"
            disabled={review.isPending}
            onClick={() => confirm(t('ads.students.overturnConfirm')) && review.mutate({ action: 'approve' })}
          >
            <RotateCcw className="size-4" />
            {t('ads.students.overturn')}
          </Button>
        )}
        {(ad.status === 'hidden' || (ad.status === 'approved' && !ad.ended)) && (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={review.isPending}
            onClick={() => ask('remove')}
          >
            <EyeOff className="size-4" />
            {t('ads.council.remove')}
          </Button>
        )}
      </div>
    </div>
  )
}
