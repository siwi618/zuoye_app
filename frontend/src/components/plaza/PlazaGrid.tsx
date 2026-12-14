import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'

// The pieces every 请求广场 tab shares: the card grid and its loading, error and empty states.

export function PlazaGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
}

export function PlazaLoading() {
  const { t } = useTranslation()
  return <p className="text-muted-foreground">{t('common.loading')}</p>
}

export function PlazaError({ error }: { error: unknown }) {
  const { t } = useTranslation()
  return (
    <p className="text-destructive">{error instanceof Error ? error.message : t('common.error')}</p>
  )
}

// Nothing to show: says so plainly, and says it was the search when there is one.
export function PlazaEmpty({ searching, fallback }: { searching: boolean; fallback: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-100 text-brand-700">
        <Search className="size-5" />
      </span>
      <p className="text-sm text-muted-foreground">{searching ? t('plaza.noMatch') : fallback}</p>
    </div>
  )
}
