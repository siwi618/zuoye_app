import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getRootReefWants, setRootReefWant, type RootReefWants } from '@/api/rootreef'

// What the game posts: its height, where on it to scroll to (px from its top), that a new view
// starts and its top should be on screen, that it is ready (with the books it marked 想看 in this
// browser before 催更 was kept in accounts), or a 催更 press.
type GameMessage = {
  rootreef?: 'height' | 'scroll' | 'top' | 'ready' | 'want'
  h?: number
  y?: number
  wants?: unknown
  id?: unknown
  on?: unknown
} | null

// 词根礁 (Root Reef): a word-root puzzle game told through fairy tales on a bookcase. The game itself is
// a self-contained page in public/games/rootreef (plain script tags, made and tested outside this
// app); this page frames it under the site's top bar. The game posts its height, so the frame
// grows and shrinks with it and the page keeps a single scrollbar, and asks the page to scroll
// when it shows something further down. Progress lives in the browser
// (localStorage key rootreef.v4), not in the account; 催更 lives in the account (migration 0046):
// the game knows nothing of accounts, so this page asks the API and passes the answer in.
export function RootReef() {
  const { t, i18n } = useTranslation()
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(760)

  useEffect(() => {
    // Where the game's top should land: just under the site's sticky top bar (two rows on a phone).
    const under = () => (document.querySelector('header')?.getBoundingClientRect().bottom ?? 64) + 12
    // 催更: the counts and the caller's own, passed to the game. err: the press didn't go through,
    // so the game puts it back. moved: the browser's old 想看 are now in the account.
    const tellWants = (w: RootReefWants | null, extra: { err?: boolean; moved?: boolean } = {}) =>
      frame.current?.contentWindow?.postMessage({ rootreef: 'wants', ...(w ?? {}), ...extra }, window.location.origin)
    const ready = async (local: unknown) => {
      try {
        let w = await getRootReefWants()
        const old = Array.isArray(local) ? local.filter((b): b is string => typeof b === 'string') : []
        let moved = true
        for (const b of old.filter((b) => !w.mine.includes(b))) {
          // A book that can no longer be urged (it went live) is refused: just drop it.
          try { w = await setRootReefWant(b, true) } catch (err) { if (!String(err).includes('422')) moved = false }
        }
        tellWants(w, { moved })
      } catch {
        // No answer: the game keeps 想看 in the browser, as when it is opened on its own.
      }
    }
    const want = async (id: unknown, on: unknown) => {
      if (typeof id !== 'string' || typeof on !== 'boolean') return
      try { tellWants(await setRootReefWant(id, on)) } catch { tellWants(null, { err: true }) }
    }
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return
      const m = e.data as GameMessage
      if (m?.rootreef === 'ready') void ready(m.wants)
      if (m?.rootreef === 'want') void want(m.id, m.on)
      if (m?.rootreef === 'height' && typeof m.h === 'number' && m.h > 0) setHeight(m.h)
      // After a level the game asks to bring its reveal page into view, just under the top bar.
      if (m?.rootreef === 'scroll' && typeof m.y === 'number' && frame.current) {
        const top = frame.current.getBoundingClientRect().top + window.scrollY + m.y - under()
        window.scrollTo({ top, behavior: 'smooth' })
      }
      // A new view (a book's contents, a level, back to the bookcase) starts at the game's top: if
      // that has scrolled up out of sight, bring it back under the top bar.
      if (m?.rootreef === 'top' && frame.current) {
        const at = frame.current.getBoundingClientRect().top
        if (at < under()) window.scrollTo({ top: at + window.scrollY - under(), behavior: 'smooth' })
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return (
    <div className="space-y-3">
      {!i18n.language.startsWith('zh') && (
        <p className="text-center text-sm text-muted-foreground">{t('tools.rootreef.chineseOnly')}</p>
      )}
      {/* Edge to edge on phones (the page's side padding would squeeze the stage); a card above. */}
      <iframe
        ref={frame}
        src="/games/rootreef/index.html"
        title={t('tools.items.rootreef')}
        style={{ height }}
        className="-mx-6 block w-[calc(100%+3rem)] border-0 sm:mx-auto sm:w-full sm:max-w-[780px] sm:rounded-2xl"
      />
    </div>
  )
}
