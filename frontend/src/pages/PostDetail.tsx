import { useEffect } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowLeft, Eye, Heart, MessageCircle, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { deletePost, getPost, recordView, togglePostLike } from '@/api/forum'
import { KindTag } from '@/components/plaza/KindTag'
import { MediaGallery } from '@/components/MediaGallery'
import { CommentSection } from '@/components/comments/CommentSection'
import { PollSection } from '@/components/poll/PollSection'
import { PromoteButton } from '@/components/ads/PromoteButton'
import { useAuthStore } from '@/store/auth'
import { cn } from '@/lib/utils'
import { findPostInLists, forumComments, patchPost, snapshotForum } from '@/lib/forumCache'
import { BadgeTag } from '@/components/BadgeTag'

// Count a view at most once per post per browser session.
function useRecordView(
  postId: string | undefined,
  onCounted: () => void,
  onRecorded: (viewCount: number) => void,
) {
  useEffect(() => {
    if (!postId) return
    const key = `forum-viewed:${postId}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {
      // storage unavailable — still count the view
    }
    onCounted()
    void recordView(postId)
      .then((res) => onRecorded(res.view_count))
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId])
}

export function PostDetail() {
  const { id } = useParams<{ id: string }>()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = useAuthStore((s) => s.user?.id)

  const post = useQuery({
    queryKey: ['forum-post', id],
    queryFn: () => getPost(id!),
    enabled: !!id,
    // Opened from the list: show what the list already has while fetching.
    placeholderData: () => (id ? findPostInLists(queryClient, id) : undefined),
  })

  // Views: +1 on screen right away, then settle on the server's count.
  useRecordView(
    id,
    () => patchPost(queryClient, id!, (p) => ({ ...p, view_count: p.view_count + 1 })),
    (viewCount) => patchPost(queryClient, id!, (p) => ({ ...p, view_count: viewCount })),
  )

  // Likes: flip on screen immediately; roll back if the server says no.
  const like = useMutation({
    mutationFn: () => togglePostLike(id!),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['forum-post', id] })
      const rollback = snapshotForum(queryClient, id!)
      patchPost(queryClient, id!, (p) => ({
        ...p,
        liked_by_me: !p.liked_by_me,
        like_count: p.like_count + (p.liked_by_me ? -1 : 1),
      }))
      return { rollback }
    },
    onSuccess: (res) =>
      patchPost(queryClient, id!, (p) => ({ ...p, liked_by_me: res.liked, like_count: res.like_count })),
    onError: (err, _vars, ctx) => {
      ctx?.rollback()
      toast.error(err instanceof Error ? err.message : t('common.error'))
    },
  })

  const back = post.data?.kind === 'poll' ? '/plaza?type=poll' : '/plaza?type=discussion'

  const remove = useMutation({
    mutationFn: () => deletePost(id!),
    onSuccess: () => {
      toast.success(t('forum.deleted'))
      void queryClient.invalidateQueries({ queryKey: ['forum-posts'] })
      navigate(back, { replace: true })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : t('common.error')),
  })

  if (post.isLoading) {
    return <p className="text-muted-foreground">{t('common.loading')}</p>
  }
  if (post.isError || !post.data) {
    return (
      <p className="text-destructive">
        {post.error instanceof Error ? post.error.message : t('common.error')}
      </p>
    )
  }

  const p = post.data
  const initials = p.author.display_name.slice(0, 2).toUpperCase()
  const isAuthor = p.author.id === userId
  const poll = p.kind === 'poll' ? p.poll : null
  // Once someone has voted, a poll can only be ended early, not deleted.
  const canDelete = isAuthor && !(poll && poll.voter_count > 0)

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          to={back}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          {t('forum.back')}
        </Link>
        {/* Only the author: put it on everyone's home page (migration 0045). */}
        {isAuthor && <PromoteButton post={p} />}
      </div>

      <article className="rounded-2xl border border-border/60 bg-card p-6 shadow-soft">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <KindTag kind={poll ? 'poll' : 'discussion'} />
          <Badge variant="brand">{t(`forumTags.${p.tag}`, { defaultValue: p.tag })}</Badge>
        </div>
        <h1 className="text-2xl font-bold leading-snug tracking-tight">{p.title}</h1>

        <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Avatar className="size-7">
            <AvatarFallback className="bg-brand-100 text-[11px] font-semibold text-brand-700">
              {initials}
            </AvatarFallback>
          </Avatar>
          <span className="font-medium text-foreground">{p.author.display_name}</span>
          <BadgeTag badge={p.author.worn_badge} />
          <span>{new Date(p.created_at).toLocaleString()}</span>
        </div>

        {p.body && (
          <p className="mt-5 whitespace-pre-wrap text-[15px] leading-relaxed text-foreground/90">
            {p.body}
          </p>
        )}
        <MediaGallery media={p.media} className="mt-4" />
        {poll && <PollSection key={`${poll.my_choices ? 'v' : 'n'}${poll.closed ? 'c' : 'o'}`} post={p} poll={poll} isAuthor={isAuthor} />}

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border/60 pt-4 text-sm text-muted-foreground">
          <Button
            variant="outline"
            size="sm"
            onClick={() => !like.isPending && like.mutate()}
            className={cn('gap-1.5 rounded-full', p.liked_by_me && 'border-rose-200 text-rose-600')}
          >
            <Heart className={cn('size-4', p.liked_by_me && 'fill-rose-500 text-rose-500')} />
            {p.like_count}
          </Button>
          <span className="inline-flex items-center gap-1">
            <Eye className="size-4" />
            {p.view_count} {t('forum.views')}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="size-4" />
            {p.comment_count}
          </span>
          {canDelete && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto gap-1.5 text-muted-foreground hover:text-destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(t('forum.deletePostConfirm'))) remove.mutate()
              }}
            >
              <Trash2 className="size-4" />
              {t('forum.delete')}
            </Button>
          )}
        </div>
      </article>

      <CommentSection source={forumComments(p.id)} />
    </div>
  )
}
