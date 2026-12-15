import { Fragment, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Flag, Trophy, X } from 'lucide-react'
import {
  HOME_ADS_KEY,
  cheerAd,
  dismissAd,
  markAdSeen,
  reportAd,
  type HomeAd,
} from '@/api/ads'
import { beijingToday } from '@/api/guide'
import { PALETTES } from '@/lib/adPalettes'
import { intlLocale } from '@/lib/time'
import './AdBanner.css'

// 主页广告位: the banners the backend picked (at most 5, in order), one at a time. Each kind has
// its own quick way in (Ken, 2026-12-15, fixed per kind): events sweep in on slanted blocks, or
// swell out as rings on their day; the champion flashes in on platinum bands; notices flip in on
// tiles; students' polls and discussions (migration 0045) come in on split-flap slats, their number
// flipping in digit by digit. While one is up only a faint sheen moves (and the champion's trophy
// turns).

const Trophy3D = lazy(() => import('./Trophy3D'))
const HOLD = 7000
const DAY = 86_400_000
const RAY_WIDTHS = [46, 22, 64, 30, 18, 52, 26, 40]
const SPARKS = [[12, 30], [118, 22], [20, 140], [128, 128], [70, 8]]

type Stinger = 'slant' | 'ring' | 'plat' | 'tiles' | 'flip'
const SLATS = 4

function daysUntil(day: string, today: string): number {
  return Math.round((Date.parse(day) - Date.parse(today)) / DAY)
}

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  return (words.length > 1 ? words[0][0] + words[1][0] : name.trim().slice(0, 2)).toUpperCase()
}

interface View {
  stinger: Stinger
  tag: string
  count: React.ReactNode
  go: string | null // the button's words; null: no button
  cheer: string | null // 「想去」 / 「祝贺」; null: none
  cheerIcon: string
  rays: boolean
  soft?: string // a quiet fact beside the button (students' ads)
  shares?: number[] // a poll's options as bare bars: the shape, never the names or numbers
  me?: { name: string; url: string | null } // who promoted it, on the tag
}

// A number as split-flap digits (up to 3; more reads as 「1.2k」), or a word on one flap.
function Flaps({ value, word, unit }: { value?: number; word?: string; unit: string }) {
  const text =
    word ?? (value! >= 1000 ? `${(value! / 1000).toFixed(value! >= 10_000 ? 0 : 1)}k` : `${value}`)
  const one = word !== undefined || text.length > 3
  return (
    <>
      <div className={one ? `adb-flaps word${text.length > 5 ? ' long' : ''}` : 'adb-flaps'}>
        {(one ? [text] : text.split('')).map((d, k) => (
          <b key={k} style={{ animationDelay: `${0.1 + k * 0.12}s` }}>
            {d}
          </b>
        ))}
      </div>
      <span>{unit}</span>
    </>
  )
}

const beijingParts = (iso: string) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((x) => x.type === type)?.value ?? ''
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: +get('hour'), time: `${get('hour')}:${get('minute')}` }
}

function studentView(ad: HomeAd, t: TFunction, today: string): View | null {
  const me = ad.author ? { name: ad.author.display_name, url: ad.author.avatar_url } : undefined
  const base = { stinger: 'flip' as const, cheer: null, cheerIcon: '', rays: false, me }
  if (ad.kind === 'poll' && ad.poll) {
    const poll = ad.poll
    const left = Date.parse(poll.closes_at) - Date.now()
    const soon = left > 0 && left <= DAY
    const close = beijingParts(poll.closes_at)
    const word = close.day !== today ? 'ads.tomorrow' : close.hour >= 18 ? 'ads.tonight' : 'ads.today'
    return {
      ...base,
      tag: t('ads.tag.poll', { name: me?.name ?? '' }),
      count: soon ? (
        <Flaps word={t(word)} unit={t('ads.closesAt', { time: close.time })} />
      ) : (
        <Flaps value={poll.voter_count} unit={t('ads.voters', { count: poll.voter_count })} />
      ),
      go: t('ads.go.poll'),
      soft: soon
        ? t('ads.votedSoFar', { count: poll.voter_count })
        : `${t(poll.multi ? 'ads.multi' : 'ads.single')} · ${t('ads.options', { count: poll.shares.length })}`,
      shares: poll.shares,
    }
  }
  if (ad.kind === 'discussion' && ad.discussion) {
    const d = ad.discussion
    return {
      ...base,
      tag: t('ads.tag.discussion', {
        name: me?.name ?? '',
        tag: t(`forumTags.${d.tag}`, { defaultValue: d.tag }),
      }),
      count: <Flaps value={d.replies} unit={t('ads.replies', { count: d.replies })} />,
      go: t('ads.go.discussion'),
      soft: t('ads.discussionStats', { likes: d.likes, views: d.views }),
    }
  }
  return null
}

