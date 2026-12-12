import { useQuery } from '@tanstack/react-query'
import { apiFetch, apiUpload } from './client'
import type { CouncilPerson } from './guide'

// 意见箱 (migration 0041): anyone, signed in or not, tells the site what's wrong or what they'd
// like; the site maintainers (at most 3) answer. Named suggestions: "feedback" is already the
// reviews of help requests.

export type SuggestionKind = 'bug' | 'idea' | 'other'
export type SuggestionStatus = 'new' | 'doing' | 'done' | 'declined'
export const SUGGESTION_KINDS: readonly SuggestionKind[] = ['bug', 'idea', 'other']
export const SUGGESTION_STATUSES: readonly SuggestionStatus[] = ['new', 'doing', 'done', 'declined']

export interface MySuggestion {
  id: number
  kind: SuggestionKind
  body: string
  status: SuggestionStatus
  reply: string | null
  replied_at: string | null
  created_at: string
  unseen: boolean
}

export interface Suggestion {
  id: number
  kind: SuggestionKind
  body: string
  page: string | null
  device: string | null
  screenshot_url: string | null // works for an hour
  sender: CouncilPerson | null // null: anonymous
  status: SuggestionStatus
  reply: string | null
  replied_by: CouncilPerson | null
  replied_at: string | null
  created_at: string
}

export interface SuggestionList {
  items: Suggestion[]
  counts: Record<SuggestionStatus, number>
}

export interface SuggestionDots {
  maintainer: boolean
  waiting: number // still new (maintainers)
  unseen: number // the caller's own, changed since they last looked
}

export interface Maintainer {
  person: CouncilPerson
  since: string
}

export type ReplyEmail = 'sent' | 'none' | 'no_key' | 'no_address' | 'failed'

export const SUGGESTIONS_KEY = ['suggestions'] as const

// Who reads them; open to everyone.
export function useSuggestionInfo() {
  return useQuery({
    queryKey: [...SUGGESTIONS_KEY, 'info'],
    queryFn: () => apiFetch<{ maintainers: string[] }>('/suggestions/info'),
    staleTime: 10 * 60_000,
  })
}

export function useSuggestionDots(enabled: boolean) {
  return useQuery({
    queryKey: [...SUGGESTIONS_KEY, 'dots'],
    queryFn: () => apiFetch<SuggestionDots>('/suggestions/status'),
    enabled,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })
}

export function useMySuggestions(enabled: boolean) {
  return useQuery({
    queryKey: [...SUGGESTIONS_KEY, 'mine'],
    queryFn: () => apiFetch<MySuggestion[]>('/suggestions/mine'),
    enabled,
  })
}

export function markSuggestionsSeen(): Promise<void> {
  return apiFetch<void>('/suggestions/mine/seen', { method: 'POST' })
}

export function sendSuggestion(form: {
  kind: SuggestionKind
  body: string
  anonymous: boolean
  page: string | null
  device: string | null
  screenshot: File | null
}): Promise<{ id: number; anonymous: boolean }> {
  const data = new FormData()
  data.set('kind', form.kind)
  data.set('body', form.body)
  data.set('anonymous', String(form.anonymous))
  data.set('device_key', deviceKey())
  if (form.page) data.set('page', form.page)
  if (form.device) data.set('device', form.device)
  if (form.screenshot) data.set('screenshot', form.screenshot)
  return apiUpload('/suggestions', data)
}

export function useSuggestions(status: SuggestionStatus | null) {
  return useQuery({
    queryKey: [...SUGGESTIONS_KEY, 'list', status],
    queryFn: () => apiFetch<SuggestionList>(`/suggestions${status ? `?status=${status}` : ''}`),
  })
}

export function updateSuggestion(
  id: number,
  change: { status?: SuggestionStatus; reply?: string },
): Promise<{ item: Suggestion; email: ReplyEmail; detail: string | null }> {
  return apiFetch(`/suggestions/${id}`, { method: 'PATCH', body: JSON.stringify(change) })
}

export function useMaintainers(enabled: boolean) {
  return useQuery({
    queryKey: [...SUGGESTIONS_KEY, 'maintainers'],
    queryFn: () => apiFetch<Maintainer[]>('/suggestions/maintainers'),
    enabled,
  })
}

export function addMaintainer(userId: string): Promise<Maintainer[]> {
  return apiFetch('/suggestions/maintainers', { method: 'POST', body: JSON.stringify({ user_id: userId }) })
}

export function removeMaintainer(userId: string): Promise<Maintainer[]> {
  return apiFetch(`/suggestions/maintainers/${userId}`, { method: 'DELETE' })
}

export function searchPeople(q: string): Promise<CouncilPerson[]> {
  return apiFetch(`/suggestions/users?q=${encodeURIComponent(q)}`)
}

// '12月12日 17:09' / 'Dec 12, 17:09', in the reader's own time.
export function shortTime(iso: string, lang: string): string {
  return new Date(iso).toLocaleString(lang.startsWith('zh') ? 'zh-CN' : 'en-GB', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// A random id kept in this browser, only for the daily limit on anonymous ones (the server keeps
// a hash of it, never next to what was sent).
function deviceKey(): string {
  const k = 'coral-device'
  let v = localStorage.getItem(k)
  if (!v) {
    v = crypto.randomUUID()
    localStorage.setItem(k, v)
  }
  return v
}

// 'Safari · iPad', from the user agent: enough to chase a bug.
export function deviceLabel(ua = navigator.userAgent): string {
  const os = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    ? 'iPad'
    : /iPhone/.test(ua)
      ? 'iPhone'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : ''
  const browser = /MicroMessenger/.test(ua)
    ? 'WeChat'
    : /Edg\//.test(ua)
      ? 'Edge'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : ''
  return [browser, os].filter(Boolean).join(' · ')
}
