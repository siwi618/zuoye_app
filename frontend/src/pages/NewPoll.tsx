import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Info, Plus, Vote, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createPost } from '@/api/forum'
import { FORUM_TAG_OPTIONS } from '@/lib/constants'
import { formatDeadline } from '@/lib/poll'
import { cn } from '@/lib/utils'

const MIN_OPTIONS = 2
const MAX_OPTIONS = 10
const OPTION_MAX = 40
const HOUR = 3_600_000

// Ways to set the deadline: a fixed span from now, or a time picked by hand.
const PRESETS = ['d1', 'd3', 'w1', 'm1', 'm3', 'custom'] as const
type Preset = (typeof PRESETS)[number]

function addMonths(from: Date, months: number): Date {
  const d = new Date(from)
  d.setMonth(d.getMonth() + months)
  return d
}

function presetDeadline(preset: Exclude<Preset, 'custom'>, now = new Date()): Date {
  const days = { d1: 1, d3: 3, w1: 7 } as const
  if (preset in days) return new Date(now.getTime() + days[preset as keyof typeof days] * 24 * HOUR)
  return addMonths(now, preset === 'm1' ? 1 : 3)
}

// <input type="datetime-local"> works in local time without a zone: 2026-12-17T21:00.
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// 发起投票 (/polls/new): a question, single or multiple choice, 2–10 options and a deadline of an
// hour to three months. Nothing can be changed once it's posted.
export function NewPoll() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tag, setTag] = useState('')
  const [multi, setMulti] = useState(false)
  const [maxChoices, setMaxChoices] = useState(2)
  const [options, setOptions] = useState<string[]>(['', ''])
  const [preset, setPreset] = useState<Preset>('d3')
  const [custom, setCustom] = useState(() => toLocalInput(presetDeadline('d3')))

  const filled = options.map((o) => o.trim()).filter(Boolean)
  const duplicate = new Set(filled.map((o) => o.toLowerCase())).size !== filled.length
  const choicesCap = Math.max(MIN_OPTIONS, filled.length)
  const choices = Math.min(maxChoices, choicesCap)

  const now = new Date()
  const deadline = preset === 'custom' ? new Date(custom) : presetDeadline(preset, now)
  const deadlineOk =
    !Number.isNaN(deadline.getTime()) &&
    deadline.getTime() >= now.getTime() + HOUR &&
    deadline.getTime() <= addMonths(now, 3).getTime()

  const mutation = useMutation({
    mutationFn: createPost,
    onSuccess: (post) => {
      toast.success(t('poll.posted'))
      queryClient.setQueryData(['forum-post', post.id], post)
      void queryClient.invalidateQueries({ queryKey: ['forum-posts'] })
      navigate(`/forum/${post.id}`, { replace: true })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('forum.postFailed')),
  })

  const canSubmit =
    !!title.trim() && !!tag && filled.length >= MIN_OPTIONS && !duplicate && deadlineOk

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    // A preset counts from the moment it's sent, not from when the page opened.
    const closes = preset === 'custom' ? deadline : presetDeadline(preset)
    mutation.mutate({
      title: title.trim(),
      body: body.trim(),
      tag,
      poll: {
        multi,
        max_choices: multi ? choices : 1,
        options: filled,
        closes_at: closes.toISOString(),
      },
    })
  }

  const setOption = (i: number, value: string) =>
    setOptions((prev) => prev.map((o, j) => (j === i ? value : o)))

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t('request.back')}
      </button>

      <Card className="overflow-hidden">
        <CardHeader className="gap-3 border-b border-border/60 pb-5">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-violet-100 text-violet-700">
              <Vote className="size-5" />
            </span>
            <div>
              <CardTitle className="text-xl">{t('poll.newTitle')}</CardTitle>
              <CardDescription>{t('poll.newSubtitle')}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={onSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="title">{t('poll.question')}</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('poll.questionPlaceholder')}
                required
                maxLength={120}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="body">{t('poll.details')}</Label>
              <Textarea
                id="body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={5000}
                rows={3}
                placeholder={t('poll.detailsPlaceholder')}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="tag">{t('forum.tag')}</Label>
              <Select value={tag} onValueChange={setTag} required>
                <SelectTrigger id="tag" className="w-full">
                  <SelectValue placeholder={t('forum.tagPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {FORUM_TAG_OPTIONS.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`forumTags.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t('poll.mode')}</Label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex gap-1 rounded-full bg-secondary p-1">
                  {[false, true].map((value) => (
                    <button
                      key={String(value)}
                      type="button"
                      aria-pressed={multi === value}
                      onClick={() => setMulti(value)}
                      className={cn(
                        'rounded-full px-4 py-1.5 text-sm font-medium transition-colors',
                        multi === value
                          ? 'bg-card text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {value ? t('poll.multi') : t('poll.single')}
                    </button>
                  ))}
                </div>
                {multi && (
                  <Select
                    value={String(choices)}
                    onValueChange={(v) => setMaxChoices(Number(v))}
                  >
                    <SelectTrigger className="w-40" aria-label={t('poll.maxChoices', { count: choices })}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: choicesCap - 1 }, (_, i) => i + 2).map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {t('poll.maxChoices', { count: n })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t('poll.options')}</Label>
              <div className="space-y-2">
                {options.map((value, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span
                      className={cn(
                        'size-4 shrink-0 border-[1.5px] border-muted-foreground/50',
                        multi ? 'rounded-[4px]' : 'rounded-full',
                      )}
                    />
                    <Input
                      value={value}
                      onChange={(e) => setOption(i, e.target.value)}
                      placeholder={t('poll.optionPlaceholder', { n: i + 1 })}
                      maxLength={OPTION_MAX}
                      aria-label={t('poll.optionPlaceholder', { n: i + 1 })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground"
                      disabled={options.length <= MIN_OPTIONS}
                      aria-label={t('poll.removeOption')}
                      onClick={() => setOptions((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={options.length >= MAX_OPTIONS}
                  onClick={() => setOptions((prev) => [...prev, ''])}
                >
                  <Plus className="size-4" />
                  {t('poll.addOption')}
                </Button>
                <p
                  className={cn('text-xs', duplicate ? 'text-destructive' : 'text-muted-foreground')}
                >
                  {duplicate ? t('poll.duplicate') : t('poll.optionsHint')}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t('poll.deadline')}</Label>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={preset === p}
                    onClick={() => {
                      if (p === 'custom' && preset !== 'custom') setCustom(toLocalInput(deadline))
                      setPreset(p)
                    }}
                    className={cn(
                      'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                      preset === p
                        ? 'border-violet-300 bg-violet-50 text-violet-800'
                        : 'border-border text-muted-foreground hover:bg-secondary',
                    )}
                  >
                    {t(`poll.${p}`)}
                  </button>
                ))}
              </div>
              {preset === 'custom' && (
                <Input
                  type="datetime-local"
                  value={custom}
                  min={toLocalInput(new Date(now.getTime() + HOUR))}
                  max={toLocalInput(addMonths(now, 3))}
                  onChange={(e) => setCustom(e.target.value)}
                  className="w-full sm:w-64"
                />
              )}
              <p className={cn('text-xs', deadlineOk ? 'text-muted-foreground' : 'text-destructive')}>
                {deadlineOk
                  ? t('poll.deadlineHint', { time: formatDeadline(deadline.toISOString(), i18n.language) })
                  : t('poll.deadlineBad')}
              </p>
            </div>

            <p className="flex gap-2 rounded-xl bg-violet-50 px-3.5 py-3 text-sm text-violet-900">
              <Info className="mt-0.5 size-4 shrink-0" />
              {t('poll.afterPost')}
            </p>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => navigate(-1)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={mutation.isPending || !canSubmit}>
                {mutation.isPending ? '…' : t('poll.submit')}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
