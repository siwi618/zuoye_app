import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { listRequests, type RequestRead, type RequestStatus } from '@/api/requests'
import { RequestCard } from '@/components/RequestCard'
import { PlazaEmpty, PlazaError, PlazaGrid, PlazaLoading } from '@/components/plaza/PlazaGrid'
import { SUBJECT_OPTIONS, GRADE_OPTIONS } from '@/lib/constants'

const ANY = '__any__'

// With every status shown: waiting first, then taken, then finished; newest first within each.
// (The list comes newest first, and the sort keeps that order within a status.)
const STATUS_ORDER: Record<string, number> = { open: 0, accepted: 1, completed: 2 }
const byStatus = (rows: RequestRead[]) =>
  [...rows].sort((a, b) => (STATUS_ORDER[a.status] ?? 3) - (STATUS_ORDER[b.status] ?? 3))

// 请求广场 › 求助: what used to be 浏览请求, with its status, subject and grade filters, now also
// narrowed by the search box above.
export function RequestsPanel({ q, qSubjects }: { q: string; qSubjects: string[] }) {
  const { t } = useTranslation()
  // ?status=completed etc. preselects the filter (used by the dashboard's "view all" links).
  const [params] = useSearchParams()
  const [statusFilter, setStatusFilter] = useState<RequestStatus | typeof ANY>(() => {
    const s = params.get('status')
    return s === 'accepted' || s === 'completed' ? s : 'open'
  })
  const [subject, setSubject] = useState<string>(ANY)
  const [grade, setGrade] = useState<string>(ANY)

  const query = useQuery({
    // Keep showing the current results while a new filter loads.
    placeholderData: keepPreviousData,
    queryKey: ['requests', { statusFilter, subject, grade, q, qSubjects }],
    queryFn: () =>
      listRequests({
        status: statusFilter === ANY ? undefined : statusFilter,
        subject: subject === ANY ? undefined : subject,
        grade: grade === ANY ? undefined : grade,
        q: q || undefined,
        q_subject: q ? qSubjects : undefined,
        // Cancelled requests are only shown to their owner, under My Requests.
        hide_cancelled: true,
      }),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/60 bg-card/70 p-3 shadow-soft backdrop-blur">
        <span className="ml-1 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Filter className="size-3.5" />
          {t('dashboard.filterStatus')}
        </span>
        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as RequestStatus | typeof ANY)}
        >
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t('dashboard.filterAnyStatus')}</SelectItem>
            <SelectItem value="open">{t('status.open')}</SelectItem>
            <SelectItem value="accepted">{t('status.accepted')}</SelectItem>
            <SelectItem value="completed">{t('status.completed')}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder={t('dashboard.filterAnySubject')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t('dashboard.filterAnySubject')}</SelectItem>
            {SUBJECT_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>
                {t(`subjects.${s}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={grade} onValueChange={setGrade}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder={t('dashboard.filterAnyGrade')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>{t('dashboard.filterAnyGrade')}</SelectItem>
            {GRADE_OPTIONS.map((g) => (
              <SelectItem key={g} value={g}>
                {t(`grades.${g}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {(statusFilter !== 'open' || subject !== ANY || grade !== ANY) && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-muted-foreground"
            onClick={() => {
              setStatusFilter('open')
              setSubject(ANY)
              setGrade(ANY)
            }}
          >
            {t('common.cancel')}
          </Button>
        )}
      </div>

      {query.isLoading ? (
        <PlazaLoading />
      ) : query.isError ? (
        <PlazaError error={query.error} />
      ) : (query.data?.length ?? 0) === 0 ? (
        <PlazaEmpty searching={!!q} fallback={t('dashboard.filterEmpty')} />
      ) : (
        <PlazaGrid>
          {byStatus(query.data!).map((r) => (
            <RequestCard key={r.id} request={r} />
          ))}
        </PlazaGrid>
      )}
    </div>
  )
}
