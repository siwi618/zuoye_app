import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { listPosts, type PollState } from '@/api/forum'
import { PostCard } from '@/components/plaza/PostCard'
import { PlazaEmpty, PlazaError, PlazaGrid, PlazaLoading } from '@/components/plaza/PlazaGrid'
import { cn } from '@/lib/utils'

const STATES: PollState[] = ['open', 'closed', 'voted', 'mine']

// 请求广场 › 投票: open, closed, voted or started by me, newest first, narrowed by the search box.
export function PollsPanel({ q }: { q: string }) {
  const { t } = useTranslation()
  const [state, setState] = useState<PollState>('open')

  const query = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['forum-posts', { kind: 'poll', state, q }],
    queryFn: () => listPosts({ poll_state: state, sort: 'new', q: q || undefined }),
    // Only polls, even from a backend that doesn't know the filter yet (mid-deploy).
    select: (posts) => posts.filter((p) => p.kind === 'poll' && p.poll),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 rounded-2xl border border-border/60 bg-card/70 p-3 shadow-soft backdrop-blur">
        {STATES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={state === value}
            onClick={() => setState(value)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              state === value
                ? 'bg-violet-100 text-violet-800'
                : 'text-muted-foreground hover:bg-secondary',
            )}
          >
            {t(`poll.state.${value}`)}
          </button>
        ))}
      </div>

      {query.isLoading ? (
        <PlazaLoading />
      ) : query.isError ? (
        <PlazaError error={query.error} />
      ) : (query.data?.length ?? 0) === 0 ? (
        <PlazaEmpty searching={!!q} fallback={t('poll.empty')} />
      ) : (
        <PlazaGrid>
          {query.data!.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </PlazaGrid>
      )}
    </div>
  )
}
