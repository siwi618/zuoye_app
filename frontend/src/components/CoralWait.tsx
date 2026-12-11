import { useTranslation } from 'react-i18next'
import { LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

// Shown while something slow is on its way (the server can be a second or two off from school):
// 「珊瑚正在拼命搜索…」 for a search, 「珊瑚正在拼命加载…」 otherwise, with a turning circle so it
// never looks as if nothing is happening.
export function CoralWait({
  kind = 'load',
  className,
}: {
  kind?: 'load' | 'search'
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <span
      role="status"
      className={cn('inline-flex items-center gap-1.5 text-sm text-muted-foreground', className)}
    >
      <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
      {t(kind === 'search' ? 'common.searching' : 'common.loading')}
    </span>
  )
}
