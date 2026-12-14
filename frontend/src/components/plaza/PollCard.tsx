import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock, Eye, Heart, MessageCircle, Trophy, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { BadgeTag } from '@/components/BadgeTag'
import { KindTag } from '@/components/plaza/KindTag'
import type { PollRead, PostRead } from '@/api/forum'
import { leaders, share, timeLeft } from '@/lib/poll'
import { cn } from '@/lib/utils'

const PREVIEW = 2

// A 投票 on 请求广场: single or multiple choice, time left and how many voted, then the first two
// options without counts (投完才能看结果). A closed poll shows its top choice instead.
export function PollCard({ post, poll }: { post: PostRead; poll: PollRead }) {
  const { t } = useTranslation()
  const initials = post.author.display_name.slice(0, 2).toUpperCase()
  const top = poll.closed ? leaders(poll) : []
  const rest = poll.options.length - PREVIEW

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
          <div className="flex flex-wrap items-center gap-1.5">
            <KindTag kind="poll" />
            <Badge variant="outline" className="border-violet-200 text-violet-700">
              {poll.multi ? t('poll.multi') : t('poll.single')}
            </Badge>
            <Badge variant="brand">{t(`forumTags.${post.tag}`, { defaultValue: post.tag })}</Badge>
          </div>
          <CardTitle className="line-clamp-2 text-base leading-snug">{post.title}</CardTitle>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" />
              {poll.closed ? t('poll.closed') : timeLeft(poll, t)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5" />
              {poll.voter_count ? t('poll.voters', { count: poll.voter_count }) : t('poll.votersNone')}
            </span>
            {poll.my_choices && (
              <span className="inline-flex items-center gap-1 font-medium text-violet-700">
                <CheckCircle2 className="size-3.5" />
                {t('poll.youVoted')}
              </span>
            )}
          </p>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col">
          {top.length > 0 ? (
            <div className="rounded-xl bg-violet-50 px-3 py-2.5 text-sm">
              <p className="flex items-center gap-1.5 text-xs font-medium text-violet-700">
                <Trophy className="size-3.5" />
                {top.length > 1 ? t('poll.tie') : t('poll.winner')}
              </p>
              <p className="mt-1 line-clamp-2 font-medium text-foreground">
                {top.map((o) => o.label).join('、')}
                <span className="font-normal text-muted-foreground">
                  {' · '}
                  {share(top[0], poll)}%
                </span>
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {poll.options.slice(0, PREVIEW).map((o) => (
                <li
                  key={o.id}
                  className="flex items-center gap-2 rounded-lg border border-border/70 px-2.5 py-1.5 text-sm"
                >
                  <span
                    className={cn(
                      'size-3.5 shrink-0 border-[1.5px] border-muted-foreground/50',
                      poll.multi ? 'rounded-[4px]' : 'rounded-full',
                    )}
                  />
                  <span className="truncate">{o.label}</span>
                </li>
              ))}
              {rest > 0 && (
                <li className="pl-1 text-xs text-muted-foreground">
                  {t('poll.moreOptions', { count: rest })}
                </li>
              )}
            </ul>
          )}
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
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
