import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Megaphone, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  COUNCIL_ADS_KEY,
  HOME_ADS_KEY,
  getPromote,
  promote,
  promoteKey,
  withdrawStudentAd,
  type HomeAd,
  type PromoteState,
  type StudentAd,
} from '@/api/ads'
import type { PostRead } from '@/api/forum'
import { PALETTES, POST_PALETTES } from '@/lib/adPalettes'
import { cn } from '@/lib/utils'
import { AdBanner } from './AdBanner'

const LINE_MAX = 60

// The line a student's ad shows when they leave it empty (services/ads.py _fallback_line).
function fallbackLine(post: PostRead): string {
  const text = post.poll
    ? post.poll.options.map((o) => o.label).join(' / ')
    : (post.body.split('\n').find((l) => l.trim()) ?? '').trim()
  return text.length <= LINE_MAX ? text : `${text.slice(0, LINE_MAX - 1)}…`
}

// 「推广到主页」 on the author's own poll or discussion (migration 0045): a button, or the state of
// the ad they put in (waiting, in the queue, up), with 「撤回」.
export function PromoteButton({ post }: { post: PostRead }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const state = useQuery({ queryKey: promoteKey(post.id), queryFn: () => getPromote(post.id), retry: false })
  if (!state.data) return null // loading, or an older backend: nothing
  const s = state.data
  const c = s.current
  const active = c && ['pending', 'approved', 'hidden'].includes(c.status) && !c.ended

  if (active) return <PromoteStatus ad={c} />
  const last = c && (c.status === 'rejected' || c.status === 'removed') ? c : null
  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" className="gap-1.5" disabled={!!s.blocked} onClick={() => setOpen(true)}>
        <Megaphone className="size-4" />
        {t('ads.promote.button')}
      </Button>
      {s.blocked && s.blocked !== 'taken' && (
        <span className="text-xs text-muted-foreground">{t(`ads.promote.blocked.${s.blocked}`)}</span>
      )}
      {!s.blocked && last && (
        <span className="max-w-72 text-right text-xs text-muted-foreground">
          {t('ads.promote.lastNo', { note: last.review_note || (last.ai_verdict === 'reject' ? last.ai_note : '') || '—' })}
        </span>
      )}
      {open && <PromoteDialog post={post} state={s} onClose={() => setOpen(false)} />}
    </div>
  )
}

function statusText(ad: StudentAd, t: TFunction): string {
  if (ad.status === 'pending') return t('ads.promote.state.pending')
  if (ad.status === 'hidden') return t('ads.promote.state.hidden')
  if (ad.live) return t('ads.promote.state.live', { to: ad.show_to?.slice(5) })
  return t('ads.promote.state.queued', { count: ad.queue_ahead ?? 0 })
}

