import { useTranslation } from 'react-i18next'
import type { SuggestionStatus } from '@/api/suggestions'
import { cn } from '@/lib/utils'

const STYLE: Record<SuggestionStatus, string> = {
  new: 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300',
  doing: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  done: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  declined: 'bg-secondary text-muted-foreground',
}

// 已收到 / 在做 / 已解决 / 暂不做
export function StatusTag({ status, className }: { status: SuggestionStatus; className?: string }) {
  const { t } = useTranslation()
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', STYLE[status], className)}>
      {t(`suggest.status.${status}`)}
    </span>
  )
}
