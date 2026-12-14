import { apiFetch } from './client'
import type { ProfileSummary } from './requests'
import type { MediaRead } from './media'

export type PostSort = 'hot' | 'new' | 'mine'
export type TimeRange = 'all' | 'day' | 'week' | 'month'
export type CommentSort = 'top' | 'new'
export type PostKind = 'discussion' | 'poll'
// The 投票 tab's filter.
export type PollState = 'open' | 'closed' | 'voted' | 'mine'

export interface PollVoter {
  // All null: the voter deleted their account (已注销的同学); their vote still counts.
  id: string | null
  display_name: string | null
  worn_badge?: string | null
}

export interface PollOption {
  id: string
  label: string
  // Null while the caller may not see results yet (投完才能看).
  vote_count: number | null
  // Who chose it, oldest first: on the poll's own page only, once results are visible.
  voters: PollVoter[] | null
}

export interface PollRead {
  multi: boolean
  max_choices: number
  closes_at: string
  ended_early_at: string | null
  closed: boolean
  voter_count: number
  // The options the caller chose; null if they haven't voted.
  my_choices: string[] | null
  results_visible: boolean
  options: PollOption[]
}

export interface PollCreate {
  multi: boolean
  max_choices: number
  options: string[]
  closes_at: string  // ISO 8601, 1 hour to 3 months ahead
}

export interface PostRead {
  id: string
  author: ProfileSummary
  title: string
  body: string
  media: MediaRead[]
  tag: string
  view_count: number
  like_count: number
  comment_count: number
  liked_by_me: boolean
  created_at: string
  // Most-liked comment, only included in the post list.
  top_comment?: TopComment | null
  kind: PostKind
  poll: PollRead | null
}

export interface TopComment {
  author_name: string
  author_badge?: string | null
  body: string
  like_count: number
}

export interface PostCreate {
  title: string
  body: string
  tag: string
  media_ids?: string[]
  // Set to start a poll; its body (补充说明) may then be empty.
  poll?: PollCreate
}

export interface CommentRead {
  id: string
  post_id: string
  author: ProfileSummary
  body: string
  media: MediaRead[]
  like_count: number
  liked_by_me: boolean
  created_at: string
  // Replies only: the thread's top-level comment, and whose comment was answered.
  parent_id: string | null
  reply_to: ProfileSummary | null
  // Client-only: shown optimistically while the comment is still being sent.
  pending?: boolean
}

export interface LikeResult {
  liked: boolean
  like_count: number
}

export interface ListPostsParams {
  tag?: string
  sort?: PostSort
  range?: TimeRange
  q?: string  // 请求广场 search: title or body contains it
  kind?: PostKind  // left out: discussions and polls together (请求广场 › 全部)
  poll_state?: PollState
  limit?: number
}

function qs(params: Record<string, string | number | undefined>): string {
  const parts: string[] = []
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === '') continue
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
  }
  return parts.length ? `?${parts.join('&')}` : ''
}

export function listPosts(params: ListPostsParams = {}): Promise<PostRead[]> {
  return apiFetch<PostRead[]>(`/forum/posts${qs({ ...params })}`)
}

export function getPost(id: string): Promise<PostRead> {
  return apiFetch<PostRead>(`/forum/posts/${id}`)
}

export function createPost(payload: PostCreate): Promise<PostRead> {
  return apiFetch<PostRead>('/forum/posts', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function votePoll(id: string, optionIds: string[]): Promise<PostRead> {
  return apiFetch<PostRead>(`/forum/posts/${id}/vote`, {
    method: 'POST',
    body: JSON.stringify({ option_ids: optionIds }),
  })
}

export function endPoll(id: string): Promise<PostRead> {
  return apiFetch<PostRead>(`/forum/posts/${id}/end`, { method: 'POST' })
}

export function deletePost(id: string): Promise<void> {
  return apiFetch<void>(`/forum/posts/${id}`, { method: 'DELETE' })
}

export function recordView(id: string): Promise<{ view_count: number }> {
  return apiFetch<{ view_count: number }>(`/forum/posts/${id}/view`, { method: 'POST' })
}

export function togglePostLike(id: string): Promise<LikeResult> {
  return apiFetch<LikeResult>(`/forum/posts/${id}/like`, { method: 'POST' })
}

export function listComments(postId: string, sort: CommentSort = 'top'): Promise<CommentRead[]> {
  return apiFetch<CommentRead[]>(`/forum/posts/${postId}/comments?sort=${sort}`)
}

export function createComment(
  postId: string,
  body: string,
  mediaIds: string[] = [],
  replyToId?: string,
): Promise<CommentRead> {
  return apiFetch<CommentRead>(`/forum/posts/${postId}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body, media_ids: mediaIds, reply_to_id: replyToId ?? null }),
  })
}

export function deleteComment(id: string): Promise<void> {
  return apiFetch<void>(`/forum/comments/${id}`, { method: 'DELETE' })
}

export function toggleCommentLike(id: string): Promise<LikeResult> {
  return apiFetch<LikeResult>(`/forum/comments/${id}/like`, { method: 'POST' })
}
