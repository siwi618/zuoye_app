import { useEffect, useRef, useState, type ReactNode } from 'react'

// A top-bar link with a menu that drops down under it (工具瑚, 请求广场). Mouse: hover opens it,
// and clicking the link opens or closes it as often as you like (the link still navigates).
// Phones have no hover and keep the plain link. Keyboard: the menu opens when the link gets focus,
// Tab walks through it, Esc closes it and puts focus back on the link. Picking something closes it.
const OPEN_DELAY = 80
const CLOSE_DELAY = 180

export function NavHoverMenu({
  label,
  children,
  panel,
  onOpen,
}: {
  // Names the menu for screen readers.
  label: string
  // Draws the link; told whether the menu is open so its little arrow can turn.
  children: (open: boolean) => ReactNode
  // What the menu holds.
  panel: ReactNode
  // Called whenever the menu is about to open (e.g. to start loading what it shows).
  onOpen?: () => void
}) {
  const [open, setOpen] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const box = useRef<HTMLDivElement>(null)
  const drop = useRef<HTMLDivElement>(null)
  // Esc hands focus back to the link; that focus must not open the menu again.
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
  // Esc also closes a menu opened by hovering, when the focus is somewhere else on the page.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !box.current?.contains(document.activeElement)) close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div
      ref={box}
      className="relative"
      onPointerEnter={(e) => {
        // A tap on a touch screen would open the menu and follow the link at once: links only.
        if (e.pointerType !== 'mouse') return
        onOpen?.()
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
        onOpen?.()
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
      onClick={(e) => {
        if (drop.current?.contains(e.target as Node)) return close()
        window.clearTimeout(timer.current)
        onOpen?.()
        setOpen((o) => !o)
      }}
    >
      {children(open)}
      {open && (
        // The top padding is an invisible bridge from the link down to the panel, so moving the
        // pointer onto the panel doesn't close it.
        <div ref={drop} className="absolute top-full left-1/2 z-50 -translate-x-1/2 pt-4">
          <div
            role="group"
            aria-label={label}
            className="rounded-2xl border border-border/70 bg-popover p-3 text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-2"
          >
            {panel}
          </div>
        </div>
      )}
    </div>
  )
}
