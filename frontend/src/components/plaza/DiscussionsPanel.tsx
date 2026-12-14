import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { listPosts, type PostSort, type TimeRange } from '@/api/forum'
import { PostCard } from '@/components/plaza/PostCard'
import { PlazaEmpty, PlazaError, PlazaGrid, PlazaLoading } from '@/components/plaza/PlazaGrid'
import { FORUM_TAG_OPTIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'

const ANY = '__any__'

// 请求广场 › 讨论: what used to be 讨论区, with its sort, time range and topic filters, now also
// narrowed by the search box above.
export function DiscussionsPanel({ q }: { q: string }) {
  const { t } = useTranslation()
  const [tag, setTag] = useState<string>(ANY)
  const [sort, setSort] = useState<PostSort>('hot')
  const [range, setRange] = useState<TimeRange>('all')

  const query = useQuery({
    // Keep showing the current results while a new filter loads.
    placeholderData: keepPreviousData,
    queryKey: ['forum-posts', { kind: 'discussion', tag, sort, range, q }],
    queryFn: () =>
      listPosts({
        kind: 'discussion',
        tag: tag === ANY ? undefined : tag,
        sort,
        range,
        q: q || undefined,
      }),
    // Only discussions, even from a backend that doesn't know the filter yet (mid-deploy).
    select: (posts) => posts.filter((p) => p.kind !== 'poll'),
  })

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-2xl border border-border/60 bg-card/70 p-3 shadow-soft backdrop-blur">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={sort} onValueChange={(v) => setSort(v as PostSort)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hot">{t('forum.sortHot')}</SelectItem>
              <SelectItem value="new">{t('forum.sortNew')}</SelectItem>
              <SelectItem value="mine">{t('forum.sortMine')}</SelectItem>
            </SelectContent>
          </Select>

          <Select value={range} onValueChange={(v) => setRange(v as TimeRange)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('forum.rangeAll')}</SelectItem>
              <SelectItem value="day">{t('forum.rangeDay')}</SelectItem>
              <SelectItem value="week">{t('forum.rangeWeek')}</SelectItem>
              <SelectItem value="month">{t('forum.rangeMonth')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap gap-2">
          {[ANY, ...FORUM_TAG_OPTIONS].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setTag(value)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                tag === value
                  ? 'bg-brand-100 text-brand-700'
                  : 'text-muted-foreground hover:bg-secondary',
              )}
            >
              {value === ANY ? t('forum.anyTag') : t(`forumTags.${value}`)}
            </button>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <PlazaLoading />
      ) : query.isError ? (
        <PlazaError error={query.error} />
      ) : (query.data?.length ?? 0) === 0 ? (
        <PlazaEmpty searching={!!q} fallback={t('forum.empty')} />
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
