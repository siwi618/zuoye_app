import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bug, ImageIcon, Lightbulb, MessageCircle, Plus, Search, UserRoundX } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { CoralWait } from '@/components/CoralWait'
import { StatusTag } from '@/components/suggest/StatusTag'
import {
  SUGGESTIONS_KEY,
  SUGGESTION_STATUSES,
  addMaintainer,
  removeMaintainer,
  searchPeople,
  setSuggestionStatus,
  shortTime,
  updateSuggestion,
  useMaintainers,
  useSuggestionDots,
  useSuggestions,
  type Suggestion,
  type SuggestionStatus,
} from '@/api/suggestions'
import { useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'

const KIND_ICON = { bug: Bug, idea: Lightbulb, other: MessageCircle } as const

// 意见箱 for the site maintainers (migration 0041): read what came in, set where each stands,
// reply (the sender, if they gave their name, gets a red dot and an email), and pass the job on.
export function Suggestions() {
  const { t } = useTranslation()
  const dots = useSuggestionDots(true)
  const [tab, setTab] = useState<'box' | 'people'>('box')

  if (dots.isLoading) return <CoralWait />
  if (!dots.data?.maintainer)
    return <p className="py-16 text-center text-muted-foreground">{t('suggest.page.notMaintainer')}</p>

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t('suggest.page.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('suggest.page.subtitle')}</p>
      </div>
      <div className="flex gap-1 border-b">
        {(['box', 'people'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              '-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              tab === k ? 'border-brand-600 text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t(`suggest.page.tabs.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'box' ? <Box /> : <People />}
    </div>
  )
}

function Box() {
  const { t } = useTranslation()
  const [which, setWhich] = useState<SuggestionStatus | null>('new')
  const list = useSuggestions(which)
  const counts = list.data?.counts
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : undefined

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {([...SUGGESTION_STATUSES, null] as const).map((s) => (
          <button
            key={s ?? 'all'}
            type="button"
            onClick={() => setWhich(s)}
            className={cn(
              'rounded-full border px-3 py-1 text-sm',
              'cursor-pointer transition-colors',
              which === s
                ? 'border-brand-600 bg-brand-50 font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                : 'text-muted-foreground hover:border-brand-600/50 hover:text-foreground',
            )}
          >
            {s ? t(`suggest.status.${s}`) : t('suggest.page.all')}
            {(s ? counts?.[s] : total) !== undefined && (
              <span className="ml-1 opacity-70">{s ? counts?.[s] : total}</span>
            )}
          </button>
        ))}
      </div>
      {!list.data ? (
        <CoralWait />
      ) : list.data.items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t('suggest.page.empty')}</p>
      ) : (
        <div className="grid gap-3">
          {list.data.items.map((s) => (
            <Item key={s.id} s={s} filter={which} />
          ))}
        </div>
      )}
    </div>
  )
}

function Item({ s, filter }: { s: Suggestion; filter: SuggestionStatus | null }) {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const [reply, setReply] = useState(s.reply ?? '')
  const [busy, setBusy] = useState(false)
  const Icon = KIND_ICON[s.kind]

  // At once on the page; the server is told behind it (see setSuggestionStatus).
  const move = (item: Suggestion, to: SuggestionStatus) =>
    setSuggestionStatus(qc, item, to).catch((e: Error) =>
      toast.error(t('suggest.page.statusFailed', { error: e.message })),
    )

  const setStatus = (to: SuggestionStatus) => {
    const from = s.status
    void move(s, to)
    // It leaves the list being looked at: say where it went, with a way back.
    if (filter !== null && filter === from)
      toast(t('suggest.page.moved', { status: t(`suggest.status.${to}`) }), {
        action: { label: t('suggest.page.undo'), onClick: () => void move({ ...s, status: to }, from) },
      })
  }

  const save = async (change: { reply: string }) => {
    setBusy(true)
    try {
      const r = await updateSuggestion(s.id, change)
      if (r.email === 'sent') toast.success(t('suggest.page.replySent'))
      else if (r.email === 'none') toast.success(t(s.sender ? 'suggest.page.saved' : 'suggest.page.savedAnon'))
      else toast.warning(t('suggest.page.replyNoEmail'))
      await qc.invalidateQueries({ queryKey: SUGGESTIONS_KEY })
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-4" />
        <span>{t(`suggest.kinds.${s.kind}`)}</span>
        <StatusTag status={s.status} />
        <span className="font-medium text-foreground">
          {s.sender ? s.sender.display_name : t('suggest.anon')}
          {s.sender?.grade && <span className="font-normal text-muted-foreground"> · {s.sender.grade}</span>}
        </span>
        <span className="ml-auto">{shortTime(s.created_at, i18n.language)}</span>
      </div>
      <p className="text-sm whitespace-pre-wrap break-words">{s.body}</p>
      {(s.page || s.device || s.screenshot_url) && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {s.page && <code className="rounded bg-secondary px-1.5 py-0.5">{s.page}</code>}
          {s.device && <span>{s.device}</span>}
          {s.screenshot_url && (
            <a href={s.screenshot_url} target="_blank" rel="noreferrer" className="flex items-center gap-1 underline">
              <ImageIcon className="size-3.5" />
              {t('suggest.page.screenshot')}
            </a>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTION_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            disabled={st === s.status}
            aria-pressed={st === s.status}
            onClick={() => setStatus(st)}
            className={cn(
              'rounded-full border px-2.5 py-0.5 text-xs transition-colors',
              st === s.status
                ? 'border-brand-600 font-semibold text-brand-700 dark:text-brand-300'
                : 'cursor-pointer text-muted-foreground hover:border-brand-600/50 hover:bg-secondary hover:text-foreground',
            )}
          >
            {t(`suggest.status.${st}`)}
          </button>
        ))}
      </div>
      <div className="grid gap-2">
        <textarea
          value={reply}
          maxLength={1000}
          rows={2}
          onChange={(e) => setReply(e.target.value)}
          placeholder={t(s.sender ? 'suggest.page.replyPlaceholder' : 'suggest.page.replyPlaceholderAnon')}
          className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/40"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {s.replied_by && s.replied_at
              ? t('suggest.page.repliedBy', { name: s.replied_by.display_name, date: shortTime(s.replied_at, i18n.language) })
              : s.sender
                ? t('suggest.page.replyNotice')
                : t('suggest.page.replyAnonNotice')}
          </span>
          <Button
            size="sm"
            disabled={busy || reply.trim() === (s.reply ?? '')}
            onClick={() => void save({ reply: reply.trim() })}
          >
            {t('suggest.page.reply')}
          </Button>
        </div>
      </div>
    </Card>
  )
}

function People() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const me = useAuthStore((s) => s.user?.id)
  const list = useMaintainers(true)
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300)
    return () => clearTimeout(id)
  }, [query])
  const found = useQuery({
    queryKey: [...SUGGESTIONS_KEY, 'people', debounced],
    queryFn: () => searchPeople(debounced),
    enabled: debounced.length > 0,
  })
  const rows = list.data ?? []
  const full = rows.length >= 3

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try {
      await fn()
      toast.success(ok)
      setQuery('')
      await qc.invalidateQueries({ queryKey: SUGGESTIONS_KEY })
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <Card className="gap-2 p-4 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{t('suggest.page.rightsTitle')}</p>
        <p>{t('suggest.page.rights')}</p>
      </Card>
      <ul className="space-y-2">
        {rows.map((m) => {
          const self = m.person.id === me
          const last = rows.length === 1
          return (
            <li key={m.person.id} className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
              <span className="truncate">
                <b>{m.person.display_name}</b>
                {self && <span className="text-muted-foreground"> {t('suggest.page.you')}</span>}
                <span className="text-xs text-muted-foreground"> · {t('suggest.page.since', { date: m.since.slice(0, 10) })}</span>
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || last}
                title={last ? t('suggest.page.lastHint') : undefined}
                onClick={() => {
                  const msg = self ? t('suggest.page.leaveConfirm') : t('suggest.page.removeConfirm', { name: m.person.display_name })
                  if (!window.confirm(msg)) return
                  void run(() => removeMaintainer(m.person.id), self ? t('suggest.page.left') : t('suggest.page.removed'))
                }}
              >
                <UserRoundX className="size-3.5" />
                {self ? t('suggest.page.leave') : t('suggest.page.remove')}
              </Button>
            </li>
          )
        })}
      </ul>
      {full ? (
        <p className="text-xs text-muted-foreground">{t('suggest.page.full')}</p>
      ) : (
        <div className="space-y-2">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              maxLength={50}
              className="pl-8"
              placeholder={t('suggest.page.search')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {query.trim() && (query.trim() !== debounced || found.isFetching) && <CoralWait kind="search" />}
          {debounced && found.data && (
            <ul className="max-w-sm space-y-1">
              {found.data.length === 0 ? (
                <li className="text-xs text-muted-foreground">{t('suggest.page.noMatch', { query: debounced })}</li>
              ) : (
                found.data.map((p) => {
                  const already = rows.some((m) => m.person.id === p.id)
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate">
                        {p.display_name}
                        {p.grade && <span className="text-xs text-muted-foreground"> · {p.grade}</span>}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={already || busy}
                        onClick={() => void run(() => addMaintainer(p.id), t('suggest.page.added', { name: p.display_name }))}
                      >
                        {already ? t('suggest.page.already') : <><Plus className="size-3.5" />{t('suggest.page.add')}</>}
                      </Button>
                    </li>
                  )
                })
              )}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
