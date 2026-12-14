import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import type { Booking, Slot } from '@/api/booking'

// 场地预约 times are Beijing (UTC+8, no daylight saving): a day as 'YYYY-MM-DD' and a time as
// minutes since midnight. Rooms open 7:30–22:00; times go in half hours (the teachers asked; older
// bookings may still sit on 5-minute times).
export const OPENS = 7 * 60 + 30
export const CLOSES = 22 * 60
export const STEP = 30
// A room turns yellow when someone has it within this many minutes.
export const SOON = 60

// What a booking is called: someone else's (hidden) shows just 「已预约」.
export function bookingTitle(b: Booking, t: TFunction): string {
  return b.hidden ? t('booking.hiddenTitle') : b.title
}

const BJ = 8 * 3600_000
const DAY = 86_400_000

export interface BjTime {
  date: string
  min: number
}

export function bj(t: string | number): BjTime {
  const d = new Date((typeof t === 'number' ? t : Date.parse(t)) + BJ)
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() }
}

export function bjToday(): string {
  return bj(Date.now()).date
}

export function isoAt(date: string, min: number): string {
  return `${date}T${hhmm(min)}:00+08:00`
}

export function slotAt(date: string, start: number, end: number): Slot {
  return { starts_at: isoAt(date, start), ends_at: isoAt(date, end) }
}

export function hhmm(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
}

// 0 = Monday … 6 = Sunday.
export function weekday(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
}

// 「本月每周 X」: the day and the same weekday each week after it, to the end of its month.
export function monthWeeks(date: string): string[] {
  const out = [date]
  for (let d = addDays(date, 7); d.slice(0, 7) === date.slice(0, 7); d = addDays(d, 7)) out.push(d)
  return out
}

// A booking's day and its start and end minutes.
export function span(b: Slot): { date: string; start: number; end: number } {
  const s = bj(b.starts_at)
  const e = bj(b.ends_at)
  return { date: s.date, start: s.min, end: e.date === s.date ? e.min : CLOSES }
}

export function lengthLabel(min: number, t: TFunction): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return t('booking.length.m', { m })
  if (!m) return t('booking.length.h', { h })
  return t('booking.length.hm', { h, m })
}

// The time now, again every `every` ms.
export function useNow(every = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(id)
  }, [every])
  return now
}

export type RoomState =
  | { kind: 'busy'; booking: Booking } // someone has it now
  | { kind: 'soon'; booking: Booking; inMin: number } // someone has it within SOON minutes
  | { kind: 'free'; next: Booking | null } // free for the next hour; next booking today, if any
  | { kind: 'closed'; next: Booking | null } // before 7:30 or after 22:00; the next day's first

// A room's bookings (by start) → how it stands at `now`.
export function roomState(bookings: Booking[], now: number): RoomState {
  const { date, min } = bj(now)
  const closed = min < OPENS || min >= CLOSES
  const ahead = bookings.filter((b) => Date.parse(b.ends_at) > now)
  if (closed) {
    // Before opening: today's first; after closing: tomorrow's first.
    const day = min < OPENS ? date : addDays(date, 1)
    return { kind: 'closed', next: ahead.find((b) => span(b).date === day) ?? null }
  }
  const current = ahead.find((b) => Date.parse(b.starts_at) <= now)
  if (current) return { kind: 'busy', booking: current }
  const next = ahead.find((b) => span(b).date === date) ?? null
  if (next) {
    const inMin = Math.ceil((Date.parse(next.starts_at) - now) / 60_000)
    if (inMin <= SOON) return { kind: 'soon', booking: next, inMin }
  }
  return { kind: 'free', next }
}
