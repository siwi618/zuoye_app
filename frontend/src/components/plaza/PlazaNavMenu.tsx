import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { HandHelping, LayoutGrid, MessagesSquare, Plus, Vote } from 'lucide-react'
import { NavHoverMenu } from '@/components/NavHoverMenu'
import { cn } from '@/lib/utils'

// Hover 请求广场 in the desktop top bar: its four tabs on the left, the three things to post on
// the right, so either is one click away from any page. The link itself still opens 全部.
const BROWSE = [
  { key: 'all', to: '/plaza', icon: LayoutGrid, tone: 'bg-brand-100 text-brand-700' },
  { key: 'request', to: '/plaza?type=request', icon: HandHelping, tone: 'bg-primary text-primary-foreground' },
  { key: 'discussion', to: '/plaza?type=discussion', icon: MessagesSquare, tone: 'bg-slate-500 text-white' },
  { key: 'poll', to: '/plaza?type=poll', icon: Vote, tone: 'bg-violet-600 text-white' },
] as const

const PUBLISH = [
  { key: 'request', to: '/requests/new', tone: 'text-primary' },
  { key: 'discussion', to: '/forum/new', tone: 'text-slate-600' },
  { key: 'poll', to: '/polls/new', tone: 'text-violet-700' },
] as const

const row =
  'flex items-start gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-brand-50 focus-visible:bg-brand-50 focus-visible:outline-none'

export function PlazaNavMenu({ children }: { children: (open: boolean) => ReactNode }) {
  const { t } = useTranslation()
  return (
    <NavHoverMenu
      label={t('nav.plaza')}
      panel={
        <div className="grid grid-cols-[14rem_12rem] gap-1">
          <section className="space-y-1">
            <h3 className="px-2.5 pt-1 pb-1.5 text-xs font-semibold text-muted-foreground">
              {t('plaza.menu.browse')}
            </h3>
            {BROWSE.map(({ key, to, icon: Icon, tone }) => (
              <Link key={key} to={to} className={row}>
                <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl', tone)}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">
                    {t(`plaza.tab.${key}`)}
                  </span>
                  <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                    {t(`plaza.menu.blurb.${key}`)}
                  </span>
                </span>
              </Link>
            ))}
          </section>
          <section className="space-y-1 border-l border-border/60 pl-1">
            <h3 className="px-2.5 pt-1 pb-1.5 text-xs font-semibold text-muted-foreground">
              {t('plaza.menu.publish')}
            </h3>
            {PUBLISH.map(({ key, to, tone }) => (
              <Link key={key} to={to} className={cn(row, 'items-center')}>
                <span className={cn('grid size-7 shrink-0 place-items-center rounded-lg bg-secondary', tone)}>
                  <Plus className="size-4" />
                </span>
                <span className="text-sm font-medium text-foreground">
                  {t(`plaza.menu.new.${key}`)}
                </span>
              </Link>
            ))}
          </section>
        </div>
      }
    >
      {children}
    </NavHoverMenu>
  )
}
