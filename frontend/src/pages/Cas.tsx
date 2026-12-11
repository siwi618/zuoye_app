import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

const TABS = ['clubs', 'journeys'] as const

// CAS: 校内社团 and 世界旅途, two tabs (?tab=journeys; the clubs have no parameter).
// Empty for now; the clubs and the journeys come next.
export function Cas() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((x) => x === params.get('tab')) ?? 'clubs'

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t('cas.title')}</h1>
        <p className="text-muted-foreground">{t('cas.subtitle')}</p>
      </header>

      <div className="rounded-2xl border border-border/60 bg-card/70 p-3 shadow-soft backdrop-blur">
        <div className="flex flex-wrap gap-2">
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setParams(key === 'clubs' ? {} : { tab: key }, { replace: true })}
              className={cn(
                'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                tab === key
                  ? 'bg-brand-100 text-brand-700'
                  : 'text-muted-foreground hover:bg-secondary',
              )}
            >
              {t(`cas.tabs.${key}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
        <p className="font-medium">{t(`cas.tabs.${tab}`)}</p>
        <p className="text-sm text-muted-foreground">{t(`cas.soon.${tab}`)}</p>
      </div>
    </div>
  )
}
