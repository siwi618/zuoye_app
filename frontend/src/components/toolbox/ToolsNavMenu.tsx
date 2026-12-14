import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { GUIDE_TOOL, TOOL_CATEGORIES, useGuideTool } from '@/components/toolbox/catalog'
import type { Tool } from '@/components/toolbox/types'

// Hover 工具瑚 in the desktop top bar and every tool drops down under it, grouped by subject, so a
// tool is one click away from any page. The 工具瑚 link itself still opens the coral. Phones have
// no hover and keep the plain link. Keyboard: the menu opens when the link gets focus, Tab walks
// through the tools, Esc closes it and puts focus back on the link.
const OPEN_DELAY = 80
const CLOSE_DELAY = 180

// `children` draws the 工具瑚 link; it is told whether the menu is open so its little arrow can turn.
export function ToolsNavMenu({ children }: { children: (open: boolean) => ReactNode }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  // 活动指南 depends on the council and today's events: only ask once the menu has been opened.
  const [wanted, setWanted] = useState(false)
  const guide = useGuideTool(wanted)
  const timer = useRef<number | undefined>(undefined)
  const box = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // Esc hands focus back to the 工具瑚 link; that focus must not open the menu again.
  const quiet = useRef(false)

  const later = (next: boolean, delay: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(next), delay)
  }
  const close = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const groups: { key: string; tools: Tool[] }[] = [
    ...TOOL_CATEGORIES.map((c) => ({
      key: c.key,
      tools: c.tools.filter((x) => x.status === 'live'),
    })),
    ...(guide.show ? [{ key: 'council', tools: [GUIDE_TOOL] }] : []),
  ].filter((g) => g.tools.length > 0)

  return (
    <div
      ref={box}
      className="relative"
      onPointerEnter={(e) => {
        // A tap on a touch screen would open the menu and follow the link at once: links only.
        if (e.pointerType !== 'mouse') return
        setWanted(true)
        later(true, OPEN_DELAY)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== 'mouse') return
        later(false, CLOSE_DELAY)
      }}
      onFocus={(e) => {
        if (quiet.current) {
          quiet.current = false
          return
        }
        if (!(e.target as HTMLElement).matches(':focus-visible')) return
        setWanted(true)
        window.clearTimeout(timer.current)
        setOpen(true)
      }}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null)) close()
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        close()
        quiet.current = true
        box.current?.querySelector<HTMLElement>('a')?.focus()
      }}
      // Picking a tool closes the menu; clicking 工具瑚 itself opens or closes it, as often as you
      // like (the link still goes to the coral).
      onClick={(e) => {
        if (panel.current?.contains(e.target as Node)) return close()
        window.clearTimeout(timer.current)
        setWanted(true)
        setOpen((o) => !o)
      }}
    >
      {children(open)}
      {open && (
        // The top padding is an invisible bridge from the link down to the panel, so moving the
        // pointer onto the panel doesn't close it.
        <div ref={panel} className="absolute top-full left-1/2 z-50 -translate-x-1/2 pt-4">
          <div
            role="group"
            aria-label={t('nav.tools')}
            className="grid auto-cols-[12rem] grid-flow-col xl:auto-cols-[13.5rem] gap-1 rounded-2xl border border-border/70 bg-popover p-3 text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2"
          >
            {groups.map((g) => (
              <section key={g.key} className="space-y-1">
                <h3 className="px-2.5 pt-1 pb-1.5 text-xs font-semibold text-muted-foreground">
                  {t(`tools.categories.${g.key}`)}
                </h3>
                {g.tools.map((tool) => (
                  <Link
                    key={tool.key}
                    to={tool.to!}
                    className="flex items-start gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none"
                  >
                    <img src={tool.icon} alt="" className="mt-0.5 size-9 shrink-0" />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">
                        {t(`tools.items.${tool.key}`)}
                      </span>
                      <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                        {t(`tools.blurbs.${tool.key}`)}
                      </span>
                    </span>
                  </Link>
                ))}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
