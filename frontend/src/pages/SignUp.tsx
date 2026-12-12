import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ArrowRight, Languages, Lock, Mail, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AuthShell } from '@/components/AuthShell'
import { supabase } from '@/api/supabase'
import { checkDisplayName } from '@/api/client'
import { returnPath } from '@/lib/authReturn'

export function SignUp() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    const to = returnPath(location.state)
    try {
      const name = await checkDisplayName(displayName)
      if (name.taken) throw new Error(t('auth.displayNameTaken', { name: displayName.trim() }))
      if (!name.allowed) throw new Error(t('auth.displayNameRejected'))
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          // Came here on the way to somewhere (e.g. /connect): the confirmation link goes back there.
          ...(to !== '/' && { emailRedirectTo: `${window.location.origin}${to}` }),
        },
      })
      // An email that is already registered comes back one of two ways, depending on the
      // project's email settings: an explicit user_already_exists error (what studycoral.com
      // gets), or no error and a user without identities (so addresses can't be probed).
      const alreadyRegistered =
        error?.code === 'user_already_exists' ||
        (!error && data.user && data.user.identities?.length === 0)
      if (error && !alreadyRegistered) throw error

      if (alreadyRegistered) {
        toast.error(t('auth.alreadyRegistered'))
        navigate('/login', { replace: true, state: location.state })
      } else if (data.session) {
        toast.success(t('auth.welcome'))
        navigate(to, { replace: true })
      } else {
        toast.success(t('auth.checkEmail'))
        navigate('/login', { replace: true, state: location.state })
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('auth.signUpFailed')
      toast.error(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <div className="space-y-8">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">{t('auth.createAccount')}</h1>
          <p className="text-muted-foreground">{t('auth.signUpSubtitle')}</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="displayName">{t('auth.displayName')}</Label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                autoComplete="nickname"
                placeholder={t('auth.displayNamePlaceholder')}
                className="pl-10"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">{t('auth.email')}</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="you@school.com"
                className="pl-10"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t('auth.password')}</Label>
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
            {submitting ? '…' : t('auth.signUp')}
            {!submitting && <ArrowRight className="size-4" />}
          </Button>
        </form>

        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {t('auth.haveAccount')}{' '}
            <Link to="/login" state={location.state} className="font-medium text-primary hover:underline">
              {t('auth.signIn')}
            </Link>
          </span>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
            onClick={() =>
              void i18n.changeLanguage(i18n.language.startsWith('zh') ? 'en' : 'zh')
            }
          >
            <Languages className="size-4" />
            {i18n.language.startsWith('zh') ? 'EN' : '中'}
          </button>
        </div>
      </div>
    </AuthShell>
  )
}
