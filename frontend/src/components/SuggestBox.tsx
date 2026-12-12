import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { Bug, ImagePlus, Lightbulb, MessageCircle, MessageSquareText, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { RedDot } from '@/components/RedDot'
import {
  SUGGESTIONS_KEY,
  SUGGESTION_KINDS,
  deviceLabel,
  markSuggestionsSeen,
  sendSuggestion,
  shortTime,
  useMySuggestions,
  useSuggestionDots,
  useSuggestionInfo,
  type SuggestionKind,
} from '@/api/suggestions'
import { compressImage } from '@/lib/compressImage'
import { useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'
import { StatusTag } from '@/components/suggest/StatusTag'

const KIND_ICON = { bug: Bug, idea: Lightbulb, other: MessageCircle } as const

// 意见箱 (migration 0041): a button at the bottom right of every page, signed in or not; it opens a
// small box to tell the site maintainers what's wrong or what you'd like, and (signed in) what
// became of what you sent.
export function SuggestBox() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const user = useAuthStore((s) => s.user)
  const dots = useSuggestionDots(!!user).data
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'write' | 'mine'>('write')
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const unseen = dots?.unseen ?? 0
  // A literature work has its own bar at the bottom on phones (picking quotes): stay above it.
  const raised = pathname.startsWith('/tools/literature/works/')

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            setTab(unseen > 0 ? 'mine' : 'write')
            setOpen(true)
          }}
          title={t('suggest.button')}
          aria-label={t('suggest.button')}
          // Just the mark; on hover (or keyboard focus) it opens out to say 意见箱.
          className={cn(
            'group fixed right-4 z-40 flex cursor-pointer items-center rounded-full bg-primary p-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition-colors hover:bg-primary/90 sm:right-5 sm:bottom-5',
            raised ? 'bottom-20' : 'bottom-4',
          )}
        >
          <MessageSquareText className="size-5 shrink-0" />
          <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:ml-1.5 group-hover:max-w-24 group-hover:pr-1 group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:max-w-24 group-focus-visible:pr-1 group-focus-visible:opacity-100">
            {t('suggest.short')}
          </span>
          {unseen > 0 && <RedDot className="absolute top-0 right-0" label={t('suggest.replied')} />}
        </button>
      )}
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-black/30 sm:hidden" onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label={t('suggest.title')}
            // Signed in, the two tabs keep one height (only what's under them scrolls), so switching
            // doesn't make the box jump.
            className={cn(
              'fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-2xl border bg-card p-4 shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-h-[calc(100dvh-40px)] sm:w-[370px] sm:rounded-2xl',
              user && 'h-[660px] sm:h-[640px]',
            )}
          >
            <div className="mx-auto mb-2 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden" />
            <Header onClose={() => setOpen(false)} />
            {user && (
              <div className="my-3 grid shrink-0 grid-cols-2 gap-1 rounded-xl bg-secondary p-1 text-sm">
                {(['write', 'mine'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setTab(k)}
                    className={cn(
                      'relative cursor-pointer rounded-lg py-1.5 font-medium transition-colors',
                      tab === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:bg-background/50 hover:text-foreground',
                    )}
                  >
                    {t(`suggest.tabs.${k}`)}
                    {k === 'mine' && unseen > 0 && <RedDot className="absolute top-1.5 right-3 size-2" />}
                  </button>
                ))}
              </div>
            )}
            <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-0.5">
              {user && tab === 'mine' ? (
                <Mine />
              ) : (
                <Write signedIn={!!user} pathname={pathname} onSent={() => setOpen(false)} />
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}

function Header({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const names = useSuggestionInfo().data?.maintainers ?? []
  return (
    <div className="flex shrink-0 items-start justify-between gap-3">
      <div>
        <h3 className="font-semibold">{t('suggest.title')}</h3>
        {names.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {t('suggest.readBy', { names: names.join('、') })}
          </p>
        )}
      </div>
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={onClose}
        className="-m-1 cursor-pointer rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
      >
        <X className="size-5" />
      </button>
    </div>
  )
}

function Write({ signedIn, pathname, onSent }: { signedIn: boolean; pathname: string; onSent: () => void }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [kind, setKind] = useState<SuggestionKind>('bug')
  const [body, setBody] = useState('')
  const [attach, setAttach] = useState(true)
  const [shot, setShot] = useState<File | null>(null)
  const [anonymous, setAnonymous] = useState(!signedIn)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const device = deviceLabel()
  const anon = anonymous || !signedIn

  const pick = async (f: File | undefined) => {
    if (!f) return
    if (!f.type.startsWith('image/')) return toast.error(t('media.unsupported'))
    const small = await compressImage(f)
    if (small.size > 5 * 1024 * 1024) return toast.error(t('media.tooLarge'))
    setShot(small)
  }

  const submit = async () => {
    setBusy(true)
    try {
      await sendSuggestion({
        kind,
        body: body.trim(),
        anonymous: anon,
        page: attach ? pathname : null,
        device: attach ? device : null,
        screenshot: shot,
      })
      toast.success(anon ? t('suggest.sentAnon') : t('suggest.sent'))
      await qc.invalidateQueries({ queryKey: SUGGESTIONS_KEY })
      onSent()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('grid gap-3', !signedIn && 'mt-3')}>
      <div>
        <p className="mb-1.5 text-sm font-medium">{t('suggest.kindLabel')}</p>
        <div role="radiogroup" className="grid grid-cols-3 gap-1.5">
          {SUGGESTION_KINDS.map((k) => {
            const Icon = KIND_ICON[k]
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-1 rounded-xl border-[1.5px] px-1 py-2 text-xs transition-colors',
                  kind === k
                    ? 'border-brand-600 bg-brand-50 font-semibold dark:bg-brand-500/15'
                    : 'border-border hover:border-brand-600/50 hover:bg-brand-50/60',
                )}
              >
                <Icon className="size-4" />
                {t(`suggest.kinds.${k}`)}
              </button>
            )
          })}
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-sm font-medium">{t('suggest.bodyLabel')}</p>
        <textarea
          value={body}
          maxLength={2000}
          rows={4}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t(`suggest.placeholder.${kind}`)}
          className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/40"
        />
      </div>
      {attach && (
        <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs text-muted-foreground">
          <span className="min-w-0 truncate">
            {t('suggest.attached')}<b className="font-medium text-foreground">{pathname}</b>
            {device && ` · ${device}`}
          </span>
          <button type="button" className="shrink-0 cursor-pointer underline transition-colors hover:text-foreground" onClick={() => setAttach(false)}>
            {t('suggest.remove')}
          </button>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs text-muted-foreground">
        {shot ? (
          <>
            <span className="min-w-0 truncate">🖼 {shot.name}</span>
            <button type="button" className="shrink-0 cursor-pointer underline transition-colors hover:text-foreground" onClick={() => setShot(null)}>
              {t('suggest.remove')}
            </button>
          </>
        ) : (
          <>
            <span>{t('suggest.screenshot')}</span>
            <button type="button" className="flex shrink-0 cursor-pointer items-center gap-1 font-medium text-foreground transition-colors hover:text-brand-700" onClick={() => fileRef.current?.click()}>
              <ImagePlus className="size-3.5" />
              {t('suggest.addScreenshot')}
            </button>
          </>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            void pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {signedIn ? (
        <div role="radiogroup" className="grid gap-1.5 text-sm">
          {[false, true].map((a) => (
            <button
              key={String(a)}
              type="button"
              role="radio"
              aria-checked={anonymous === a}
              onClick={() => setAnonymous(a)}
              className={cn(
                'flex cursor-pointer items-start gap-2 rounded-xl border-[1.5px] px-3 py-2 text-left transition-colors',
                anonymous === a
                  ? 'border-brand-600 bg-brand-50 dark:bg-brand-500/15'
                  : 'border-border hover:border-brand-600/50 hover:bg-brand-50/60',
              )}
            >
              <span
                className={cn(
                  'mt-1 size-3.5 shrink-0 rounded-full border-2',
                  anonymous === a ? 'border-[5px] border-brand-600' : 'border-muted-foreground',
                )}
              />
              <span>
                <b>{t(a ? 'suggest.anon' : 'suggest.signed')}</b> — {t(a ? 'suggest.anonHint' : 'suggest.signedHint')}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">{t('suggest.signedOut')}</p>
      )}
      <p className="rounded-lg bg-secondary px-3 py-2 text-xs text-muted-foreground">
        {anon ? t('suggest.whoSeesAnon') : t('suggest.whoSees')}
      </p>
      <Button className="cursor-pointer" onClick={submit} disabled={busy || !body.trim()}>
        {t('suggest.send')}
      </Button>
    </div>
  )
}

function Mine() {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const mine = useMySuggestions(true)
  const hasUnseen = !!mine.data?.some((s) => s.unseen)

  // Opening the list counts as seeing what changed (the dots go; this list keeps its marks).
  useEffect(() => {
    if (!hasUnseen) return
    void markSuggestionsSeen().then(() => qc.invalidateQueries({ queryKey: [...SUGGESTIONS_KEY, 'dots'] }))
  }, [hasUnseen, qc])

  if (!mine.data) return <p className="py-6 text-center text-sm text-muted-foreground">{t('suggest.loading')}</p>
  if (mine.data.length === 0)
    return <p className="py-6 text-center text-sm text-muted-foreground">{t('suggest.mineEmpty')}</p>
  return (
    <div className="grid gap-2">
      {mine.data.map((s) => {
        const Icon = KIND_ICON[s.kind]
        return (
          <div key={s.id} className="grid gap-1.5 rounded-xl border p-3 text-sm">
            <div className="flex items-center gap-1.5 text-xs">
              <Icon className="size-3.5 text-muted-foreground" />
              <span className="text-muted-foreground">{t(`suggest.kinds.${s.kind}`)}</span>
              <StatusTag status={s.status} />
              {s.unseen && <RedDot className="size-2" label={t('suggest.replied')} />}
              <span className="ml-auto text-muted-foreground">{shortTime(s.created_at, i18n.language)}</span>
            </div>
            <p className="whitespace-pre-wrap break-words">{s.body}</p>
            {s.reply && (
              <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs whitespace-pre-wrap dark:bg-brand-500/15">
                <b className="text-brand-700 dark:text-brand-300">{t('suggest.replyFrom')}</b>
                {s.reply}
              </p>
            )}
          </div>
        )
      })}
      <p className="text-center text-xs text-muted-foreground">{t('suggest.anonNotHere')}</p>
    </div>
  )
}
