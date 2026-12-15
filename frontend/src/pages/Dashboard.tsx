import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Plus, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HomeAds } from '@/components/home/HomeAds'
import { LatestPanels } from '@/components/home/LatestPanels'
import { TodoPanel } from '@/components/home/TodoPanel'
import { WaitingStrip } from '@/components/plaza/WaitingStrip'
import { useAuthStore } from '@/store/auth'

// The home page (2026-12-15, Ken's layout): a greeting with the three ways to post, then what the
// caller has to deal with (only when there is something), requests waiting for help, and open polls
// beside the newest discussions; the home-page ads (主页广告位) right under the greeting.
export function Dashboard() {
  const { t } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const displayName =
    (user?.user_metadata?.display_name as string | undefined) ??
    user?.email?.split('@')[0] ??
    ''

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border/60 bg-gradient-to-br from-brand-100 via-card to-card px-6 py-8 shadow-soft sm:px-10 sm:py-10">
        <div
          className="pointer-events-none absolute -top-24 -right-24 size-64 rounded-full bg-primary/20 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-12 size-72 rounded-full bg-primary/10 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-background/70 px-3 py-1 text-xs font-medium text-brand-700 ring-1 ring-inset ring-brand-200/70 backdrop-blur">
              <Sparkles className="size-3.5" />
              {t('app.tagline')}
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {displayName ? `Hi, ${displayName}` : t('nav.dashboard')}
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground">
              {t('dashboard.heroHint')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/requests/new">
              <Button size="lg" className="shadow-soft">
                <Plus className="size-4" />
                {t('plaza.menu.new.request')}
              </Button>
            </Link>
            <Link to="/forum/new">
              <Button size="lg" variant="outline" className="bg-background/70">
                {t('plaza.menu.new.discussion')}
              </Button>
            </Link>
            <Link to="/polls/new">
              <Button size="lg" variant="outline" className="bg-background/70">
                {t('plaza.menu.new.poll')}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <HomeAds />
      <TodoPanel />

      <WaitingStrip
        whenEmpty={
          <p className="rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            {t('dashboard.waitingEmpty')}{' '}
            <Link to="/requests/new" className="font-medium text-brand-700 hover:underline">
              {t('dashboard.waitingEmptyAction')}
            </Link>
          </p>
        }
      />

      <LatestPanels />
    </div>
  )
}
