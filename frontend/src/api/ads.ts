import { apiFetch } from './client'
import type { CouncilPerson } from './guide'

// 主页广告位 (backend routers/ads.py, migration 0044).

export type AdKind = 'event' | 'champion' | 'notice'
export type AdStatus = 'pending' | 'approved' | 'rejected' | 'hidden' | 'removed' | 'withdrawn'
export type Palette = 'festive' | 'sport' | 'coral' | 'ocean' | 'dusk' | 'platinum'

export interface HomeAd {
  id: string
  kind: AdKind
  title: string
  line: string
  link: string | null
  palette: Palette
  starts_on: string | null // events: their days (Beijing dates)
  ends_on: string | null
  champion: {
    user_id: string
    display_name: string
    avatar_url: string | null
    month: string
    avg_rating: number | null
    feedback_count: number | null
  } | null
  cheers: number
  cheered: boolean
}

export interface AdManaged {
  id: string
  guide_event_id: string
  event_title: string
  starts_on: string | null
  ends_on: string | null
  line: string
  palette: Palette
  show_from: string
  status: AdStatus
  created_by: CouncilPerson | null
  created_at: string
  reviewed_by: CouncilPerson | null
  review_note: string
  seen: number
  dismissed: number
  cheers: number
  reports: string[]
  mine: boolean
  live: boolean
}

// The site's own ads (the month's champion, new-feature notices): no review, up for their dates.
export interface SystemAdRead {
  id: string
  kind: 'champion' | 'notice'
  title: string
  line: string
  palette: Palette
  show_from: string
  show_to: string
  state: 'upcoming' | 'live' | 'ended'
  seen: number
  dismissed: number
  cheers: number
}

export interface CouncilAds {
  ads: AdManaged[]
  system?: SystemAdRead[] // missing from older backends
  can_review: boolean
  trusted: boolean
  week_left: number
}

export interface AdCreate {
  guide_event_id: string
  line: string
  palette: Exclude<Palette, 'platinum'>
  show_from?: string | null
}

export const HOME_ADS_KEY = ['home-ads'] as const
export const COUNCIL_ADS_KEY = ['council-ads'] as const

const post = <T>(path: string, body?: unknown) =>
  apiFetch<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

export const listHomeAds = () => apiFetch<HomeAd[]>('/ads/home')
export const markAdSeen = (id: string) => post<void>(`/ads/${id}/seen`)
export const dismissAd = (id: string) => post<void>(`/ads/${id}/dismiss`)
export const cheerAd = (id: string) => post<{ cheers: number; cheered: boolean }>(`/ads/${id}/cheer`)
export const reportAd = (id: string, reason: string) => post<void>(`/ads/${id}/report`, { reason })

export const listCouncilAds = () => apiFetch<CouncilAds>('/ads/council')
export const createAd = (body: AdCreate) => post<AdManaged>('/ads', body)
export const reviewAd = (id: string, action: 'approve' | 'reject' | 'remove', note = '') =>
  post<AdManaged>(`/ads/${id}/review`, { action, note })
export const withdrawAd = (id: string) => post<AdManaged>(`/ads/${id}/withdraw`)
