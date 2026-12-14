import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { acceptRequest, listRequests, type RequestRead } from '@/api/requests'

const WAITING_LIMIT = 10

// When something happened, in words: 「12 分钟前」, 「3 hours ago」, 「昨天」.
function ago(iso: string, lng: string): string {
  const seconds = (Date.parse(iso) - Date.now()) / 1000
  const abs = Math.abs(seconds)
  const rtf = new Intl.RelativeTimeFormat(lng, { numeric: 'auto' })
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour')
  return rtf.format(Math.round(seconds / 86400), 'day')
}

// 请求广场 › 全部: a row across the top of the newest requests nobody has taken yet (not the
// caller's own), each with 接单 right on it. Hidden when there are none, or while searching (the
// grid below then shows open requests too).
export function WaitingStrip() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [taking, setTaking] = useState<RequestRead | null>(null)

  const query = useQuery({
    queryKey: ['requests', { status: 'open', exclude_mine: true, limit: WAITING_LIMIT }],
    queryFn: () =>
      listRequests({ status: 'open', exclude_mine: true, hide_cancelled: true, limit: WAITING_LIMIT }),
  })

  const accept = useMutation({
    mutationFn: (id: string) => acceptRequest(id),
    onSuccess: (r) => {
      toast.success(t('request.accept'))
      void queryClient.invalidateQueries({ queryKey: ['requests'] })
      setTaking(null)
      navigate(`/requests/${r.id}`)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })

  const rows = query.data ?? []
  if (rows.length === 0) return null
  const lng = i18n.language.startsWith('zh') ? 'zh-CN' : 'en'

  return (
    <section className="rounded-3xl border border-brand-200 bg-gradient-to-br from-brand-50 to-card p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 className="text-lg font-semibold whitespace-nowrap">{t('plaza.waiting')}</h2>
        <span className="rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">
          {rows.length}
        </span>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {t('plaza.waitingHint')}
        </span>
        <Link
          to="/plaza?type=request"
          className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
        >
          {t('plaza.seeAllRequests')}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>

      <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1">
        {rows.map((r) => (
          <div
            key={r.id}
            className="relative flex w-56 shrink-0 snap-start flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-3.5 transition-colors hover:border-primary/40 sm:w-60"
          >
            <Link
              to={`/requests/${r.id}`}
              className="text-sm font-semibold leading-snug after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
            >
              {t(`subjects.${r.subject}`, { defaultValue: r.subject })}
              {r.topic ? <span className="font-normal text-muted-foreground"> · {r.topic}</span> : null}
            </Link>
            <p className="line-clamp-2 text-xs text-muted-foreground">{r.description}</p>
            <div className="mt-auto flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-1 text-xs text-muted-foreground">
              <span>{t(`grades.${r.grade}`, { defaultValue: r.grade })}</span>
              <span>·</span>
              <span>{t(`request.${r.mode}`)}</span>
              <span>·</span>
              <span>{ago(r.created_at, lng)}</span>
              {/* Above the card-wide link, so it takes the request instead of opening it. */}
              <Button
                size="sm"
                className="relative z-10 ml-auto h-7 rounded-full px-3 text-xs"
                onClick={() => setTaking(r)}
              >
                {t('plaza.take')}
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={!!taking} onOpenChange={(o) => !o && !accept.isPending && setTaking(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('plaza.takeTitle')}</DialogTitle>
            <DialogDescription>
              {taking &&
                `${t(`subjects.${taking.subject}`, { defaultValue: taking.subject })}${
                  taking.topic ? ` · ${taking.topic}` : ''
                } — ${taking.requester.display_name}`}
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t('plaza.takeBody')}</p>
          <DialogFooter>
            <Button variant="outline" disabled={accept.isPending} onClick={() => setTaking(null)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={accept.isPending} onClick={() => taking && accept.mutate(taking.id)}>
              {accept.isPending ? '…' : t('plaza.take')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
