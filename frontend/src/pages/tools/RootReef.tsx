import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// What the game posts: its height, where on it to scroll to (px from its top), or that a new view
// starts and its top should be on screen.
type GameMessage = { rootreef?: 'height' | 'scroll' | 'top'; h?: number; y?: number } | null

// 词根礁 (Root Reef): a word-root puzzle game told through fairy tales on a bookcase. The game itself is
// a self-contained page in public/games/rootreef (plain script tags, made and tested outside this
// app); this page frames it under the site's top bar. The game posts its height, so the frame
// grows and shrinks with it and the page keeps a single scrollbar, and asks the page to scroll
// when it shows something further down. Progress lives in the browser
// (localStorage key rootreef.v4), not in the account.
export function RootReef() {
  const { t, i18n } = useTranslation()
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(760)

  useEffect(() => {
    // Where the game's top should land: just under the site's sticky top bar (two rows on a phone).
    const under = () => (document.querySelector('header')?.getBoundingClientRect().bottom ?? 64) + 12
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return
      const m = e.data as GameMessage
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
