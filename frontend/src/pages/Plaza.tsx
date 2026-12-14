import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { HandHelping, MessagesSquare, Plus, Search, Vote, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { AllPanel } from '@/components/plaza/AllPanel'
import { DiscussionsPanel } from '@/components/plaza/DiscussionsPanel'
import { PollsPanel } from '@/components/plaza/PollsPanel'
import { RequestsPanel } from '@/components/plaza/RequestsPanel'
import { SUBJECT_OPTIONS } from '@/lib/constants'
import { cn } from '@/lib/utils'

// 请求广场 (/plaza): 浏览请求, 讨论区 and 投票 in one place. ?type= picks the tab: all (default),
// request (the old 浏览请求), discussion (the old 讨论区) or poll; /requests and /forum land here.
// One search box above the tabs narrows whichever tab is open.
const TYPES = ['all', 'request', 'discussion', 'poll'] as const
type PlazaType = (typeof TYPES)[number]
const SEARCH_DELAY = 300

export function Plaza() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const raw = params.get('type')
  const type: PlazaType = TYPES.includes(raw as PlazaType) ? (raw as PlazaType) : 'all'

  // What is typed, and what is searched: the search waits until typing pauses.
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const id = window.setTimeout(() => setQ(typed.trim()), SEARCH_DELAY)
    return () => window.clearTimeout(id)
  }, [typed])

  // Subjects are stored by their English key; searching 「物理」 or "phys" should find Physics,
  // so the page works out which subjects' names (in either language) contain the words.
  const qSubjects = useMemo(() => {
    if (!q) return []
    const needle = q.toLowerCase()
    return SUBJECT_OPTIONS.filter((s) =>
      [s, i18n.t(`subjects.${s}`, { lng: 'zh' }), i18n.t(`subjects.${s}`, { lng: 'en' })].some(
        (name) => name.toLowerCase().includes(needle),
      ),
    )
  }, [q, i18n])

  const [choosing, setChoosing] = useState(false)
  const publish = () => {
    if (type === 'request') navigate('/requests/new')
    else if (type === 'discussion') navigate('/forum/new')
    else if (type === 'poll') navigate('/polls/new')
    else setChoosing(true)
  }

  const pick = (next: PlazaType) => {
    const p = new URLSearchParams()
    if (next !== 'all') p.set('type', next)
    setParams(p)
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{t('plaza.title')}</h1>
          <p className="text-muted-foreground">{t('plaza.subtitle')}</p>
        </div>
        <Button onClick={publish}>
          <Plus className="size-4" />
          {t('plaza.publish')}
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" className="flex gap-1 rounded-full bg-secondary p-1">
          {TYPES.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={type === k}
              onClick={() => pick(k)}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition-colors sm:px-5',
                type === k
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`plaza.tab.${k}`)}
            </button>
          ))}
        </div>

        <label className="relative w-full sm:ml-auto sm:w-80">
          <span className="sr-only">{t(`plaza.search.${type}`)}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-brand-700" />
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={t(`plaza.search.${type}`)}
            maxLength={50}
            className="h-10 w-full rounded-full border-[1.5px] border-brand-200 bg-card pr-9 pl-10 text-sm shadow-soft outline-none placeholder:text-muted-foreground focus:border-primary [&::-webkit-search-cancel-button]:hidden"
          />
          {typed && (
            <button
              type="button"
              aria-label={t('plaza.clearSearch')}
              onClick={() => setTyped('')}
              className="absolute top-1/2 right-2.5 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </label>
      </div>

      {type === 'request' ? (
        <RequestsPanel q={q} qSubjects={qSubjects} />
      ) : type === 'discussion' ? (
        <DiscussionsPanel q={q} />
      ) : type === 'poll' ? (
        <PollsPanel q={q} />
      ) : (
        <AllPanel q={q} qSubjects={qSubjects} />
      )}

      <Dialog open={choosing} onOpenChange={setChoosing}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('plaza.publishTitle')}</DialogTitle>
            <DialogDescription className="sr-only">{t('plaza.publishTitle')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            <PublishChoice
              to="/requests/new"
              icon={<HandHelping className="size-5" />}
              tone="bg-primary text-primary-foreground"
              title={t('plaza.kind.request')}
              blurb={t('plaza.publishRequest')}
            />
            <PublishChoice
              to="/forum/new"
              icon={<MessagesSquare className="size-5" />}
              tone="bg-slate-500 text-white"
              title={t('plaza.kind.discussion')}
              blurb={t('plaza.publishDiscussion')}
            />
            <PublishChoice
              to="/polls/new"
              icon={<Vote className="size-5" />}
              tone="bg-violet-600 text-white"
              title={t('plaza.kind.poll')}
              blurb={t('plaza.publishPoll')}
            />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function PublishChoice(props: {
  to: string
  icon: React.ReactNode
  tone: string
  title: string
  blurb: string
}) {
  return (
    <Link
      to={props.to}
      className="grid gap-2 rounded-2xl border-[1.5px] border-border p-4 transition-colors hover:border-primary hover:bg-brand-50 focus-visible:border-primary focus-visible:outline-none"
    >
      <span className={cn('grid size-10 place-items-center rounded-xl', props.tone)}>
        {props.icon}
      </span>
      <span className="font-semibold">{props.title}</span>
      <span className="text-sm text-muted-foreground">{props.blurb}</span>
    </Link>
  )
}