function view(ad: HomeAd, t: TFunction, lng: string, today: string): View {
  const student = studentView(ad, t, today)
  if (student) return student
  if (ad.kind === 'event' && ad.starts_on) {
    const days = daysUntil(ad.starts_on, today)
    const on = days <= 0
    return {
      stinger: on ? 'ring' : 'slant',
      tag: t(on ? 'ads.tag.eventToday' : 'ads.tag.event'),
      count: on ? (
        <>
          <b className="word beat">{t('ads.today')}</b>
          <span>{t(days < 0 ? 'ads.onNow' : 'ads.todayUnit')}</span>
        </>
      ) : days === 1 ? (
        <>
          <b className="word">{t('ads.tomorrow')}</b>
          <span>{t('ads.tomorrowUnit')}</span>
        </>
      ) : (
        <>
          <b>{days}</b>
          <span>{t('ads.daysToGo')}</span>
        </>
      ),
      // The guide opens to everyone only on the day, so before then there's nothing to look at.
      go: on ? t('ads.go.event') : null,
      cheer: 'ads.cheer.event',
      cheerIcon: '♥',
      rays: true,
    }
  }
  if (ad.kind === 'champion' && ad.champion) {
    const month = new Intl.DateTimeFormat(intlLocale(lng), { month: 'short' }).format(
      new Date(`${ad.champion.month}T12:00:00Z`),
    )
    return {
      stinger: 'plat',
      tag: t('ads.tag.champion', { month }),
      count: (
        <>
          <div className="adb-avatar">
            {ad.champion.avatar_url ? (
              <img src={ad.champion.avatar_url} alt="" />
            ) : (
              initials(ad.champion.display_name)
            )}
          </div>
          <span>{t('ads.championUnit')}</span>
        </>
      ),
      go: t('ads.go.champion'),
      cheer: 'ads.cheer.champion',
      cheerIcon: '👏',
      rays: false,
    }
  }
  return {
    stinger: 'tiles',
    tag: t('ads.tag.notice'),
    count: (
      <>
        <b className="word">NEW</b>
        <span>{t('ads.noticeUnit')}</span>
      </>
    ),
    go: ad.link ? t('ads.go.notice') : null,
    cheer: null,
    cheerIcon: '',
    rays: false,
  }
}

function line(ad: HomeAd, t: TFunction): string {
  if (ad.kind === 'champion' && ad.champion && !ad.line) {
    const c = ad.champion
    return c.feedback_count && c.avg_rating != null
      ? t('ads.championLine', { count: c.feedback_count, rating: c.avg_rating.toFixed(1) })
      : ''
  }
  return ad.line
}

// The pieces of one stinger, and when (ms) the new banner should be swapped in under them.
function stingerPieces(
  kind: Stinger,
  next: HomeAd,
  width: number,
  height: number,
): { pieces: React.ReactNode[]; swapAt: number; fadeAt?: number } {
  const p = PALETTES[next.palette]
  if (kind === 'slant') {
    return {
      pieces: [p.c2, p.c1, p.base].map((c, k) => (
        <i key={k} className="slant" style={{ background: c, animationDelay: `${k * 0.07}s` }} />
      )),
      swapAt: 520,
    }
  }
  if (kind === 'ring') {
    return {
      pieces: [p.c2, p.c1, p.base].map((c, k) => (
        <i key={k} className="ring" style={{ background: c, animationDelay: `${k * 0.09}s` }} />
      )),
      swapAt: 800,
      fadeAt: 820,
    }
  }
  if (kind === 'plat') {
    // Moved by the banner's width, not their own, so the narrow bands still cross all of it.
    const band = (key: number, cls: string, w: number, delay: number, bg?: string) => (
      <i
        key={key}
        className={cls}
        style={
          {
            width: `${w}px`,
            animationDelay: `${delay}s`,
            background: bg,
            '--from': `${-(w + 300)}px`,
            '--to': `${width + 300}px`,
          } as CSSProperties
        }
      />
    )
    return {
      pieces: [
        band(0, 'plat metal', width * 0.4, 0),
        band(1, 'plat flash', 6, 0.05),
        band(2, 'plat metal', width * 0.7, 0.1),
        band(3, 'plat', width * 1.25, 0.16, p.base),
      ],
      swapAt: 560,
    }
  }
  if (kind === 'flip') {
    // Split-flap slats turn down over it, then on past it.
    const h = Math.ceil(height / SLATS)
    return {
      pieces: Array.from({ length: SLATS }, (_, k) => (
        <i
          key={k}
          className="slat"
          style={{
            top: k * h,
            height: h + 1,
            background: [p.c1, p.base, p.c2, p.base][k % 4],
            animationDelay: `${k * 0.06}s`,
          }}
        />
      )),
      swapAt: 480,
    }
  }
  const size = Math.ceil(height / 3)
  const cols = Math.ceil(width / size)
  const pieces = []
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < cols; c++)
      pieces.push(
        <i
          key={`${r}-${c}`}
          className="tile"
          style={{
            left: c * size,
            top: r * size,
            width: size + 1,
            height: size + 1,
            background: [p.c1, p.c2, p.base][(r + c) % 3],
            animationDelay: `${(c + r) * 0.028}s`,
          }}
        />,
      )
  return { pieces, swapAt: 380 + cols * 14 }
}

