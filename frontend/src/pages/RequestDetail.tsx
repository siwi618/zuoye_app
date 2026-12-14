import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleDot,
  GraduationCap,
  MapPin,
  Users,
  Video,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  acceptRequest,
  cancelRequest,
  completeRequest,
  deleteRequest,
  getRequest,
  scheduleRequest,
  type RequestRead,
} from '@/api/requests'
import { useAuthStore } from '@/store/auth'
import { FeedbackSection } from '@/components/FeedbackSection'
import { MediaGallery } from '@/components/MediaGallery'
import { displayStatus, statusIcon } from '@/lib/requestStatus'
import { KindTag } from '@/components/plaza/KindTag'
import { RequestChat } from '@/components/RequestChat'
import { CommentSection } from '@/components/comments/CommentSection'
import { requestComments } from '@/lib/requestComments'
import { BadgeTag } from '@/components/BadgeTag'

function toLocalInputValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const off = d.getTimezoneOffset()
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16)
}

function ModeIcon({ mode }: { mode: RequestRead['mode'] }) {
  if (mode === 'online') return <Video className="size-4" />
  if (mode === 'offline') return <MapPin className="size-4" />
  return <CircleDot className="size-4" />
}

// Valid requests count towards 「雷蜂」 and the leaderboard (migrations 0026, 0029). Shown to
// both sides once a request is accepted, so it isn't marked complete too soon by accident; the
// 15 minutes count down from the accept.
const VALID_AFTER_MINUTES = 15

function ValidRequestRules({ acceptedAt }: { acceptedAt: string | null }) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  const readyAt = acceptedAt ? Date.parse(acceptedAt) + VALID_AFTER_MINUTES * 60_000 : 0
  const left = Math.ceil((readyAt - now) / 60_000)
  useEffect(() => {
    if (left <= 0) return
    const id = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [left])
  return (
    <div className="max-w-sm space-y-1 text-xs text-muted-foreground">
      <p className="font-medium text-foreground">{t('request.validTitle')}</p>
      <ul className="space-y-0.5">
        <li className="flex items-center gap-1.5">
          {left <= 0 ? (
            <Check className="size-3.5 shrink-0 text-primary" />
          ) : (
            <span className="size-3.5 shrink-0 text-center">·</span>
          )}
          <span>
            {t('request.validMinutes', { minutes: VALID_AFTER_MINUTES })}
            {left > 0 && (
              <span className="ml-1 font-medium text-amber-600">
                {t('request.validMinutesLeft', { count: left })}
              </span>
            )}
          </span>
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 shrink-0 text-center">·</span>
          {t('request.validAccountAge')}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3.5 shrink-0 text-center">·</span>
          {t('request.validPerHour')}
        </li>
      </ul>
    </div>
  )
}

function InfoRow({
  Icon,
  label,
  children,
}: {
  Icon: typeof CalendarClock
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-muted/50 px-4 py-3">
      <Icon className="mt-0.5 size-4 text-muted-foreground" />
      <div className="space-y-0.5">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <div className="text-sm font-medium">{children}</div>
      </div>
    </div>
  )
}

