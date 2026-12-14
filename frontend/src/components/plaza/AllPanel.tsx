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
import { listPosts, type PostRead, type TimeRange } from '@/api/forum'
import { listRequests, type RequestRead } from '@/api/requests'
import { RequestCard } from '@/components/RequestCard'
import { PostCard } from '@/components/plaza/PostCard'
import { WaitingStrip } from '@/components/plaza/WaitingStrip'
import { PlazaEmpty, PlazaError, PlazaGrid, PlazaLoading } from '@/components/plaza/PlazaGrid'

const LIMIT = 50

type Item = { kind: 'request'; row: RequestRead } | { kind: 'discussion'; row: PostRead }

const isFinished = (item: Item) => item.kind === 'request' && item.row.status === 'completed'

// 请求广场 › 全部: 「等人帮忙」 across the top, then requests, discussions and polls together, newest first,
// finished requests last. Open requests live in the strip only, so the grid has the taken and
// finished ones; while searching the strip hides and the grid takes open ones too. Newest first is
// the only order: requests have no views to rank by, so "hottest" across both would mean nothing.
export function AllPanel({ q, qSubjects }: { q: string; qSubjects: string[] }) {
  const { t } = useTranslation()
  const [range, setRange] = useState<TimeRange>('all')
  const searching = !!q

  const requests = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['requests', { plaza: 'all', range, q, qSubjects }],
    queryFn: () =>
      listRequests({
        status: searching ? ['open', 'accepted', 'completed'] : ['accepted', 'completed'],
        range,
        q: q || undefined,
        q_subject: searching ? qSubjects : undefined,
        limit: LIMIT,
      }),
  })
  const posts = useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['forum-posts', { plaza: 'all', range, q }],
    queryFn: () => listPosts({ sort: 'new', range, q: q || undefined, limit: LIMIT }),
  })

  const items: Item[] = [
    ...(requests.data ?? []).map((row) => ({ kind: 'request' as const, row })),
    ...(posts.data ?? []).map((row) => ({ kind: 'discussion' as const, row })),
  ]
    // Finished requests can't be taken or helped with any more: they go last, newest first.
    .sort(
      (a, b) =>
        Number(isFinished(a)) - Number(isFinished(b)) ||
        Date.parse(b.row.created_at) - Date.parse(a.row.created_at),
    )
    .slice(0, LIMIT)

  return (
    <div className="space-y-6">
      {!searching && <WaitingStrip />}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card/70 p-3 shadow-soft backdrop-blur">
        <span className="ml-1 text-sm font-medium text-muted-foreground">{t('forum.sortNew')}</span>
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

      {requests.isLoading || posts.isLoading ? (
        <PlazaLoading />
      ) : requests.isError || posts.isError ? (
        <PlazaError error={requests.error ?? posts.error} />
      ) : items.length === 0 ? (
        <PlazaEmpty searching={searching} fallback={t('plaza.empty')} />
      ) : (
        <PlazaGrid>
          {items.map((item) =>
            item.kind === 'request' ? (
              <RequestCard key={`r-${item.row.id}`} request={item.row} />
            ) : (
              <PostCard key={`p-${item.row.id}`} post={item.row} />
            ),
          )}
        </PlazaGrid>
      )}
    </div>
  )
}
