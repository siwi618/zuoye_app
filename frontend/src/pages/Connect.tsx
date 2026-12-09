import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowRight, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AuthShell } from '@/components/AuthShell'
import { apiFetch } from '@/api/client'
import { useMyProfile } from '@/api/profile'
import { useAuthStore } from '@/store/auth'

// Partner pages that may use a Coral Study sign-in (the backend keeps the same list in
// routers/connect.py and decides where the sign-in link lands).
const APPS: Record<string, { home: string }> = {
  jianding: { home: 'https://play.studycoral.com/jianding/' },
}

/** /connect?app=… — "Continue to <app> as <you>", then off to the app, signed in there too. */
export function Connect() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const appKey = params.get('app') ?? ''
  const app = APPS[appKey]
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const { data: profile } = useMyProfile()
  const [going, setGoing] = useState(false)

  if (!app) {
    return (
      <AuthShell>
        <div className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight">{t('connect.unknownTitle')}</h1>
          <p className="text-muted-foreground">{t('connect.unknownBody')}</p>
          <a href="/" className="font-medium text-primary hover:underline">
            {t('connect.backHome')}
          </a>
        </div>
      </AuthShell>
    )
  }

  const appName = t(`connect.apps.${appKey}`)

  const go = async () => {
    setGoing(true)
    try {
      const { url } = await apiFetch<{ url: string }>('/connect', {
        method: 'POST',
        body: JSON.stringify({ app: appKey }),
      })
      window.location.assign(url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('connect.failed'))
      setGoing(false)
    }
  }

  return (
    <AuthShell>
      <div className="space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">
            {t('connect.title', { app: appName })}
          </h1>
          <p className="text-muted-foreground">{t('connect.subtitle', { app: appName })}</p>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
          <span className="grid size-10 place-items-center rounded-full bg-primary/10 text-primary">
            <UserRound className="size-5" />
          </span>
          <div className="min-w-0">
            <div className="truncate font-medium">{profile?.display_name ?? '…'}</div>
            <div className="truncate text-sm text-muted-foreground">{user?.email}</div>
          </div>
        </div>

        <div className="space-y-3">
          <Button size="lg" className="w-full" onClick={() => void go()} disabled={going}>
            {going ? '…' : t('connect.continue', { app: appName })}
            {!going && <ArrowRight className="size-4" />}
          </Button>
          <div className="flex items-center justify-between text-sm">
            {/* Signing out sends ProtectedRoute back to /login, which returns here afterwards. */}
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => void signOut()}
              disabled={going}
            >
              {t('connect.switchAccount')}
            </button>
            <a href={app.home} className="text-muted-foreground hover:text-foreground">
              {t('connect.cancel')}
            </a>
          </div>
        </div>
      </div>
    </AuthShell>
  )
}
