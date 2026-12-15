import i18n from '@/i18n'
import { useModerationAlert } from '@/store/moderationAlert'
import { supabase } from './supabase'

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'

// Backend error details that have a translated message.
const KNOWN_ERRORS: Record<string, string> = {
  content_rejected: 'common.contentRejected',
  rate_limited: 'common.rateLimited',
  ad_not_found: 'ads.err.notFound',
  ad_event_dates: 'ads.err.eventDates',
  ad_bad_dates: 'ads.err.badDates',
  ad_weekly_limit: 'ads.err.weekly',
  ad_event_taken: 'ads.err.taken',
  ad_bad_state: 'ads.err.state',
  ad_not_yours: 'ads.err.notYours',
  ad_post_not_found: 'ads.err.postNotFound',
  ad_post_not_yours: 'ads.err.postNotYours',
  ad_poll_closed: 'ads.err.pollClosed',
  ad_post_taken: 'ads.err.postTaken',
  ad_month_limit: 'ads.err.monthLimit',
  ad_try_limit: 'ads.err.tryLimit',
  poll_closed: 'poll.errClosed',
  poll_already_voted: 'poll.errVoted',
  poll_bad_choice: 'poll.errChoice',
  poll_has_votes: 'poll.cantDelete',
  file_too_large: 'media.tooLarge',
  unsupported_media_type: 'media.unsupported',
  unreadable_video: 'media.unreadable',
  video_disabled: 'media.videoDisabled',
  name_change_too_soon: 'profile.nameTooSoon',
  name_taken: 'profile.nameTaken',
  quote_cited: 'tools.literature.quoteCited',
  invalid_analysis: 'tools.literature.invalidAnalysis',
  work_exists: 'tools.literature.workExists',
  work_not_empty: 'tools.literature.workNotEmpty',
  badge_required: 'tools.literature.badgeRequired',
  council_required: 'tools.guide.councilRequired',
  council_too_early: 'council.tooEarly',
  council_already: 'council.members.already',
  cas_lead_taken: 'council.casLead.taken',
  cas_lead_required: 'cas.errors.leadRequired',
  club_name_taken: 'cas.errors.nameTaken',
  club_already_president: 'cas.errors.alreadyPresident',
  club_not_pending: 'cas.errors.notPending',
  club_not_active: 'cas.errors.notActive',
  booking_taken: 'booking.errors.taken',
  booking_bad_time: 'booking.errors.badTime',
  booking_not_allowed: 'booking.errors.notAllowed',
  guide_not_open: 'tools.guide.likeClosed',
  guide_not_ended: 'tools.guide.starTooEarly',
  invalid_badge_code: 'profile.badgeCodeInvalid',
  badge_already_have: 'profile.badgeAlreadyHave',
  badge_too_many_attempts: 'profile.badgeTooMany',
  suggestion_too_many: 'suggest.errors.tooMany',
  suggestion_empty: 'suggest.errors.empty',
  maintainer_required: 'suggest.errors.notMaintainer',
  maintainer_already: 'suggest.errors.already',
  maintainers_full: 'suggest.errors.full',
  maintainer_last: 'suggest.errors.last',
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// Before signing up: is the name allowed, and is it free? (Names are unique, case and spaces
// ignored: migration 0039. taken is missing from older backends.)
export async function checkDisplayName(
  displayName: string,
): Promise<{ allowed: boolean; taken: boolean }> {
  const r = await apiFetch<{ allowed: boolean; taken?: boolean }>('/moderation/display-name', {
    method: 'POST',
    body: JSON.stringify({ display_name: displayName }),
  })
  return { allowed: r.allowed, taken: !!r.taken }
}

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, init)

  if (!res.ok) {
    const body = await res.text()
    let detail: unknown
    try {
      detail = (JSON.parse(body) as { detail?: unknown }).detail
    } catch {
      // not JSON
    }
    if (typeof detail === 'string' && detail in KNOWN_ERRORS) {
      if (detail === 'content_rejected') useModerationAlert.getState().show()
      throw new Error(i18n.t(KNOWN_ERRORS[detail]))
    }
    throw new Error(`API ${res.status}: ${body}`)
  }

  if (res.status === 204) return undefined as T

  return (await res.json()) as T
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(await authHeader()),
    ...((init.headers as Record<string, string>) ?? {}),
  }
  return request<T>(path, { ...init, headers })
}

// multipart/form-data upload — the browser sets the Content-Type boundary.
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  return request<T>(path, { method: 'POST', body: form, headers: await authHeader() })
}
