import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ClubLogo, CasTags } from '@/components/cas/ClubBits'
import { ManageSection } from '@/components/cas/ManageSection'
import {
  CAS_ME_KEY,
  CAS_TYPES,
  useCasMe,
  useClubs,
  withdrawClub,
  type CasType,
  type Club,
} from '@/api/cas'
import { cn } from '@/lib/utils'

const TABS = ['clubs', 'projects', 'manage'] as const

// CAS: 校内社团 and 项目展示 (?tab=projects; once 世界旅途 at ?tab=journeys, which still lands
// here; the clubs have no parameter), and for the CAS lead (migration 0036) 社团管理
// (?tab=manage), where club applications are approved.
export function Cas() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const me = useCasMe()
  const lead = !!me.data?.is_lead
  const tabs = TABS.filter((x) => x !== 'manage' || lead)
  const asked = params.get('tab') === 'journeys' ? 'projects' : params.get('tab')
  const tab = tabs.find((x) => x === asked) ?? 'clubs'

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{t('cas.title')}</h1>
          <p className="text-muted-foreground">{t('cas.subtitle')}</p>
        </div>
        {tab === 'clubs' && (
          <Link to="/cas/clubs/new">
            <Button>
              <Plus className="size-4" />
              {t('cas.apply.button')}
            </Button>
          </Link>
        )}
      </header>

      <div className="rounded-2xl border border-border/60 bg-card/70 p-3 shadow-soft backdrop-blur">
        <div className="flex flex-wrap gap-2">
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setParams(key === 'clubs' ? {} : { tab: key }, { replace: true })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                tab === key
                  ? 'bg-brand-100 text-brand-700'
                  : 'text-muted-foreground hover:bg-secondary',
              )}
            >
              {t(`cas.tabs.${key}`)}
              {key === 'manage' && !!me.data?.waiting && (
                <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
                  {me.data.waiting}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {tab === 'clubs' && <ClubsSection applications={me.data?.applications ?? []} />}
      {tab === 'projects' && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
          <p className="font-medium">{t('cas.tabs.projects')}</p>
          <p className="text-sm text-muted-foreground">{t('cas.soon.projects')}</p>
        </div>
      )}
      {tab === 'manage' && lead && <ManageSection />}
    </div>
  )
}

function ClubsSection({ applications }: { applications: Club[] }) {
  const { t, i18n } = useTranslation()
  const [archived, setArchived] = useState(false)
  const [type, setType] = useState<CasType | null>(null)
  const clubs = useClubs(archived)
  const shown = (clubs.data ?? []).filter((c) => !type || c.cas_types.includes(type))
  const chip = (active: boolean) =>
    cn(
      'rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition-colors',
      active
        ? 'bg-foreground text-background ring-foreground'
        : 'text-muted-foreground ring-border hover:bg-secondary',
    )

  return (
    <section className="space-y-5">
      {applications.length > 0 && <MyApplications applications={applications} />}

      <div className="flex flex-wrap items-center gap-1.5">
        {[null, ...CAS_TYPES].map((x) => (
          <button key={x ?? 'all'} type="button" className={chip(type === x)} onClick={() => setType(x)}>
            {x ? t(`cas.types.${x}`) : t('cas.filterAll')}
          </button>
        ))}
        <span className="ml-auto inline-flex rounded-full bg-secondary/70 p-0.5 text-xs">
          {[false, true].map((a) => (
            <button
              key={String(a)}
              type="button"
              onClick={() => setArchived(a)}
              className={cn(
                'rounded-full px-3 py-1 font-medium transition-colors',
                archived === a ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground',
              )}
            >
              {t(a ? 'cas.archived' : 'cas.current')}
            </button>
          ))}
        </span>
      </div>

      {clubs.isPending ? (
        <p className="text-muted-foreground">{t('common.loading')}</p>
      ) : clubs.isError ? (
        <p className="text-destructive">{clubs.error.message}</p>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center text-sm text-muted-foreground">
          {archived ? t('cas.emptyArchived') : type ? t('cas.emptyFiltered') : t('cas.empty')}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <Card key={c.id} className={cn('gap-3 p-5', archived && 'opacity-80')}>
              <div className="flex items-center gap-3">
                <ClubLogo club={c} />
                <div className="min-w-0 space-y-1">
                  <p className="truncate font-semibold">{c.name}</p>
                  <CasTags types={c.cas_types} />
                </div>
              </div>
              <p className="text-sm text-muted-foreground">{c.tagline}</p>
              <p className="mt-auto text-xs text-muted-foreground">
                {c.president
                  ? t('cas.president', { name: c.president.display_name })
                  : t('cas.noPresident')}
                {archived && c.archived_at && (
                  <>
                    {' · '}
                    {t('cas.closedOn', {
                      date: new Date(c.archived_at).toLocaleDateString(i18n.language),
                    })}
                  </>
                )}
              </p>
            </Card>
          ))}
        </div>
      )}
    </section>
  )
}

// The caller's own applications: waiting (can be taken back) or rejected lately, with the reason.
function MyApplications({ applications }: { applications: Club[] }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const withdraw = useMutation({
    mutationFn: (c: Club) => withdrawClub(c.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CAS_ME_KEY })
      toast.success(t('cas.mine.withdrawn'))
    },
    onError: (e: Error) => toast.error(e.message),
  })
  return (
    <Card className="gap-3 p-5">
      <h2 className="font-semibold">{t('cas.mine.title')}</h2>
      <ul className="divide-y">
        {applications.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
            <ClubLogo club={c} className="size-10 text-base" />
            <div className="min-w-48 flex-1 space-y-0.5">
              <p className="flex flex-wrap items-center gap-2 font-medium">
                {c.name}
                <span
                  className={cn(
                    'rounded-full px-2 text-xs leading-5 font-medium',
                    c.status === 'pending'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200'
                      : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-200',
                  )}
                >
                  {t(c.status === 'pending' ? 'cas.mine.pending' : 'cas.mine.rejected')}
                </span>
              </p>
              {c.status === 'rejected' && c.reject_reason && (
                <p className="text-sm text-muted-foreground">
                  {t('cas.mine.reason', { reason: c.reject_reason })}
                </p>
              )}
            </div>
            {c.status === 'pending' && (
              <Button
                size="sm"
                variant="outline"
                disabled={withdraw.isPending}
                onClick={() =>
                  confirm(t('cas.mine.withdrawConfirm', { name: c.name })) && withdraw.mutate(c)
                }
              >
                {t('cas.mine.withdraw')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
