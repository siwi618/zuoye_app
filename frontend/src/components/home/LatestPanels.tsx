import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Heart, MessageCircle } from 'lucide-react'
import { listPosts, type PostRead } from '@/api/forum'
import { KindTag } from '@/components/plaza/KindTag'
import { timeLeft } from '@/lib/poll'
import { ago, intlLocale } from '@/lib/time'

const SHOWN = 3

function Panel({
  kind,
  title,
  allTo,
  allLabel,
  loading,
  empty,
  children,
}: {
  kind: 'poll' | 'discussion'
  title: string
  allTo: string
  allLabel: string
  loading: boolean
  empty: React.ReactNode | null
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  return (
    <section className="rounded-3xl border border-border/70 bg-card p-4 shadow-soft sm:p-5">
      <div className="mb-1 flex items-center gap-2">
        <KindTag kind={kind} />
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link
          to={allTo}
          className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          {allLabel}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
      {loading ? (
        <p className="py-4 text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : (
        (empty ?? <ul className="divide-y divide-border/70">{children}</ul>)
      )}
    </section>
  )
}

function Row({ post, meta }: { post: PostRead; meta: React.ReactNode }) {
  return (
    <li>
      <Link to={`/forum/${post.id}`} className="group block py-2.5">
        <p className="line-clamp-1 text-sm font-medium group-hover:text-brand-700">{post.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">{meta}</p>
      </Link>
    </li>
  )
}

function Empty({ text, to, action }: { text: string; to: string; action: string }) {
  return (
    <p className="py-4 text-sm text-muted-foreground">
      {text}{' '}
      <Link to={to} className="font-medium text-brand-700 hover:underline">
        {action}
      </Link>
    </p>
  )
}

// The bottom of the home page: three polls still open (the ones the caller hasn't voted in first,
// then the soonest to close) beside the three newest discussions. Side by side on a wide screen,
// one above the other on a phone.
export function LatestPanels() {
  const { t, i18n } = useTranslation()
  const lng = intlLocale(i18n.language)

  const polls = useQuery({
    queryKey: ['forum-posts', { home: 'open-polls' }],
    queryFn: () => listPosts({ poll_state: 'open', sort: 'new', limit: 30 }),
  })
  const discussions = useQuery({
    queryKey: ['forum-posts', { home: 'discussions' }],
    queryFn: () => listPosts({ kind: 'discussion', sort: 'new', limit: SHOWN }),
  })

  const openPolls = (polls.data ?? [])
    .filter((p) => p.poll && !p.poll.closed)
    .sort(
      (a, b) =>
        Number(!!a.poll!.my_choices) - Number(!!b.poll!.my_choices) ||
        Date.parse(a.poll!.closes_at) - Date.parse(b.poll!.closes_at),
    )
    .slice(0, SHOWN)
  const latest = (discussions.data ?? []).slice(0, SHOWN)

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel
        kind="poll"
        title={t('dashboard.polls.title')}
        allTo="/plaza?type=poll"
        allLabel={t('dashboard.polls.all')}
        loading={polls.isLoading}
        empty={
          openPolls.length === 0 ? (
            <Empty text={t('dashboard.polls.empty')} to="/polls/new" action={t('dashboard.polls.start')} />
          ) : null
        }
      >
        {openPolls.map((p) => (
          <Row
            key={p.id}
            post={p}
            meta={
              <>
                <span className="font-medium text-violet-700">
                  {p.poll!.multi ? t('poll.multi') : t('poll.single')}
                </span>
                <span>·</span>
                <span>{timeLeft(p.poll!, t)}</span>
                <span>·</span>
                <span>
                  {p.poll!.voter_count
                    ? t('poll.voters', { count: p.poll!.voter_count })
                    : t('poll.votersNone')}
                </span>
                <span>·</span>
                {p.poll!.my_choices ? (
                  <span>{t('poll.youVoted')}</span>
                ) : (
                  <b className="text-brand-700">{t('dashboard.polls.notVoted')}</b>
                )}
              </>
            }
          />
        ))}
      </Panel>

      <Panel
        kind="discussion"
        title={t('dashboard.discussions.title')}
        allTo="/plaza?type=discussion"
        allLabel={t('dashboard.discussions.all')}
        loading={discussions.isLoading}
        empty={
          latest.length === 0 ? (
            <Empty
              text={t('dashboard.discussions.empty')}
              to="/forum/new"
              action={t('dashboard.discussions.start')}
            />
          ) : null
        }
      >
        {latest.map((p) => (
          <Row
            key={p.id}
            post={p}
            meta={
              <>
                <span className="rounded bg-brand-50 px-1.5 text-brand-700">
                  {t(`forumTags.${p.tag}`, { defaultValue: p.tag })}
                </span>
                <span>{p.author.display_name}</span>
                <span>·</span>
                <span>{ago(p.created_at, lng)}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <Heart className="size-3" />
                  {p.like_count}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <MessageCircle className="size-3" />
                  {p.comment_count}
                </span>
              </>
            }
          />
        ))}
      </Panel>
    </div>
  )
}
