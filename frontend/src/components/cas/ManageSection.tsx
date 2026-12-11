import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ClubLogo, CasTags } from '@/components/cas/ClubBits'
import { daysSince } from '@/lib/cas'
import {
  APPLICATIONS_KEY,
  CAS_ME_KEY,
  CLUBS_KEY,
  approveClub,
  archiveClub,
  rejectClub,
  searchCasPeople,
  setClubPresident,
  setClubSchoolInfo,
  useApplications,
  useClubs,
  type Club,
} from '@/api/cas'
import { CoralWait } from '@/components/CoralWait'
import type { CouncilPerson } from '@/api/guide'

// 社团管理, for the CAS lead only (migration 0036): the applications waiting, oldest first, to
// approve or reject with a reason; and every running club, to fill in what the school decides
// (advisor, when, where), change its 社长 or close it.
export function ManageSection() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const apps = useApplications(true)
  const clubs = useClubs(false)
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: APPLICATIONS_KEY })
    void queryClient.invalidateQueries({ queryKey: CAS_ME_KEY })
    void queryClient.invalidateQueries({ queryKey: CLUBS_KEY })
  }

  return (
    <div className="space-y-6">
      <Card className="gap-4 p-5">
        <h2 className="text-lg font-semibold">
          {t('cas.manage.waitingTitle', { count: apps.data?.length ?? 0 })}
        </h2>
        {apps.isPending ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : apps.isError ? (
          <p className="text-sm text-destructive">{apps.error.message}</p>
        ) : apps.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('cas.manage.noneWaiting')}</p>
        ) : (
          <ul className="divide-y">
            {apps.data.map((c) => (
              <Application key={c.id} club={c} onDone={refresh} />
            ))}
          </ul>
        )}
      </Card>

      <Card className="gap-4 p-5">
        <h2 className="text-lg font-semibold">
          {t('cas.manage.allTitle', { count: clubs.data?.length ?? 0 })}
        </h2>
        {clubs.isPending ? (
          <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
        ) : clubs.isError ? (
          <p className="text-sm text-destructive">{clubs.error.message}</p>
        ) : (
          <ul className="divide-y">
            {clubs.data.map((c) => (
              <RunningClub key={c.id} club={c} onDone={refresh} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function Application({ club: c, onDone }: { club: Club; onDone: () => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const days = daysSince(c.created_at)
  const approve = useMutation({
    mutationFn: () => approveClub(c.id),
    onSuccess: () => {
      toast.success(t('cas.manage.approved', { name: c.name }))
      onDone()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const reject = useMutation({
    mutationFn: () => rejectClub(c.id, reason.trim()),
    onSuccess: () => {
      toast.success(t('cas.manage.rejected', { name: c.name }))
      onDone()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const busy = approve.isPending || reject.isPending

  return (
    <li className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <ClubLogo club={c} />
        <div className="min-w-48 flex-1 space-y-0.5">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {c.name} <CasTags types={c.cas_types} />
          </p>
          <p className="text-sm text-muted-foreground">{c.tagline}</p>
          <p className="text-xs text-muted-foreground">
            {t('cas.manage.applicant', { name: c.president?.display_name ?? '?' })}
            {c.president?.grade && ` · ${c.president.grade}`}
            {' · '}
            <span className={days >= 3 ? 'font-semibold text-red-600 dark:text-red-400' : ''}>
              {days === 0 ? t('cas.manage.today') : t('cas.manage.waited', { count: days })}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen(!open)}>
            {open ? t('cas.manage.hide') : t('cas.manage.details')}
          </Button>
          <Button size="sm" disabled={busy} onClick={() => approve.mutate()}>
            {t('cas.manage.approve')}
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setRejecting(true)}>
            {t('cas.manage.reject')}
          </Button>
        </div>
      </div>
      {open && (
        <div className="space-y-2 rounded-xl bg-muted/50 p-4 text-sm">
          <p className="whitespace-pre-wrap">{c.intro || t('cas.manage.noIntro')}</p>
          {c.note && (
            <p className="text-muted-foreground">{t('cas.manage.note', { note: c.note })}</p>
          )}
        </div>
      )}
      {rejecting && (
        <div className="space-y-2">
          <Textarea
            value={reason}
            maxLength={300}
            autoFocus
            placeholder={t('cas.manage.rejectPlaceholder')}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !reason.trim()}
              onClick={() => reject.mutate()}
            >
              {t('cas.manage.rejectConfirm')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
              {t('cas.manage.cancel')}
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

function RunningClub({ club: c, onDone }: { club: Club; onDone: () => void }) {
  const { t } = useTranslation()
  const [panel, setPanel] = useState<'school' | 'president' | null>(null)
  const [info, setInfo] = useState({ advisor: c.advisor, schedule: c.schedule, place: c.place })
  const toggle = (p: 'school' | 'president') => setPanel(panel === p ? null : p)
  const save = useMutation({
    mutationFn: () => setClubSchoolInfo(c.id, info),
    onSuccess: () => {
      toast.success(t('cas.manage.saved'))
      setPanel(null)
      onDone()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const close = useMutation({
    mutationFn: () => archiveClub(c.id),
    onSuccess: () => {
      toast.success(t('cas.manage.archivedDone', { name: c.name }))
      onDone()
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const school = [c.advisor, c.schedule, c.place].filter(Boolean).join(' · ')

  return (
    <li className="space-y-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <ClubLogo club={c} className="size-10 text-base" />
        <div className="min-w-48 flex-1 space-y-0.5">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {c.name} <CasTags types={c.cas_types} />
          </p>
          <p className="text-xs text-muted-foreground">
            {c.president
              ? t('cas.president', { name: c.president.display_name })
              : t('cas.noPresident')}
            {' · '}
            {t('cas.manage.schoolLine', { info: school || t('cas.manage.notSet') })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => toggle('school')}>
            {t('cas.manage.school')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => toggle('president')}>
            {t('cas.manage.changePresident')}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={close.isPending}
            onClick={() => confirm(t('cas.manage.archiveConfirm', { name: c.name })) && close.mutate()}
          >
            {t('cas.manage.archive')}
          </Button>
        </div>
      </div>
      {panel === 'school' && (
        <div className="grid gap-2 rounded-xl bg-muted/50 p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          {(['advisor', 'schedule', 'place'] as const).map((k) => (
            <label key={k} className="space-y-1 text-xs font-medium text-muted-foreground">
              {t(`cas.manage.${k}`)}
              <Input
                value={info[k]}
                maxLength={k === 'schedule' ? 60 : 40}
                onChange={(e) => setInfo({ ...info, [k]: e.target.value })}
              />
            </label>
          ))}
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            {t('cas.manage.save')}
          </Button>
        </div>
      )}
      {panel === 'president' && (
        <PersonPicker
          action={t('cas.manage.pick')}
          disabledId={c.president?.id}
          onPick={async (p) => {
            try {
              await setClubPresident(c.id, p.id)
              toast.success(t('cas.manage.presidentChanged', { club: c.name, name: p.display_name }))
              setPanel(null)
              onDone()
            } catch (e) {
              toast.error((e as Error).message)
            }
          }}
        />
      )}
    </li>
  )
}

// Search people by name and pick one (for a club's 社长).
function PersonPicker({
  action,
  disabledId,
  onPick,
}: {
  action: string
  disabledId?: string
  onPick: (p: CouncilPerson) => Promise<void>
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(id)
  }, [query])
  const found = useQuery({
    queryKey: ['cas-users', debounced],
    queryFn: () => searchCasPeople(debounced),
    enabled: debounced.length > 0,
  })
  return (
    <div className="space-y-2 rounded-xl bg-muted/50 p-4">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          maxLength={50}
          autoFocus
          className="bg-background pl-8"
          placeholder={t('cas.manage.search')}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {query.trim() && (query.trim() !== debounced || found.isFetching) && (
        <CoralWait kind="search" />
      )}
      {debounced && found.data && (
        <ul className="max-w-sm space-y-1">
          {found.data.length === 0 ? (
            <li className="text-xs text-muted-foreground">
              {t('cas.manage.noMatch', { query: debounced })}
            </li>
          ) : (
            found.data.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">
                  {p.display_name}
                  {p.grade && <span className="text-xs text-muted-foreground"> · {p.grade}</span>}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || p.id === disabledId}
                  onClick={async () => {
                    setBusy(true)
                    await onPick(p)
                    setBusy(false)
                  }}
                >
                  {action}
                </Button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
