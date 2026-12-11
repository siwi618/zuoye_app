import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ClubLogo } from '@/components/cas/ClubBits'
import { CAS_TYPE_STYLE } from '@/lib/cas'
import { applyClub, CAS_ME_KEY, CAS_TYPES, type CasType } from '@/api/cas'
import { uploadMedia, type MediaRead } from '@/api/media'
import { cn } from '@/lib/utils'

const LOGO_SIZE = 256

// A logo is shown small: crop the middle square and shrink it to 256 × 256 before upload.
async function squareLogo(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(LOGO_SIZE, side)
  canvas
    .getContext('2d')!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    )
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', 0.9),
  )
  return blob ? new File([blob], 'logo.webp', { type: 'image/webp' }) : file
}

// 申请创建社团 (migration 0036): the CAS lead approves it and the applicant becomes 社长. The
// advisor, when and where are the school's to set, so the lead fills them in, not this form.
export function CasApply() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [tagline, setTagline] = useState('')
  const [types, setTypes] = useState<CasType[]>([])
  const [intro, setIntro] = useState('')
  const [note, setNote] = useState('')
  const [logo, setLogo] = useState<MediaRead | null>(null)
  const [uploading, setUploading] = useState(false)

  const submit = useMutation({
    mutationFn: applyClub,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CAS_ME_KEY })
      toast.success(t('cas.apply.submitted'))
      navigate('/cas', { replace: true })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const pickLogo = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try {
      setLogo(await uploadMedia(await squareLogo(file)))
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!types.length) {
      toast.error(t('cas.apply.needType'))
      return
    }
    submit.mutate({
      name: name.trim(),
      tagline: tagline.trim(),
      intro: intro.trim(),
      cas_types: types,
      logo_id: logo?.id ?? null,
      note: note.trim(),
    })
  }

  const toggleType = (x: CasType) =>
    setTypes(types.includes(x) ? types.filter((y) => y !== x) : [...types, x])

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        to="/cas"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t('cas.apply.back')}
      </Link>

      <Card className="overflow-hidden">
        <CardHeader className="gap-3 border-b border-border/60 pb-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700">
              <Users className="size-5" />
            </span>
            <div>
              <CardTitle className="text-xl">{t('cas.apply.title')}</CardTitle>
              <CardDescription>{t('cas.apply.subtitle')}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="club-name">{t('cas.apply.name')}</Label>
              <Input
                id="club-name"
                value={name}
                required
                maxLength={30}
                placeholder={t('cas.apply.namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="club-tagline">
                {t('cas.apply.tagline')}
                <span className="font-normal text-muted-foreground">{t('cas.apply.taglineHint')}</span>
              </Label>
              <Input
                id="club-tagline"
                value={tagline}
                required
                maxLength={40}
                onChange={(e) => setTagline(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>
                {t('cas.apply.types')}
                <span className="font-normal text-muted-foreground">{t('cas.apply.typesHint')}</span>
              </Label>
              <div className="flex flex-wrap gap-2">
                {CAS_TYPES.map((x) => (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={types.includes(x)}
                    onClick={() => toggleType(x)}
                    className={cn(
                      'rounded-xl px-4 py-2 text-sm font-semibold ring-1 transition-colors',
                      types.includes(x)
                        ? cn(CAS_TYPE_STYLE[x], 'ring-current')
                        : 'text-muted-foreground ring-border hover:bg-secondary',
                    )}
                  >
                    {t(`cas.types.${x}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="club-intro">{t('cas.apply.intro')}</Label>
              <Textarea
                id="club-intro"
                value={intro}
                rows={6}
                maxLength={2000}
                placeholder={t('cas.apply.introPlaceholder')}
                onChange={(e) => setIntro(e.target.value)}
              />
              <p className="text-right text-xs text-muted-foreground">{intro.length} / 2000</p>
            </div>

            <div className="space-y-2">
              <Label>
                {t('cas.apply.logo')}
                <span className="font-normal text-muted-foreground">{t('cas.apply.logoHint')}</span>
              </Label>
              <div className="flex items-center gap-3">
                <ClubLogo club={{ name: name || '?', logo }} className="size-14" />
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void pickLogo(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploading}
                  onClick={() => fileInput.current?.click()}
                >
                  {uploading ? '…' : logo ? t('cas.apply.logoChange') : t('cas.apply.logoUpload')}
                </Button>
                {logo && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setLogo(null)}>
                    {t('cas.apply.logoRemove')}
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="club-note">
                {t('cas.apply.note')}
                <span className="font-normal text-muted-foreground">{t('cas.apply.noteHint')}</span>
              </Label>
              <Textarea
                id="club-note"
                value={note}
                rows={2}
                maxLength={300}
                placeholder={t('cas.apply.notePlaceholder')}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => navigate('/cas')}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={submit.isPending || uploading || !name.trim() || !tagline.trim() || !types.length}
              >
                {submit.isPending ? '…' : t('cas.apply.submit')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