export function RequestDetail() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.user?.id)
  const [scheduleOpen, setScheduleOpen] = useState(false)

  const query = useQuery({
    queryKey: ['request', id],
    queryFn: () => getRequest(id!),
    enabled: Boolean(id),
  })

  // Actions return the updated request: show it right away, refresh lists in the background.
  const applyUpdate = (updated: RequestRead) => {
    queryClient.setQueryData(['request', id], updated)
    void queryClient.invalidateQueries({ queryKey: ['requests'] })
    void queryClient.invalidateQueries({ queryKey: ['pending-reviews'] })
  }

  const accept = useMutation({
    mutationFn: () => acceptRequest(id!),
    onSuccess: (r) => { toast.success(t('request.accept')); applyUpdate(r) },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })
  const complete = useMutation({
    mutationFn: () => completeRequest(id!),
    onSuccess: (r) => { toast.success(t('request.markComplete')); applyUpdate(r) },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })
  const remove = useMutation({
    mutationFn: () => deleteRequest(id!),
    onSuccess: () => {
      toast.success(t('request.deleted'))
      queryClient.removeQueries({ queryKey: ['request', id] })
      void queryClient.invalidateQueries({ queryKey: ['requests'] })
      navigate('/mine', { replace: true })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })
  const cancel = useMutation({
    mutationFn: () => cancelRequest(id!),
    onSuccess: (r) => { toast.success(t('request.cancel')); applyUpdate(r) },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })

  if (query.isLoading) return <p className="text-muted-foreground">{t('common.loading')}</p>
  if (query.isError) {
    return (
      <p className="text-destructive">
        {query.error instanceof Error ? query.error.message : t('common.error')}
      </p>
    )
  }
  const req = query.data
  if (!req) return null

  const isRequester = userId === req.requester.id
  const isHelper = userId !== undefined && userId === req.helper?.id
  const isParticipant = isRequester || isHelper

  const showAccept = req.status === 'open' && !isRequester
  const showSchedule = req.status === 'accepted' && isParticipant
  const showComplete = req.status === 'accepted' && isParticipant
  const showCancel = isRequester && (req.status === 'open' || req.status === 'accepted')
  const showDelete = isRequester && req.status === 'completed'
  const anyAction = showAccept || showSchedule || showComplete || showCancel || showDelete
  const busy = accept.isPending || complete.isPending || cancel.isPending || remove.isPending

  const shownStatus = displayStatus(req)
  const StatusIcon = statusIcon[shownStatus]
  const requesterInitials = req.requester.display_name.slice(0, 2).toUpperCase()
  const helperInitials = req.helper?.display_name.slice(0, 2).toUpperCase()

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        {t('request.back')}
      </button>

      <Card className="overflow-hidden">
        <CardHeader className="gap-4 border-b border-border/60 pb-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-2">
              <KindTag kind="request" />
              <h1 className="text-2xl font-bold tracking-tight">
                {t(`subjects.${req.subject}`, { defaultValue: req.subject })}
                {req.topic ? <span className="text-muted-foreground"> · {req.topic}</span> : null}
              </h1>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="size-3.5" />
                  {t(`grades.${req.grade}`, { defaultValue: req.grade })}
                </span>
                <span className="inline-flex items-center gap-1 capitalize">
                  <ModeIcon mode={req.mode} />
                  {t(`request.${req.mode}`)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="size-3.5" />
                  {new Date(req.created_at).toLocaleString()}
                </span>
              </div>
            </div>
            <Badge variant={shownStatus} className="gap-1 capitalize">
              <StatusIcon className="size-3" />
              {t(`status.${shownStatus}`)}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 pt-6">
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{req.description}</p>
          <MediaGallery media={req.media} />

          <div className="grid gap-3 sm:grid-cols-2">
            <InfoRow Icon={Users} label={t('request.requester')}>
              <div className="flex items-center gap-2">
                <Avatar className="size-6">
                  <AvatarFallback className="bg-brand-100 text-[10px] font-semibold text-brand-700">
                    {requesterInitials}
                  </AvatarFallback>
                </Avatar>
                <span>{req.requester.display_name}</span>
                <BadgeTag badge={req.requester.worn_badge} />
              </div>
            </InfoRow>
            <InfoRow Icon={Users} label={t('request.helper')}>
              {req.helper ? (
                <div className="flex items-center gap-2">
                  <Avatar className="size-6">
                    <AvatarFallback className="bg-brand-100 text-[10px] font-semibold text-brand-700">
                      {helperInitials}
                    </AvatarFallback>
                  </Avatar>
                  <span>{req.helper.display_name}</span>
                  <BadgeTag badge={req.helper.worn_badge} />
                </div>
              ) : (
                <span className="text-muted-foreground">{t('request.notYet')}</span>
              )}
            </InfoRow>
            {req.scheduled_at && (
              <InfoRow Icon={CalendarClock} label={t('request.scheduledAt')}>
                {new Date(req.scheduled_at).toLocaleString()}
              </InfoRow>
            )}
            {req.meeting_info && (
              <div className="sm:col-span-2">
                <InfoRow Icon={MapPin} label={t('request.meetingInfo')}>
                  <span className="whitespace-pre-wrap">{req.meeting_info}</span>
                </InfoRow>
              </div>
            )}
          </div>

          {req.status === 'completed' && (
            <>
              <Separator />
              <FeedbackSection requestId={req.id} canLeaveFeedback={isParticipant} />
            </>
          )}

          {anyAction && (
            <>
              <Separator />
              <div className="flex flex-wrap items-end justify-between gap-4">
                {showComplete && <ValidRequestRules acceptedAt={req.accepted_at} />}
                <div className="ml-auto flex flex-wrap justify-end gap-2">
                  {showAccept && (
                    <Button disabled={busy} onClick={() => accept.mutate()}>
                      {accept.isPending ? '…' : t('request.accept')}
                    </Button>
                  )}
                  {showSchedule && (
                    <Button variant="outline" disabled={busy} onClick={() => setScheduleOpen(true)}>
                      <CalendarClock className="size-4" />
                      {t('request.schedule')}
                    </Button>
                  )}
                  {showComplete && (
                    <Button disabled={busy} onClick={() => complete.mutate()}>
                      <CheckCircle2 className="size-4" />
                      {complete.isPending ? '…' : t('request.markComplete')}
                    </Button>
                  )}
                  {showCancel && (
                    <Button variant="destructive" disabled={busy} onClick={() => cancel.mutate()}>
                      {cancel.isPending ? '…' : t('request.cancel')}
                    </Button>
                  )}
                  {showDelete && (
                    <Button
                      variant="destructive"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(t('request.deleteConfirm'))) remove.mutate()
                      }}
                    >
                      <Trash2 className="size-4" />
                      {remove.isPending ? '…' : t('request.delete')}
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {isParticipant && (req.status === 'accepted' || req.status === 'completed') && (
        <RequestChat requestId={req.id} canSend={req.status === 'accepted'} />
      )}

      {/* Public: everyone signed in can read and write here; the chat above is just the two of them. */}
      <CommentSection
        source={requestComments(req.id)}
        hint={t('request.commentsHint')}
        closedNote={req.status === 'cancelled' ? t('request.commentsClosed') : undefined}
      />

      <ScheduleDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        requestId={req.id}
        initialScheduledAt={req.scheduled_at}
        initialMeetingInfo={req.meeting_info}
        onSuccess={applyUpdate}
      />
    </div>
  )
}

function ScheduleDialog({
  open,
  onOpenChange,
  requestId,
  initialScheduledAt,
  initialMeetingInfo,
  onSuccess,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  requestId: string
  initialScheduledAt: string | null
  initialMeetingInfo: string | null
  onSuccess: (updated: RequestRead) => void
}) {
  const { t } = useTranslation()
  const [when, setWhen] = useState(toLocalInputValue(initialScheduledAt))
  const [info, setInfo] = useState(initialMeetingInfo ?? '')

  const mutation = useMutation({
    mutationFn: () =>
      scheduleRequest(requestId, {
        scheduled_at: new Date(when).toISOString(),
        meeting_info: info.trim(),
      }),
    onSuccess: (updated) => {
      toast.success(t('request.schedule'))
      onSuccess(updated)
      onOpenChange(false)
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    mutation.mutate()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('request.scheduleTitle')}</DialogTitle>
          <DialogDescription>{t('request.meetingInfoHint')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="scheduledAt">{t('request.scheduledAt')}</Label>
            <Input
              id="scheduledAt"
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="meetingInfo">{t('request.meetingInfo')}</Label>
            <Textarea
              id="meetingInfo"
              value={info}
              onChange={(e) => setInfo(e.target.value)}
              required
              minLength={1}
              maxLength={500}
              rows={3}
              placeholder={t('request.meetingInfoPlaceholder')}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={mutation.isPending || !when || !info.trim()}>
              {mutation.isPending ? '…' : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
