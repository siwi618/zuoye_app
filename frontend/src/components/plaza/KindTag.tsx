import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

// What a card on 请求广场 is: a one-to-one 求助, a 讨论 post, or a 投票. Every card and detail
// page starts with it, so the three can be told apart at a glance; each has a fixed look and its
// name in words, never colour alone.
export type PlazaKind = 'request' | 'discussion' | 'poll'

const LOOK: Record<PlazaKind, string> = {
  request: 'bg-primary text-primary-foreground',
  discussion: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
  poll: 'bg-violet-600 text-white',
}

export function KindTag({ kind, className }: { kind: PlazaKind; className?: string }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-bold',
        LOOK[kind],
        className,
      )}
    >
      {t(`plaza.kind.${kind}`)}
    </span>
  )
}
