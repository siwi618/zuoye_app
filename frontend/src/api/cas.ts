import { useQuery } from '@tanstack/react-query'
import { apiFetch } from './client'
import type { CouncilPerson } from './guide'
import type { MediaRead } from './media'

// CAS (migration 0036): 校内社团, run by the CAS 负责人 (the school's CAS teacher).

export type CasType = 'C' | 'A' | 'S' // Creativity, Activity, Service
export const CAS_TYPES: readonly CasType[] = ['C', 'A', 'S']
export type ClubStatus = 'pending' | 'active' | 'rejected' | 'archived'

export interface Club {
  id: string
  name: string
  tagline: string
  intro: string
  cas_types: CasType[]
  logo: MediaRead | null
  status: ClubStatus
  president: CouncilPerson | null
  // Filled in by the CAS lead (the school decides them).
  advisor: string
  schedule: string
  place: string
  created_at: string
  decided_at: string | null
  archived_at: string | null
  // Only for the applicant and the CAS lead.
  note: string | null
  reject_reason: string | null
}

export interface CasMe {
  is_lead: boolean
  waiting: number // applications waiting for the CAS lead (lead only)
  applications: Club[] // the caller's own, waiting or rejected in the last 30 days
}

export interface ClubApply {
  name: string
  tagline: string
  intro: string
  cas_types: CasType[]
  logo_id: string | null
  note: string
}

export interface ClubSchoolInfo {
  advisor: string
  schedule: string
  place: string
}

export const CAS_ME_KEY = ['cas-me'] as const
export const CLUBS_KEY = ['cas-clubs'] as const
export const APPLICATIONS_KEY = ['cas-applications'] as const

export function useCasMe(enabled = true) {
  return useQuery({
    queryKey: CAS_ME_KEY,
    queryFn: () => apiFetch<CasMe>('/cas/me'),
    enabled,
    staleTime: 60_000,
  })
}

// Running clubs by name, or (archived) the closed ones, 往届社团.
export function useClubs(archived: boolean) {
  return useQuery({
    queryKey: [...CLUBS_KEY, archived],
    queryFn: () => apiFetch<Club[]>(`/cas/clubs${archived ? '?archived=true' : ''}`),
  })
}

export function applyClub(payload: ClubApply): Promise<Club> {
  return apiFetch<Club>('/cas/clubs', { method: 'POST', body: JSON.stringify(payload) })
}

// The applicant takes back an application still waiting.
export function withdrawClub(id: string): Promise<void> {
  return apiFetch<void>(`/cas/clubs/${id}`, { method: 'DELETE' })
}

// ---- the CAS lead ----
export function useApplications(enabled: boolean) {
  return useQuery({
    queryKey: APPLICATIONS_KEY,
    queryFn: () => apiFetch<Club[]>('/cas/applications'),
    enabled,
  })
}

export function approveClub(id: string): Promise<Club> {
  return apiFetch<Club>(`/cas/clubs/${id}/approve`, { method: 'POST' })
}

export function rejectClub(id: string, reason: string): Promise<Club> {
  return apiFetch<Club>(`/cas/clubs/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function setClubSchoolInfo(id: string, info: ClubSchoolInfo): Promise<Club> {
  return apiFetch<Club>(`/cas/clubs/${id}/school`, { method: 'PUT', body: JSON.stringify(info) })
}

export function setClubPresident(id: string, userId: string): Promise<Club> {
  return apiFetch<Club>(`/cas/clubs/${id}/president`, {
    method: 'PUT',
    body: JSON.stringify({ user_id: userId }),
  })
}

export function archiveClub(id: string): Promise<Club> {
  return apiFetch<Club>(`/cas/clubs/${id}/archive`, { method: 'POST' })
}

export function searchCasPeople(q: string): Promise<CouncilPerson[]> {
  return apiFetch<CouncilPerson[]>(`/cas/users?q=${encodeURIComponent(q)}`)
}