function PromoteStatus({ ad }: { ad: StudentAd }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const withdraw = useMutation({
    mutationFn: () => withdrawStudentAd(ad.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: promoteKey(ad.post_id) })
      void queryClient.invalidateQueries({ queryKey: HOME_ADS_KEY })
      toast.success(t('ads.council.did.withdraw'))
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const tone = ad.live
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
    : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium', tone)}
        >
          <Megaphone className="size-3.5" />
          {statusText(ad, t)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          {t(`ads.promote.explain.${ad.status === 'approved' ? (ad.live ? 'live' : 'queued') : ad.status}`, {
            days: ad.days,
            from: ad.show_from,
            to: ad.show_to,
          })}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={withdraw.isPending}
          onSelect={() => confirm(t('ads.promote.withdrawConfirm')) && withdraw.mutate()}
        >
          <Undo2 className="size-4" />
          {t('ads.council.withdraw')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function PromoteDialog({
  post,
  state,
  onClose,
}: {
  post: PostRead
  state: PromoteState
  onClose: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [line, setLine] = useState('')
  const [palette, setPalette] = useState<(typeof POST_PALETTES)[number]>('dusk')
  const [days, setDays] = useState(state.max_days)
  const [refused, setRefused] = useState<string | null>(null)
  const fallback = fallbackLine(post)

  const send = useMutation({
    mutationFn: () => promote({ post_id: post.id, line: line.trim(), palette, days }),
    onSuccess: (ad) => {
      void queryClient.invalidateQueries({ queryKey: promoteKey(post.id) })
      void queryClient.invalidateQueries({ queryKey: HOME_ADS_KEY })
      void queryClient.invalidateQueries({ queryKey: COUNCIL_ADS_KEY })
      if (ad.status === 'rejected') {
        setRefused(ad.ai_note || t('ads.promote.refusedNoReason'))
        return
      }
      toast.success(
        t(ad.status === 'approved' ? 'ads.promote.sentPass' : 'ads.promote.sentCouncil'),
        ad.status === 'approved' ? { description: t('ads.promote.sentPassHint') } : undefined,
      )
      onClose()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const poll = post.poll
  const total = poll ? poll.options.reduce((n, o) => n + (o.vote_count ?? 0), 0) || 1 : 1
  const preview: HomeAd = {
    id: 'preview',
    kind: post.kind,
    title: post.title,
    line: line.trim() || fallback,
    link: `/forum/${post.id}`,
    palette,
    starts_on: null,
    ends_on: null,
    champion: null,
    cheers: 0,
    cheered: false,
    author: { display_name: post.author.display_name, avatar_url: post.author.avatar_url },
    poll: poll
      ? {
          voter_count: poll.voter_count,
          closes_at: poll.ended_early_at ?? poll.closes_at,
          multi: poll.multi,
          shares: poll.options.map((o) => Math.round(((o.vote_count ?? 0) / total) * 100) / 100),
        }
      : null,
    discussion: poll
      ? null
      : { tag: post.tag, replies: post.comment_count, likes: post.like_count, views: post.view_count },
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="size-5 text-brand-600" />
            {t('ads.promote.title')}
          </DialogTitle>
          <DialogDescription>{t('ads.promote.desc', { count: state.month_left })}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <label className="space-y-1.5 text-sm sm:col-span-2">
            <span className="flex font-medium">
              {t('ads.promote.line')}
              <span className="ml-auto text-xs font-normal text-muted-foreground">
                {line.length}/{LINE_MAX}
              </span>
            </span>
            <Input
              value={line}
              maxLength={LINE_MAX}
              placeholder={fallback || t('ads.promote.linePlaceholder')}
              onChange={(e) => {
                setLine(e.target.value)
                setRefused(null)
              }}
            />
            <span className="block text-xs text-muted-foreground">{t('ads.promote.lineHint')}</span>
          </label>
          <div className="space-y-1.5 text-sm">
            <span className="font-medium">{t('ads.council.palette')}</span>
            <div className="flex flex-wrap gap-2">
              {POST_PALETTES.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={palette === k}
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
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{t('ads.promote.days')}</span>
            <select
              value={days}
              onChange={(e) => setDays(+e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2"
            >
              {Array.from({ length: state.max_days }, (_, k) => k + 1).map((n) => (
                <option key={n} value={n}>
                  {t('ads.promote.daysN', { count: n })}
                </option>
              ))}
            </select>
            <span className="block text-xs text-muted-foreground">
              {t(poll ? 'ads.promote.daysPoll' : 'ads.promote.daysHint')}
            </span>
          </label>
        </div>

        <div className="space-y-2">
          <span className="text-xs text-muted-foreground">{t('ads.council.preview')}</span>
          <AdBanner key={palette} ads={[preview]} preview />
        </div>

        {refused && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
            <p className="font-medium">{t('ads.promote.refused')}</p>
            <p className="mt-1">{refused}</p>
            <p className="mt-1 text-xs opacity-80">{t('ads.promote.refusedHint')}</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button disabled={send.isPending} onClick={() => send.mutate()}>
            {send.isPending ? t('ads.promote.checking') : t('ads.promote.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
