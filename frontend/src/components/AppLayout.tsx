import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Award, ChevronUp, Languages, LogOut, MessageSquareText, UserRound } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Brand } from '@/components/Brand'
import { GradeReminder } from '@/components/GradeReminder'
import { ModerationAlert } from '@/components/ModerationAlert'
import { ReviewReminder } from '@/components/ReviewReminder'
import { useHasNewBadges } from '@/api/profile'
import { useCouncil } from '@/api/guide'
import { useCasMe } from '@/api/cas'
import { useSuggestionDots } from '@/api/suggestions'
import { RedDot } from '@/components/RedDot'
import { ToolsNavMenu } from '@/components/toolbox/ToolsNavMenu'
import { PlazaNavMenu } from '@/components/plaza/PlazaNavMenu'
import { useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'

export function AppLayout() {
  const { t, i18n } = useTranslation()
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const toggleLang = () => {
    void i18n.changeLanguage(i18n.language.startsWith('zh') ? 'en' : 'zh')
  }

  const newBadges = useHasNewBadges()
  // Site maintainers (migration 0041): 意见箱 in the avatar menu, with a dot while any are new.
  const suggest = useSuggestionDots(!!user).data
  const suggestWaiting = suggest?.maintainer ? suggest.waiting : 0
  const avatarDot = newBadges || suggestWaiting > 0
  // 「学生会」 shows after 排行榜 only for the student council (migration 0034).
  const council = useCouncil(!!user).data
  const onCouncil = !!council?.role
  // …with a red dot for the president and vice while home-page ads wait for them (migration 0044).
  const adsWaiting = council?.ads_waiting ?? 0
  // One list for the desktop bar and the phone row below it.
  // The CAS lead sees a red dot on CAS while club applications wait for them (migration 0036).
  const casMe = useCasMe(!!user).data
  const casWaiting = casMe?.is_lead ? casMe.waiting : 0
  // 请求广场 also stays lit on a request's or post's own page and their new-post forms.
  const { pathname } = useLocation()
  const inPlaza = /^\/(plaza|requests|forum|polls)(\/|$)/.test(pathname)
  const navItems: { to: string; label: string; end?: boolean; dot?: boolean; lit?: boolean }[] = [
    { to: '/', label: t('nav.dashboard'), end: true },
    { to: '/plaza', label: t('nav.plaza'), lit: inPlaza },
    { to: '/mine', label: t('nav.mine') },
    { to: '/tools', label: t('nav.tools') },
    { to: '/cas', label: t('nav.cas'), dot: casWaiting > 0 },
    { to: '/leaderboard', label: t('nav.leaderboard') },
    ...(onCouncil ? [{ to: '/council', label: t('nav.council'), dot: adsWaiting > 0 }] : []),
  ]
  const initials = (user?.user_metadata?.display_name ?? user?.email ?? '?')
    .toString()
    .trim()
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="min-h-screen text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/65">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-6">
          <Link to="/" aria-label="Home">
            <Brand size="md" />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => {
              // 请求广场 and 工具瑚 carry a small arrow: it points up, and turns down while their menu is open.
              const link = (menuOpen?: boolean) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'relative rounded-full px-4 py-2 text-sm font-medium transition-colors',
                      isActive || item.lit
                        ? 'text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span>{item.label}</span>
                      {menuOpen !== undefined && (
                        <ChevronUp
                          aria-hidden
                          className={cn(
                            'ml-0.5 inline-block size-3.5 align-[-2px] transition-transform duration-200 motion-reduce:transition-none',
                            menuOpen && 'rotate-180',
                          )}
                        />
                      )}
                      {item.dot && <RedDot className="absolute top-1.5 right-1.5 size-2" />}
                      <span
                        className={cn(
                          'pointer-events-none absolute inset-x-3 -bottom-[18px] h-[3px] rounded-full bg-primary transition-opacity',
                          isActive || item.lit ? 'opacity-100' : 'opacity-0',
                        )}
                      />
                    </>
                  )}
                </NavLink>
              )
              return item.to === '/tools' ? (
                <ToolsNavMenu key={item.to}>{(open) => link(open)}</ToolsNavMenu>
              ) : item.to === '/plaza' ? (
                <PlazaNavMenu key={item.to}>{(open) => link(open)}</PlazaNavMenu>
              ) : (
                link()
              )
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleLang}
              className="gap-1.5 rounded-full text-muted-foreground hover:text-foreground"
            >
              <Languages className="size-4" />
              {i18n.language.startsWith('zh') ? 'EN' : '中'}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  aria-label={
                    newBadges ? t('nav.newBadge') : suggestWaiting > 0 ? t('suggest.waiting', { n: suggestWaiting }) : undefined
                  }
                  className="relative h-10 w-10 rounded-full p-0 ring-1 ring-border hover:ring-primary/50"
                >
                  <Avatar className="size-9">
                    <AvatarFallback className="bg-brand-100 font-semibold text-brand-700">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  {avatarDot && <RedDot className="absolute top-0 right-0" />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col">
                    <span className="text-sm font-medium">
                      {user?.user_metadata?.display_name ?? t('nav.profile')}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user?.email}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/profile')}>
                  <UserRound className="mr-2 size-4" />
                  {t('nav.profile')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/badges')}>
                  <Award className="mr-2 size-4" />
                  {t('nav.badges')}
                  {newBadges && <RedDot className="ml-auto" label={t('nav.newBadge')} />}
                </DropdownMenuItem>
                {suggest?.maintainer && (
                  <DropdownMenuItem onClick={() => navigate('/suggestions')}>
                    <MessageSquareText className="mr-2 size-4" />
                    {t('suggest.menu')}
                    {suggestWaiting > 0 && (
                      <span className="ml-auto rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white">
                        {suggestWaiting}
                      </span>
                    )}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={handleSignOut}>
                  <LogOut className="mr-2 size-4" />
                  {t('nav.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* mobile nav row */}
        <nav className="flex items-center gap-1 overflow-x-auto border-t border-border/60 px-3 py-2 lg:hidden">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                  isActive || item.lit
                    ? 'bg-brand-100 text-brand-700'
                    : 'text-muted-foreground hover:bg-secondary',
                )
              }
            >
              <span className="relative">
                {item.label}
                {item.dot && <RedDot className="absolute -top-1 -right-2.5 size-2" />}
              </span>
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10">
        <ReviewReminder />
        <GradeReminder />
        <Outlet />
      </main>
      <ModerationAlert />
    </div>
  )
}