export function AdBanner({
  ads,
  preview = false,
  asOf,
}: {
  ads: HomeAd[]
  preview?: boolean
  asOf?: string // show it as on this Beijing day (the council's preview); default today
}) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const root = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [turn, setTurn] = useState(0) // remounts the content, so it comes in again
  // Nothing is drawn until the first stinger covers the banner, so the first one comes in once
  // (it used to show, be wiped over, and come in again). Reduced motion: shown at once.
  const [revealed, setRevealed] = useState(reducedMotion)
  const [wipe, setWipe] = useState<{ id: number; pieces: React.ReactNode[]; fade: boolean } | null>(
    null,
  )
  const [cheers, setCheers] = useState<Record<string, { cheers: number; cheered: boolean }>>({})
  const [glFailed, setGlFailed] = useState(false)
  const hovering = useRef(false)
  const seen = useRef(new Set<string>())
  const timers = useRef<number[]>([])
  const wipeId = useRef(0)

  const shown = Math.min(index, Math.max(ads.length - 1, 0))
  const ad = ads[shown] as HomeAd | undefined

  // Play the next one's stinger, then swap it in underneath.
  const go = useCallback(
    (to: number) => {
      const next = ads[to]
      const el = root.current
      if (!next || !el) return
      timers.current.forEach(clearTimeout)
      timers.current = []
      const swap = () => {
        setIndex(to)
        setTurn((n) => n + 1)
        setRevealed(true)
      }
      if (reducedMotion()) {
        swap()
        return
      }
      const kind = view(next, t, i18n.language, asOf ?? beijingToday()).stinger
      const { pieces, swapAt, fadeAt } = stingerPieces(kind, next, el.offsetWidth, el.offsetHeight)
      const id = ++wipeId.current
      setWipe({ id, pieces, fade: false })
      timers.current.push(
        window.setTimeout(swap, swapAt),
        window.setTimeout(() => setWipe((w) => (w?.id === id ? null : w)), 1300),
      )
      if (fadeAt)
        timers.current.push(
          window.setTimeout(() => setWipe((w) => (w?.id === id ? { ...w, fade: true } : w)), fadeAt),
        )
    },
    [ads, t, i18n.language, asOf],
  )

  // The first one comes in with its stinger too.
  const goRef = useRef(go)
  useEffect(() => {
    goRef.current = go
  }, [go])
  useEffect(() => {
    const id = window.setTimeout(() => goRef.current(0), 60)
    return () => clearTimeout(id)
  }, [])

  // Every 7 s the next one, unless the mouse is on it or the tab is hidden.
  useEffect(() => {
    if (ads.length < 2) return
    const id = window.setInterval(() => {
      if (hovering.current || document.hidden) return
      go((shown + 1) % ads.length)
    }, HOLD)
    return () => clearInterval(id)
  }, [ads.length, shown, go])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  useEffect(() => {
    if (preview || !ad || seen.current.has(ad.id)) return
    seen.current.add(ad.id)
    markAdSeen(ad.id).catch(() => {})
  }, [ad, preview])

  if (!ad) return null
  const today = asOf ?? beijingToday()
  const v = view(ad, t, i18n.language, today)
  const p = PALETTES[ad.palette]
  const champion = ad.kind === 'champion'
  const cheer = cheers[ad.id] ?? { cheers: ad.cheers, cheered: ad.cheered }

  const toggleCheer = async () => {
    const flipped = { cheers: cheer.cheers + (cheer.cheered ? -1 : 1), cheered: !cheer.cheered }
    setCheers((c) => ({ ...c, [ad.id]: flipped }))
    if (preview) return
    try {
      const saved = await cheerAd(ad.id)
      setCheers((c) => ({ ...c, [ad.id]: saved }))
    } catch {
      setCheers((c) => ({ ...c, [ad.id]: cheer }))
    }
  }

  const dismiss = () => {
    queryClient.setQueryData<HomeAd[]>(HOME_ADS_KEY, (list) => list?.filter((x) => x.id !== ad.id))
    dismissAd(ad.id).catch(() => {})
  }

  const report = async () => {
    const student = ad.kind === 'poll' || ad.kind === 'discussion'
    const reason = window.prompt(t(student ? 'ads.reportPromptStudent' : 'ads.reportPrompt'))?.trim()
    if (!reason) return
    try {
      await reportAd(ad.id, reason.slice(0, 200))
      toast.success(t('ads.reported'))
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const tilt = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = root.current
    if (!el || e.pointerType !== 'mouse' || reducedMotion()) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--px', ((e.clientX - r.left) / r.width).toFixed(3))
    el.style.setProperty('--py', ((e.clientY - r.top) / r.height).toFixed(3))
    el.classList.add('tilting')
  }

  const style = {
    '--c1': p.c1,
    '--c2': p.c2,
    '--c3': p.c3,
    '--base': p.base,
    '--hold': `${HOLD / 1000}s`,
  } as CSSProperties

  return (
    <div className="adb-wrap">
      <div
        ref={root}
        className={champion ? 'adb champion' : 'adb'}
        style={style}
        aria-roledescription={t('ads.aria')}
        onPointerEnter={() => (hovering.current = true)}
        onPointerMove={tilt}
        onPointerLeave={() => {
          hovering.current = false
          root.current?.classList.remove('tilting')
        }}
      >
        {revealed && (
          <Fragment key={`content-${turn}`}>
            {v.rays && (
              <div className="adb-rays">
                {RAY_WIDTHS.map((w, i) => (
                  <i
                    key={i}
                    className="adb-ray"
                    style={{
                      width: w,
                      background: `var(--c${(i % 3) + 1})`,
                      animationDelay: `${i * 0.09}s`,
                    }}
                  />
                ))}
              </div>
            )}
            <div className="adb-count">{v.count}</div>
            <div className="adb-body">
              <span className={v.me ? 'adb-tag with-me' : 'adb-tag'}>
                {v.me && (
                  <span className="adb-me">
                    {v.me.url ? <img src={v.me.url} alt="" /> : initials(v.me.name)}
                  </span>
                )}
                {v.tag}
              </span>
              <h3 className="adb-title">{ad.title}</h3>
              <p className="adb-line">{line(ad, t)}</p>
              {v.shares && (
                <div className="adb-shares" aria-hidden>
                  {v.shares.map((x, k) => (
                    <i key={k} style={{ '--v': x } as CSSProperties} />
                  ))}
                </div>
              )}
            </div>
            {champion && (
              <div className="adb-trophy" aria-hidden>
                <div className="glow" />
                {glFailed ? (
                  <Trophy className="fallback" />
                ) : (
                  <Suspense fallback={null}>
                    <Trophy3D onFail={() => setGlFailed(true)} />
                  </Suspense>
                )}
                {SPARKS.map(([x, y], k) => (
                  <i
                    key={k}
                    className="adb-spark"
                    style={{ left: x, top: y, animationDelay: `${k * 0.9}s` }}
                  />
                ))}
              </div>
            )}
            <div className="adb-side">
              {v.soft && <span className="adb-soft">{v.soft}</span>}
              {v.cheer && (
                <button
                  type="button"
                  className={`adb-like${cheer.cheered ? ' on' : ''}${v.go ? ' hide-small' : ''}`}
                  aria-pressed={cheer.cheered}
                  onClick={toggleCheer}
                >
                  <span className="h">{v.cheerIcon}</span>{' '}
                  {t(v.cheer, { count: cheer.cheers })}
                </button>
              )}
              {v.go && ad.link && (
                <Link to={ad.link} className="adb-go">
                  {v.go}
                </Link>
              )}
            </div>
          </Fragment>
        )}
        {champion && <div className="adb-holo" />}
        {!preview && (
          <div className="adb-corner">
            {ad.kind !== 'champion' && ad.kind !== 'notice' && (
              <button type="button" className="flag" title={t('ads.report')} onClick={report}>
                <Flag className="size-3" />
              </button>
            )}
            <button type="button" title={t('ads.dismiss')} aria-label={t('ads.dismiss')} onClick={dismiss}>
              <X className="size-3.5" />
            </button>
          </div>
        )}
        {ads.length > 1 && (
          <div className="adb-bars">
            {ads.map((x, k) => (
              <button
                key={x.id}
                type="button"
                aria-label={x.title}
                className={k < shown ? 'done' : k === shown ? 'now' : ''}
                onClick={() => k !== shown && go(k)}
              />
            ))}
          </div>
        )}
        {wipe && (
          <div key={`wipe-${wipe.id}`} className={wipe.fade ? 'adb-wipe fade' : 'adb-wipe'}>
            {wipe.pieces}
          </div>
        )}
      </div>
    </div>
  )
}
