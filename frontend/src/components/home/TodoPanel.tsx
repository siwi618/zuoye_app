import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { HandHelping, Star, Vote, type LucideIcon } from 'lucide-react'
import { listPosts, type PostRead } from '@/api/forum'
import { listRequests, type RequestRead } from '@/api/requests'
import { timeLeft } from '@/lib/poll'
import { ago, intlLocale } from '@/lib/time'
import { cn } from '@/lib/utils'

// A request counts as news on the home page for this long after someone took it.
const ACCEPTED_NEWS_MS = 3 * 24 * 3600_000
// The caller's own polls show here once they close within this.
const POLL_SOON_MS = 24 * 3600_000
const MAX_ROWS = 5

interface Row {
  key: string
  Icon: LucideIcon
  tone: string
  text: React.ReactNode
  hint?: string
  to: string
  action: string
  primary?: boolean
}

const what = (r: RequestRead, t: TFunction) =>
  `${t(`subjects.${r.subject}`, { defaultValue: r.subject })}${r.topic ? ` · ${r.topic}` : ''}`

const recentlyTaken = (r: RequestRead) =>
  !!r.accepted_at && Date.now() - Date.parse(r.accepted_at) < ACCEPTED_NEWS_MS

const closingSoon = (p: PostRead) =>
  !!p.poll && !p.poll.closed && Date.parse(p.poll.closes_at) - Date.now() < POLL_SOON_MS

// 「要你处理的」 on the home page: requests the caller still has to rate (the pink 待评价 reminder
// lives here on this page), their requests someone took in the last three days, and their polls
// closing within a day. Not shown when there's nothing.
export function TodoPanel() {
  const { t, i18n } = useTranslation()
  const lng = intlLocale(i18n.language)

  // Same query as the pink reminder on other pages, so they share one answer.
  const toRate = useQuery({
    queryKey: ['pending-reviews'],
    queryFn: () =>
      listRequests({ status: 'completed', mine: true, awaiting_review: true, limit: 50 }),
    staleTime: 60_000,
  })
  const taken = useQuery({
    queryKey: ['requests', { status: 'accepted', mine: true, limit: 20 }],
    queryFn: () => listRequests({ status: 'accepted', mine: true, limit: 20 }),
  })
  const myPolls = useQuery({
    queryKey: ['forum-posts', { home: 'my-polls' }],
    queryFn: () => listPosts({ poll_state: 'mine', sort: 'new', limit: 30 }),
  })

  const rows: Row[] = [
    ...(toRate.data ?? []).map((r) => ({
      key: `rate-${r.id}`,
      Icon: Star,
      tone: 'bg-pink-100 text-pink-600 dark:bg-pink-900/40 dark:text-pink-200',
      text: t('dashboard.todo.rate', { what: what(r, t), name: r.helper?.display_name ?? '' }),
      to: `/requests/${r.id}`,
      action: t('dashboard.todo.rateAction'),
      primary: true,
    })),
    ...(taken.data ?? [])
      .filter(recentlyTaken)
      .map((r) => ({
        key: `taken-${r.id}`,
        Icon: HandHelping,
        tone: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200',
        text: t('dashboard.todo.taken', { what: what(r, t), name: r.helper?.display_name ?? '' }),
        hint: `${ago(r.accepted_at!, lng)} · ${t('dashboard.todo.takenHint')}`,
        to: `/requests/${r.id}`,
        action: t('dashboard.todo.look'),
      })),
    ...(myPolls.data ?? [])
      .filter(closingSoon)
      .map((p) => ({
        key: `poll-${p.id}`,
        Icon: Vote,
        tone: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-200',
        text: t('dashboard.todo.poll', { title: p.title, left: timeLeft(p.poll!, t) }),
        hint: p.poll!.voter_count
          ? t('poll.voters', { count: p.poll!.voter_count })
          : t('poll.votersNone'),
        to: `/forum/${p.id}`,
        action: t('dashboard.todo.pollAction'),
      })),
  ]
  if (rows.length === 0) return null
  const shown = rows.slice(0, MAX_ROWS)

  return (
    <section className="rounded-3xl border border-border/70 bg-card p-4 shadow-soft sm:p-5">
      <div className="mb-2 flex items-center gap-2.5">
        <h2 className="text-lg font-semibold">{t('dashboard.todo.title')}</h2>
        <span className="rounded-full bg-rose-500 px-2 text-xs font-bold text-white">{rows.length}</span>
      </div>
      <ul className="divide-y divide-border/70">
        {shown.map(({ key, Icon, tone, text, hint, to, action, primary }) => (
          <li key={key} className="flex items-center gap-3 py-2.5">
            <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', tone)}>
              <Icon className="size-4.5" />
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="line-clamp-2">{text}</p>
              {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
            </div>
            <Link
              to={to}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors',
                primary
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'border border-border hover:bg-secondary',
              )}
            >
              {action}
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > MAX_ROWS && (
        <p className="pt-2 text-xs text-muted-foreground">
          {t('dashboard.todo.more', { count: rows.length - MAX_ROWS })}{' '}
          <Link to="/my-requests" className="font-medium text-brand-700 hover:underline">
            {t('dashboard.todo.moreLink')}
          </Link>
        </p>
      )}
    </section>
  )
}
