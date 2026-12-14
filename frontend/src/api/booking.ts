import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './client'
import type { CouncilPerson } from './guide'

// 场地预约 (migration 0037): the big and small meeting rooms and the dance studio, first come
// first served. Times go out with +08:00 and come back as UTC ISO strings.

export type Room = 'large' | 'small' | 'dance'
export const ROOMS: readonly Room[] = ['large', 'small', 'dance']
// Changing or cancelling one week of a 「本月每周 X」: just that one, or it and the weeks after.
export type Scope = 'one' | 'following'
// Whose meeting it is (migration 0040); bookings made before have none.
export type Department = 'ib' | 'alevel' | 'sifls'

export interface Slot {
  starts_at: string
  ends_at: string
}

export interface Booking extends Slot {
  id: string
  room: Room
  title: string
  booker_name: string
  contact: string
  members: CouncilPerson[]
  member_names: string[]
  department: Department | null
  series_id: string | null
  series_index: number | null // 1-based week within its 「本月每周 X」
  series_total: number | null
  mine: boolean // the caller booked it
  // Someone else's, and the caller isn't in it nor the council's president or vice: its title,
  // contact and members come empty (only who booked it and when show).
  hidden: boolean
}

export interface SlotCheck {
  conflicts: Booking[]
  before: Slot | null
  after: Slot | null
  free_rooms: Room[]
}

export interface BookingFields {
  title: string
  booker_name: string
  contact: string
  member_ids: string[]
  member_names: string[]
  department: Department
}

export interface BookingDefaults {
  booker_name: string
  contact: string
  department: Department | null // of the caller's last booking
}

export const BOOKINGS_KEY = ['bookings'] as const

// Every room's bookings overlapping [start, end) (ISO), at most 62 days.
export function useBookings(start: string, end: string) {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'range', start, end],
    queryFn: () =>
      apiFetch<Booking[]>(
        `/booking?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
      ),
    refetchInterval: 60_000,
  })
}

// The caller's own and the ones they are a member of; past: the latest 30 that are over.
export function useMyBookings(past = false, enabled = true) {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'mine', past],
    queryFn: () => apiFetch<Booking[]>(`/booking/mine${past ? '?past=true' : ''}`),
    enabled,
  })
}

export function useBookingDefaults() {
  return useQuery({
    queryKey: [...BOOKINGS_KEY, 'defaults'],
    queryFn: () => apiFetch<BookingDefaults>('/booking/defaults'),
    staleTime: Infinity,
  })
}

export function checkSlots(room: Room, slots: Slot[], ignoreIds: string[]): Promise<SlotCheck[]> {
  return apiFetch<SlotCheck[]>('/booking/check', {
    method: 'POST',
    body: JSON.stringify({ room, slots, ignore_ids: ignoreIds }),
  })
}

export function createBooking(room: Room, slots: Slot[], fields: BookingFields) {
  return apiFetch<Booking[]>('/booking', {
    method: 'POST',
    body: JSON.stringify({ room, slots, ...fields }),
  })
}

export function updateBooking(id: string, scope: Scope, room: Room, slot: Slot, fields: BookingFields) {
  return apiFetch<Booking[]>(`/booking/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ scope, room, ...slot, ...fields }),
  })
}

export function deleteBooking(id: string, scope: Scope): Promise<void> {
  return apiFetch<void>(`/booking/${id}?scope=${scope}`, { method: 'DELETE' })
}

// What happened to the email to the booker: sent; not sent (no Resend key on the server, no
// address, Resend said no: detail says why); or none was due (the president's own booking).
export interface BookingRemoved {
  email: 'sent' | 'no_key' | 'no_address' | 'failed' | 'own'
  detail: string | null
}

// The student council president cancels someone's booking; they are emailed the reason.
export function removeBooking(id: string, scope: Scope, reason: string): Promise<BookingRemoved> {
  return apiFetch<BookingRemoved>(`/booking/${id}/remove`, {
    method: 'POST',
    body: JSON.stringify({ scope, reason }),
  })
}

export function searchBookingPeople(q: string): Promise<CouncilPerson[]> {
  return apiFetch<CouncilPerson[]>(`/booking/users?q=${encodeURIComponent(q)}`)
}
