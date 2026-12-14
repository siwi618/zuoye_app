import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Eye, Heart, MessageCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { CardThumbnail } from '@/components/CardThumbnail'
import { BadgeTag } from '@/components/BadgeTag'
import { KindTag } from '@/components/plaza/KindTag'
import { PollCard } from '@/components/plaza/PollCard'
import type { PostRead } from '@/api/forum'
import { cn } from '@/lib/utils'

// A post on 请求广场: a poll gets its own card (PollCard), a discussion this one.
export function PostCard({ post }: { post: PostRead }) {
  return post.kind === 'poll' && post.poll ? (
    <PollCard post={post} poll={post.poll} />
  ) : (
    <DiscussionCard post={post} />
  )
}

// A 讨论 post (also on the 讨论 tab): type and topic, title, a line of the body, and its views,
// likes, comments and most-liked comment.
function DiscussionCard({ post }: { post: PostRead }) {
  const { t } = useTranslation()
  const initials = post.author.display_name.slice(0, 2).toUpperCase()

  return (
    <Link to={`/forum/${post.id}`} className="group block focus:outline-none">
      <Card
        className={cn(
          'h-full gap-3 py-5 transition-all duration-200',
          'group-hover:-translate-y-0.5 group-hover:border-primary/40 group-hover:shadow-soft-lg',
          'group-focus-visible:ring-2 group-focus-visible:ring-primary/50',
        )}
      >
        <CardHeader className="gap-2">
          {/* What it is first (as on every 请求广场 card), then its topic; the title below. */}
          <div className="flex flex-wrap items-center gap-1.5">
            <KindTag kind="discussion" />
            <Badge variant="brand">{t(`forumTags.${post.tag}`, { defaultValue: post.tag })}</Badge>
          </div>
          <CardTitle className="line-clamp-2 text-base leading-snug">{post.title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          <div className="flex items-start gap-3">
            <p className="line-clamp-2 min-w-0 flex-1 text-sm text-muted-foreground">{post.body}</p>
            <CardThumbnail media={post.media} />
          </div>
          {/* pinned to the bottom so footers line up across a row of cards */}
          <div className="mt-auto pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <span className="inline-flex min-w-0 items-center gap-2">
                <Avatar className="size-6">
                  <AvatarFallback className="bg-brand-100 text-[10px] font-semibold text-brand-700">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate font-medium text-foreground">
                  {post.author.display_name}
                </span>
                <BadgeTag badge={post.author.worn_badge} />
                <span>{new Date(post.created_at).toLocaleDateString()}</span>
              </span>
              <span className="ml-auto inline-flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <Eye className="size-3.5" />
                  {post.view_count}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Heart
                    className={cn('size-3.5', post.liked_by_me && 'fill-rose-500 text-rose-500')}
                  />
                  {post.like_count}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="size-3.5" />
                  {post.comment_count}
                </span>
              </span>
            </div>
            {post.top_comment && (
              // Single line; longer comments end in an ellipsis.
              <p className="mt-3 truncate rounded-lg bg-secondary/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{post.top_comment.author_name}</span>
                <BadgeTag badge={post.top_comment.author_badge} className="ml-1" />
                {': '}
                {post.top_comment.body.replace(/\s+/g, ' ')}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
