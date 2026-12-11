import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MyRequests } from '@/pages/MyRequests'
import { MyTasks } from '@/pages/MyTasks'
import { cn } from '@/lib/utils'

const TABS = ['requests', 'tasks'] as const

// 我的请求与接单: the requests you posted and the ones you took on, one page with two tabs
// (?tab=tasks; the requests have no parameter). Inside each, 进行中 / 历史 is ?list=history.
export function Mine() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((x) => x === params.get('tab')) ?? 'requests'

  const switcher = (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-secondary/70 p-1 sm:inline-grid sm:w-80">
      {TABS.map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={tab === key}
          onClick={() => setParams(key === 'requests' ? {} : { tab: key })}
          className={cn(
            'rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
            tab === key
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {t(key === 'requests' ? 'nav.myRequests' : 'nav.myTasks')}
        </button>
      ))}
    </div>
  )

  // A key per tab, so switching starts the other list afresh (its chips and filters).
  return tab === 'tasks' ? (
    <MyTasks key="tasks" title={t('nav.mine')} switcher={switcher} />
  ) : (
    <MyRequests key="requests" title={t('nav.mine')} switcher={switcher} />
  )
}
