import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { BOOKINGS_KEY, deleteBooking, removeBooking, type Booking, type Scope } from '@/api/booking'
import { hhmm, span } from '@/lib/booking'
import { cn } from '@/lib/utils'

// Cancels a booking: the booker's own, or (asPresident) someone else's, with a reason they are
// emailed. A week of a 「本月每周 X」 that has later weeks asks: just this one, or the later too.
export function CancelDialog({
  booking,
  asPresident = false,
  onClose,
}: {
  booking: Booking | null
  asPresident?: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [scope, setScope] = useState<Scope>('one')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const b = booking
  const later = !!b?.series_index && !!b.series_total && b.series_index < b.series_total

  const submit = async () => {
    if (!b) return
    setBusy(true)
    try {
      if (asPresident) {
        const r = await removeBooking(b.id, later ? scope : 'one', reason.trim())
        if (r.email === 'sent' || r.email === 'own') {
          toast.success(t(r.email === 'sent' ? 'booking.cancel.removed' : 'booking.cancel.done'))
        } else {
          // Deleted, but the booker wasn't told: say why, and how to reach them instead.
          toast.warning(t('booking.cancel.notEmailed', { contact: `${b.booker_name} · ${b.contact}` }), {
            description: `${t(`booking.cancel.emailWhy.${r.email}`)}${r.detail ? `（${r.detail}）` : ''}`,
            duration: 20_000,
          })
        }
      } else {
        await deleteBooking(b.id, later ? scope : 'one')
        toast.success(t('booking.cancel.done'))
      }
      await qc.invalidateQueries({ queryKey: BOOKINGS_KEY })
      setReason('')
      setScope('one')
      onClose()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const when = (x: Booking) => {
    const s = span(x)
    return `${s.date.slice(5)} ${hhmm(s.start)}–${hhmm(s.end)}`
  }

  return (
    <Dialog open={!!b} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {b && (
          <>
            <DialogHeader>
              <DialogTitle>
                {t(asPresident ? 'booking.cancel.titleOther' : 'booking.cancel.title', { title: b.title })}
              </DialogTitle>
              <DialogDescription>
                {t(`booking.rooms.${b.room}`)} · {when(b)}
                {asPresident && ` · ${b.booker_name}`}
                {b.series_total && b.series_total > 1
                  ? ` · ${t('booking.weekOf', { i: b.series_index, n: b.series_total })}`
                  : ''}
              </DialogDescription>
            </DialogHeader>
            {later && (
              <div className="space-y-2">
                {(['one', 'following'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm',
                      scope === s && 'border-primary bg-brand-50 dark:bg-brand-500/10',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 size-4 shrink-0 rounded-full border-2 border-muted-foreground',
                        scope === s && 'border-[5px] border-primary',
                      )}
                    />
                    <span>
                      <b>{t(`booking.scope.${s}`)}</b>
                      <br />
                      <span className="text-muted-foreground">
                        {s === 'one'
                          ? t('booking.scope.oneHint')
                          : t('booking.scope.followingHint', {
                              n: (b.series_total ?? 0) - (b.series_index ?? 0) + 1,
                            })}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {asPresident && (
              <div className="space-y-2">
                <Label htmlFor="cancel-reason">
                  {t('booking.cancel.reason')}{' '}
                  <span className="font-normal text-muted-foreground">{t('booking.cancel.reasonHint')}</span>
                </Label>
                <Textarea
                  id="cancel-reason"
                  rows={3}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy || (asPresident && !reason.trim())}
                onClick={submit}
              >
                {busy ? '…' : t(asPresident ? 'booking.cancel.confirmOther' : 'booking.cancel.confirm')}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
