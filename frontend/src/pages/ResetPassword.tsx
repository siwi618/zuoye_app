import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowRight, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthShell } from '@/components/AuthShell'
import { supabase } from '@/api/supabase'
import { useAuthStore } from '@/store/auth'

/** /reset-password — where the emailed link lands, already signed in: choose a new password. */
export function ResetPassword() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const session = useAuthStore((s) => s.session)
  const loading = useAuthStore((s) => s.loading)
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      toast.success(t('auth.resetDone'))
      navigate('/', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('auth.resetFailed'))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">…</div>
  }

  return (
    <AuthShell>
      <div className="space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">{t('auth.resetTitle')}</h1>
          <p className="text-muted-foreground">
            {session ? t('auth.resetSubtitle', { email: session.user.email }) : t('auth.resetExpired')}
          </p>
        </div>

        {session ? (
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="password">{t('auth.newPassword')}</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder={t('auth.passwordPlaceholder')}
                  className="pl-10"
                />
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={submitting}>
              {submitting ? '…' : t('auth.resetSave')}
              {!submitting && <ArrowRight className="size-4" />}
            </Button>
          </form>
        ) : (
          <Link to="/forgot-password" className="font-medium text-primary hover:underline">
            {t('auth.resetAgain')}
          </Link>
        )}
      </div>
    </AuthShell>
  )
}
