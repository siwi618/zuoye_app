import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronDown, ChevronUp, Heart, MessageCircle, Reply, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Textarea } from '@/components/ui/textarea'
import type { CommentSort, LikeResult } from '@/api/forum'
import type { MediaRead } from '@/api/media'
import type { ProfileSummary } from '@/api/requests'
import { MediaGallery } from '@/components/MediaGallery'
import { MediaUploader } from '@/components/MediaUploader'
import { BadgeTag } from '@/components/BadgeTag'
import { useAuthStore } from '@/store/auth'
import { useMyProfile } from '@/api/profile'
import { cn } from '@/lib/utils'

// A comment section with one level of replies, likes and pictures: the one under forum posts
// (讨论) and the one under requests (求助评论区). The thread it shows is a CommentSource.

export interface ThreadComment {
  id: string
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

export interface CommentSource {
  // Cache key of this thread's comments; the sort order is appended to it.
  key: readonly unknown[]
  list: (sort: CommentSort) => Promise<ThreadComment[]>
  create: (body: string, mediaIds: string[], replyToId?: string) => Promise<ThreadComment>
  remove: (id: string) => Promise<void>
  like: (id: string) => Promise<LikeResult>
  // Save everything an optimistic change touches; the returned function puts it back.
  snapshot: (qc: QueryClient) => () => void
  // Move the comment count shown on the post / request (detail page and lists).
  bumpCount: (qc: QueryClient, delta: number) => void
}

function patchComments(
  qc: QueryClient,
  source: CommentSource,
  patch: (comments: ThreadComment[]) => ThreadComment[],
): void {
  qc.setQueriesData<ThreadComment[]>({ queryKey: source.key }, (list) =>
    list ? patch(list) : list,
  )
}

function patchComment(
  qc: QueryClient,
  source: CommentSource,
  commentId: string,
  patch: (comment: ThreadComment) => ThreadComment,
): void {
  patchComments(qc, source, (list) => list.map((c) => (c.id === commentId ? patch(c) : c)))
}

interface Draft {
  body: string
  media: MediaRead[]
  // The comment being answered; null for a new top-level comment.
  replyTo: ThreadComment | null
}

// A reply's thread is its top-level comment.
const threadOf = (c: ThreadComment) => c.parent_id ?? c.id

export function CommentSection({
  source,
  hint,
  closedNote,
}: {
  source: CommentSource
  // A line under the heading, e.g. who can see these comments.
  hint?: string
  // Set when the thread takes no new comments (e.g. a cancelled request): shown instead of the box.
  closedNote?: string
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const userId = user?.id
  const wornBadge = useMyProfile().data?.worn_badge ?? null
  const [sort, setSort] = useState<CommentSort>('top')
  const [body, setBody] = useState('')
  const [media, setMedia] = useState<MediaRead[]>([])
  const [uploading, setUploading] = useState(false)
  const [replyTo, setReplyTo] = useState<ThreadComment | null>(null)
  const [replyBody, setReplyBody] = useState('')
  // Threads whose replies are shown; replies start folded.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  const setThreadOpen = (id: string, open: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })

  const comments = useQuery({
    queryKey: [...source.key, sort],
    queryFn: () => source.list(sort),
  })

  // Comments and replies appear immediately (greyed out as "sending") and are
  // swapped for the server's copy when it arrives; on failure the draft goes back in its box.
  const submit = useMutation({
    mutationFn: (draft: Draft) =>
      source.create(
        draft.body,
        draft.media.map((m) => m.id),
        draft.replyTo?.id,
      ),
    onMutate: async (draft) => {
      await queryClient.cancelQueries({ queryKey: source.key })
      const rollback = source.snapshot(queryClient)
      const tempId = `pending-${Date.now()}`
      const temp: ThreadComment = {
        id: tempId,
        author: {
          id: userId ?? '',
          display_name:
            (user?.user_metadata?.display_name as string | undefined) ?? user?.email ?? '',
          avatar_url: null,
          worn_badge: wornBadge,
        },
        body: draft.body,
        media: draft.media,
        like_count: 0,
        liked_by_me: false,
        created_at: new Date().toISOString(),
        parent_id: draft.replyTo ? threadOf(draft.replyTo) : null,
        reply_to: draft.replyTo?.author ?? null,
        pending: true,
      }
      if (draft.replyTo) {
        patchComments(queryClient, source, (list) => [...list, temp])
        setThreadOpen(threadOf(draft.replyTo), true)
        setReplyTo(null)
        setReplyBody('')
      } else {
        patchComments(queryClient, source, (list) => [temp, ...list])
        setBody('')
        setMedia([])
      }
      source.bumpCount(queryClient, 1)
      return { rollback, tempId }
    },
    onSuccess: (comment, _draft, ctx) =>
      patchComments(queryClient, source, (list) =>
        list.map((c) => (c.id === ctx?.tempId ? comment : c)),
      ),
    onError: (err, draft, ctx) => {
      ctx?.rollback()
      if (draft.replyTo) {
        setReplyTo(draft.replyTo)
        setReplyBody(draft.body)
      } else {
        setBody(draft.body)
        setMedia(draft.media)
      }
      toast.error(err instanceof Error ? err.message : t('common.error'))
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!body.trim()) return
    submit.mutate({ body: body.trim(), media, replyTo: null })
  }

  const onReplySubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!replyTo || !replyBody.trim()) return
    submit.mutate({ body: replyBody.trim(), media: [], replyTo })
  }

  const startReply = (target: ThreadComment) => {
    if (replyTo?.id !== target.id) setReplyBody('')
    setReplyTo(target)
  }

  // Top-level comments keep the server's order (top / newest); replies read
  // oldest first under their thread.
  const all = comments.data ?? []
  const tops = all.filter((c) => !c.parent_id)
  const repliesByThread = new Map<string, ThreadComment[]>()
  for (const c of all) {
    if (!c.parent_id) continue
    const list = repliesByThread.get(c.parent_id) ?? []
    list.push(c)
    repliesByThread.set(c.parent_id, list)
  }
  for (const list of repliesByThread.values()) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at))
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{t('forum.comments')}</h2>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div className="flex gap-1 rounded-full bg-secondary p-1">
          {(['top', 'new'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setSort(value)}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                sort === value ? 'bg-card text-foreground shadow-soft' : 'text-muted-foreground',
              )}
            >
              {value === 'top' ? t('forum.commentTop') : t('forum.commentNew')}
            </button>
          ))}
        </div>
      </div>

      {closedNote ? (
        <p className="rounded-2xl border border-dashed border-border bg-card/50 px-4 py-3 text-sm text-muted-foreground">
          {closedNote}
        </p>
      ) : (
        <form
          onSubmit={onSubmit}
          className="space-y-3 rounded-2xl border border-border/60 bg-card/70 p-4"
        >
          <Textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t('forum.commentPlaceholder')}
            maxLength={2000}
            rows={3}
          />
          <div className="flex flex-wrap items-end justify-between gap-3">
            <MediaUploader value={media} onChange={setMedia} onUploadingChange={setUploading} />
            <Button type="submit" size="sm" disabled={uploading || !body.trim()}>
              {t('forum.commentSubmit')}
            </Button>
          </div>
        </form>
      )}

      {comments.isLoading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : tops.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-card/50 px-4 py-6 text-sm text-muted-foreground">
          <MessageCircle className="size-4 shrink-0" />
          {t('forum.commentsEmpty')}
        </div>
      ) : (
        <div className="space-y-3">
          {tops.map((c) => {
            const replies = repliesByThread.get(c.id) ?? []
            const open = expanded.has(c.id)
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-border/60 bg-card p-4 shadow-soft"
              >
                <CommentItem
                  source={source}
                  comment={c}
                  isMine={c.author.id === userId}
                  replyCount={replies.length}
                  onReply={() => startReply(c)}
                />

                {replies.length > 0 && (
                  <div className="mt-3 ml-11 space-y-3 border-l-2 border-border/60 pl-4">
                    {open &&
                      replies.map((r) => (
                        <CommentItem
                          key={r.id}
                          source={source}
                          comment={r}
                          isMine={r.author.id === userId}
                          replyCount={0}
                          onReply={() => startReply(r)}
                        />
                      ))}
                    <button
                      type="button"
                      onClick={() => setThreadOpen(c.id, !open)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {open ? (
                        <ChevronUp className="size-3.5" />
                      ) : (
                        <ChevronDown className="size-3.5" />
                      )}
                      {open
                        ? t('forum.hideReplies')
                        : t('forum.showReplies', { count: replies.length })}
                    </button>
                  </div>
                )}

                {replyTo && !closedNote && threadOf(replyTo) === c.id && (
                  <form onSubmit={onReplySubmit} className="mt-3 ml-11 space-y-2">
                    <Textarea
                      autoFocus
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder={t('forum.replyPlaceholder', {
                        name: replyTo.author.display_name,
                      })}
                      maxLength={2000}
                      rows={2}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReplyTo(null)}
                      >
                        {t('common.cancel')}
                      </Button>
                      <Button type="submit" size="sm" disabled={!replyBody.trim()}>
                        {t('forum.reply')}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function CommentItem({
  source,
  comment,
  isMine,
  replyCount,
  onReply,
}: {
  source: CommentSource
  comment: ThreadComment
  isMine: boolean
  // Replies removed along with this comment (top-level only).
  replyCount: number
  onReply: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const isReply = comment.parent_id !== null
  const initials = comment.author.display_name.slice(0, 2).toUpperCase()

  const like = useMutation({
    mutationFn: () => source.like(comment.id),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: source.key })
      const rollback = source.snapshot(queryClient)
      patchComment(queryClient, source, comment.id, (c) => ({
        ...c,
        liked_by_me: !c.liked_by_me,
        like_count: c.like_count + (c.liked_by_me ? -1 : 1),
      }))
      return { rollback }
    },
    onSuccess: (res) =>
      patchComment(queryClient, source, comment.id, (c) => ({
        ...c,
        liked_by_me: res.liked,
        like_count: res.like_count,
      })),
    onError: (err, _vars, ctx) => {
      ctx?.rollback()
      toast.error(err instanceof Error ? err.message : t('common.error'))
    },
  })

  // Deleting a top-level comment takes its replies with it.
  const remove = useMutation({
    mutationFn: () => source.remove(comment.id),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: source.key })
      const rollback = source.snapshot(queryClient)
      patchComments(queryClient, source, (list) =>
        list.filter((c) => c.id !== comment.id && c.parent_id !== comment.id),
      )
      source.bumpCount(queryClient, -1 - replyCount)
      return { rollback }
    },
    onError: (err, _vars, ctx) => {
      ctx?.rollback()
      toast.error(err instanceof Error ? err.message : t('common.error'))
    },
  })

  return (
    <div className={cn('transition-opacity', comment.pending && 'opacity-60')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar className={isReply ? 'size-6' : 'size-8'}>
            <AvatarFallback
              className={cn(
                'bg-brand-100 font-semibold text-brand-700',
                isReply ? 'text-[10px]' : 'text-xs',
              )}
            >
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="text-sm leading-tight">
            <p className="font-medium">
              {comment.author.display_name}
              <BadgeTag badge={comment.author.worn_badge} className="ml-1" />
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {comment.pending ? t('forum.sending') : new Date(comment.created_at).toLocaleString()}
            </p>
          </div>
        </div>
        <div className={cn('flex items-center gap-1', comment.pending && 'pointer-events-none')}>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1 px-2 text-muted-foreground"
            onClick={onReply}
          >
            <Reply className="size-3.5" />
            {t('forum.reply')}
          </Button>
          {isMine && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-muted-foreground hover:text-destructive"
              aria-label={t('forum.delete')}
              onClick={() => {
                if (window.confirm(t('forum.deleteCommentConfirm'))) remove.mutate()
              }}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              'h-8 gap-1 px-2 text-muted-foreground',
              comment.liked_by_me && 'text-rose-600',
            )}
            onClick={() => !like.isPending && like.mutate()}
          >
            <Heart
              className={cn('size-3.5', comment.liked_by_me && 'fill-rose-500 text-rose-500')}
            />
            {comment.like_count}
          </Button>
        </div>
      </div>
      <p
        className={cn(
          'mt-2 whitespace-pre-wrap text-sm text-foreground/90',
          isReply ? 'pl-9' : 'mt-3 pl-11',
        )}
      >
        {isReply && comment.reply_to && (
          <>
            {t('forum.replyPrefix')}
            <span className="text-muted-foreground">{comment.reply_to.display_name}</span>
            {t('forum.replySuffix')}
          </>
        )}
        {comment.body}
      </p>
      <MediaGallery media={comment.media} className={cn('mt-3', isReply ? 'pl-9' : 'pl-11')} />
    </div>
  )
}
