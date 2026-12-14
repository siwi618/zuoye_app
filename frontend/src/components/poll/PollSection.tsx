import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { BarChart3, Check, Clock, Download, Info, PieChart, Square, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { endPoll, votePoll, type PollOption, type PollRead, type PostRead } from '@/api/forum'
import { BadgeTag } from '@/components/BadgeTag'
import { MineChip } from '@/components/poll/MineChip'
import { PollPie } from '@/components/poll/PollPie'
import { downloadPollImage } from '@/components/poll/pollImage'
import { byVotes, closedAt, formatDeadline, share, timeLeft } from '@/lib/poll'
import { cn } from '@/lib/utils'

const FACES = 5

// The poll on its own page. Not voted (and not the author): pick and vote, results hidden. Voted,
// the author, or closed: results as bars (or a pie, single choice only), who chose what, and
// 「生成统计图」. The author can end it early.
export function PollSection({ post, poll, isAuthor }: { post: PostRead; poll: PollRead; isAuthor: boolean }) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const canVote = !poll.closed && !poll.my_choices
  // The author sees results without voting, and can switch to the ballot to vote too.
  const [balloting, setBalloting] = useState(canVote && !poll.results_visible)
  const [picked, setPicked] = useState<string[]>([])
  const [confirming, setConfirming] = useState(false)
  const [ending, setEnding] = useState(false)
  const [view, setView] = useState<'bar' | 'pie'>('bar')

  const settle = (updated: PostRead) => {
    queryClient.setQueryData(['forum-post', post.id], updated)
    void queryClient.invalidateQueries({ queryKey: ['forum-posts'] })
  }
  const vote = useMutation({
    mutationFn: () => votePoll(post.id, picked),
    onSuccess: (updated) => {
      toast.success(t('poll.voted'))
      setConfirming(false)
      setBalloting(false)
      settle(updated)
    },
    onError: (err) => {
      setConfirming(false)
      toast.error(err instanceof Error ? err.message : t('common.error'))
      void queryClient.invalidateQueries({ queryKey: ['forum-post', post.id] })
    },
  })
  const end = useMutation({
    mutationFn: () => endPoll(post.id),
    onSuccess: (updated) => {
      toast.success(t('poll.ended'))
      setEnding(false)
      settle(updated)
    },
    onError: (err) => {
      setEnding(false)
      toast.error(err instanceof Error ? err.message : t('common.error'))
    },
  })

  const toggle = (id: string) =>
    setPicked((prev) =>
      poll.multi
        ? prev.includes(id)
          ? prev.filter((x) => x !== id)
          : prev.length < poll.max_choices
            ? [...prev, id]
            : prev
        : [id],
    )
  const pickedLabels = poll.options.filter((o) => picked.includes(o.id)).map((o) => o.label)

  const when = formatDeadline(closedAt(poll), i18n.language)
  const showBallot = canVote && balloting
  const pie = view === 'pie' && !poll.multi

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-violet-200/70 bg-violet-50/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="font-medium text-violet-800">
          {poll.multi ? t('poll.multi') : t('poll.single')}
          {poll.multi && ` · ${t('poll.maxChoices', { count: poll.max_choices })}`}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-4" />
          {poll.closed
            ? `${poll.ended_early_at ? t('poll.endedEarly') : t('poll.closed')} · ${when}`
            : `${timeLeft(poll, t)} · ${t('poll.closesAt', { time: when })}`}
        </span>
        <span className="inline-flex items-center gap-1">
          <Users className="size-4" />
          {poll.voter_count ? t('poll.voters', { count: poll.voter_count }) : t('poll.votersNone')}
        </span>
      </div>

      {showBallot ? (
        <div className="space-y-3">
          <div className="space-y-2" role={poll.multi ? 'group' : 'radiogroup'}>
            {poll.options.map((o) => {
              const on = picked.includes(o.id)
              const full = poll.multi && !on && picked.length >= poll.max_choices
              return (
                <button
                  key={o.id}
                  type="button"
                  role={poll.multi ? 'checkbox' : 'radio'}
                  aria-checked={on}
                  disabled={full}
                  onClick={() => toggle(o.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl border-[1.5px] bg-card px-4 py-3 text-left text-[15px] transition-colors',
                    on ? 'border-violet-500 bg-violet-50' : 'border-border hover:border-violet-300',
                    full && 'cursor-not-allowed opacity-50 hover:border-border',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-5 shrink-0 place-items-center border-2',
                      poll.multi ? 'rounded-md' : 'rounded-full',
                      on ? 'border-violet-600 bg-violet-600 text-white' : 'border-muted-foreground/40',
                    )}
                  >
                    {on && (poll.multi ? <Check className="size-3.5" strokeWidth={3} /> : <span className="size-2 rounded-full bg-white" />)}
                  </span>
                  {o.label}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={picked.length === 0 || vote.isPending}
              onClick={() => setConfirming(true)}
              className="bg-violet-600 hover:bg-violet-700"
            >
              {picked.length === 0
                ? poll.multi
                  ? t('poll.pickSome', { count: poll.max_choices })
                  : t('poll.pickOne')
                : poll.multi
                  ? t('poll.voteForMany', { count: picked.length })
                  : t('poll.voteFor', { label: pickedLabels[0] })}
            </Button>
            {poll.results_visible ? (
              <Button variant="ghost" size="sm" onClick={() => setBalloting(false)}>
                {t('poll.seeResults')}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">
                {t('poll.hiddenUntilVote', { count: poll.voter_count })}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {canVote && isAuthor && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-violet-900">
              <Info className="size-4" />
              {t('poll.authorPeek')}
              <Button variant="outline" size="sm" className="h-7" onClick={() => setBalloting(true)}>
                {t('poll.voteToo')}
              </Button>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!poll.multi && (
              <div className="flex gap-1 rounded-full bg-card p-1 shadow-sm">
                {(['bar', 'pie'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors',
                      view === v ? 'bg-violet-100 text-violet-800' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {v === 'bar' ? <BarChart3 className="size-3.5" /> : <PieChart className="size-3.5" />}
                    {t(`poll.${v}`)}
                  </button>
                ))}
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              className="ml-auto gap-1.5"
              disabled={!poll.voter_count}
              onClick={async () => {
                const ok = await downloadPollImage(post, poll, pie ? 'pie' : 'bar', t, i18n.language)
                if (!ok) toast.error(t('common.error'))
              }}
            >
              <Download className="size-4" />
              {t('poll.download')}
            </Button>
          </div>

          {pie ? <PollPie poll={poll} /> : <PollBars poll={poll} />}
          {poll.multi && <p className="text-xs text-muted-foreground">{t('poll.multiNote')}</p>}
        </div>
      )}

      {isAuthor && !poll.closed && (
        <div className="flex flex-wrap items-center gap-3 border-t border-violet-200/70 pt-4">
          <Button variant="outline" size="sm" onClick={() => setEnding(true)} disabled={end.isPending}>
            <Square className="size-3.5" />
            {t('poll.end')}
          </Button>
          {poll.voter_count > 0 && <p className="text-xs text-muted-foreground">{t('poll.cantDelete')}</p>}
        </div>
      )}

      <Dialog open={confirming} onOpenChange={(o) => !vote.isPending && setConfirming(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('poll.confirmTitle')}</DialogTitle>
            <DialogDescription>
              {pickedLabels.length === 1
                ? t('poll.confirmOne', { label: pickedLabels[0] })
                : t('poll.confirmMany', { labels: pickedLabels.map((l) => `「${l}」`).join('、') })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={vote.isPending} onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
            <Button className="bg-violet-600 hover:bg-violet-700" disabled={vote.isPending} onClick={() => vote.mutate()}>
              {vote.isPending ? '…' : t('poll.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={ending} onOpenChange={(o) => !end.isPending && setEnding(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('poll.end')}</DialogTitle>
            <DialogDescription>{t('poll.endConfirm')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={end.isPending} onClick={() => setEnding(false)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={end.isPending} onClick={() => end.mutate()}>
              {end.isPending ? '…' : t('poll.end')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

// Most votes first; the caller's own picks are named, not only coloured.
function PollBars({ poll }: { poll: PollRead }) {
  const mine = new Set(poll.my_choices ?? [])
  return (
    <ul className="space-y-4">
      {byVotes(poll.options).map((o) => {
        const pct = share(o, poll)
        return (
          <li key={o.id} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 font-medium">
                {o.label}
                {mine.has(o.id) && <MineChip />}
              </span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                <VoteCount option={o} pct={pct} />
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-violet-100">
              {pct > 0 && (
                <div
                  className="h-full rounded-full bg-violet-600 transition-[width] duration-500"
                  style={{ width: `${Math.max(pct, 2)}%` }}
                />
              )}
            </div>
            <Voters option={o} />
          </li>
        )
      })}
    </ul>
  )
}

function VoteCount({ option, pct }: { option: PollOption; pct: number }) {
  const { t } = useTranslation()
  return (
    <>
      {t('poll.votes', { count: option.vote_count ?? 0 })} · {pct}%
    </>
  )
}

// Who chose an option: a few faces and 「等 N 人」, the whole list on request.
export function Voters({ option }: { option: PollOption }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const voters = option.voters
  if (!voters) return null
  if (voters.length === 0) return <p className="text-xs text-muted-foreground">{t('poll.noVoters')}</p>
  const name = (v: (typeof voters)[number]) => v.display_name ?? t('poll.deletedVoter')

  return (
    <div className="text-xs text-muted-foreground">
      {open ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {voters.map((v, i) => (
            <span
              key={v.id ?? `gone-${i}`}
              className={cn(
                'inline-flex items-center rounded-full border border-border/70 bg-card px-2 py-0.5',
                !v.display_name && 'italic',
              )}
            >
              {name(v)}
              <BadgeTag badge={v.worn_badge ?? null} className="ml-1" />
            </span>
          ))}
          <button type="button" className="font-medium text-violet-700 hover:underline" onClick={() => setOpen(false)}>
            {t('poll.hideVoters')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-full hover:text-foreground"
          aria-label={t('poll.showVoters', { count: voters.length })}
        >
          {/* One letter each: stacked faces overlap, two would be cut off. */}
          <span className="flex -space-x-1">
            {voters.slice(0, FACES).map((v, i) => (
              <span
                key={v.id ?? `gone-${i}`}
                title={name(v)}
                className={cn(
                  'grid size-6 place-items-center rounded-full text-[10px] font-semibold ring-2 ring-card',
                  v.display_name ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-500',
                )}
              >
                {v.display_name ? Array.from(v.display_name)[0].toUpperCase() : '?'}
              </span>
            ))}
          </span>
          <span>
            {voters
              .slice(0, voters.length > FACES ? 2 : FACES)
              .map(name)
              .join('、')}
            {voters.length > FACES ? ` ${t('poll.andMore', { count: voters.length - 2 })}` : ''}
          </span>
        </button>
      )}
    </div>
  )
}
