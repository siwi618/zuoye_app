-- 0042 请求广场: comments on one-to-one requests (求助评论区).
--
-- Public comments under a request, open to everyone signed in, whatever the request's status;
-- the private chat between requester and helper (request_messages) stays as it is. Built like
-- forum_comments (0005 / 0006 / 0008 / 0010):
--
--   parent_id         null = a top-level comment; set = a reply, always pointing at its thread's
--                     top-level comment, even when replying to a reply
--   reply_to_user_id  whose comment was replied to ("回复 某某")
--   media_ids         attached pictures / videos (public.media)
--   moderated / moderation_flagged   as everywhere else: checked on write, re-checked by the sweep,
--                     hidden and the author told when flagged
--
-- requests.comment_count counts every row (comments and replies), kept by a trigger. Only the
-- author can delete a comment (not the requester), as on forum posts. Comments don't count
-- towards the leaderboard.
--
-- Read and written only through the backend (service role): RLS on, no policies.

create table public.request_comments (
  id                  uuid        primary key default gen_random_uuid(),
  request_id          uuid        not null references public.requests(id) on delete cascade,
  author_id           uuid        not null references public.profiles(id) on delete cascade,
  body                text        not null check (char_length(body) between 1 and 2000),
  parent_id           uuid        references public.request_comments(id) on delete cascade,
  reply_to_user_id    uuid        references public.profiles(id) on delete set null,
  media_ids           uuid[]      not null default '{}',
  like_count          integer     not null default 0,
  moderated           boolean     not null default false,
  moderation_flagged  boolean     not null default false,
  created_at          timestamptz not null default now()
);

create index request_comments_request_idx
  on public.request_comments (request_id, like_count desc, created_at);
create index request_comments_parent_idx
  on public.request_comments (parent_id, created_at) where parent_id is not null;
create index request_comments_unmoderated_idx
  on public.request_comments (id) where not moderated;

create table public.request_comment_likes (
  comment_id  uuid        not null references public.request_comments(id) on delete cascade,
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index request_comment_likes_user_idx on public.request_comment_likes (user_id);

alter table public.requests add column comment_count integer not null default 0;

-- =========================================================
-- Counter triggers
-- =========================================================
create or replace function public.request_sync_comment_like_count()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    update public.request_comments set like_count = like_count + 1 where id = new.comment_id;
  else
    update public.request_comments set like_count = like_count - 1 where id = old.comment_id;
  end if;
  return null;
end;
$$;

create trigger request_comment_likes_count
  after insert or delete on public.request_comment_likes
  for each row execute function public.request_sync_comment_like_count();

create or replace function public.request_sync_comment_count()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    update public.requests set comment_count = comment_count + 1 where id = new.request_id;
  else
    update public.requests set comment_count = comment_count - 1 where id = old.request_id;
  end if;
  return null;
end;
$$;

create trigger request_comments_count
  after insert or delete on public.request_comments
  for each row execute function public.request_sync_comment_count();

-- =========================================================
-- RLS: backend only
-- =========================================================
alter table public.request_comments      enable row level security;
alter table public.request_comment_likes enable row level security;

-- =========================================================
-- Moderation: tell the author when a comment is taken down, and queue new ones for the sweep
-- =========================================================
create trigger request_comments_notify_flagged
  after update of moderation_flagged on public.request_comments
  for each row execute function public.notify_moderation_flagged('author_id');

create or replace view public.moderation_queue as
select 'profiles' as source, p.id
from public.profiles p
where not p.moderated and not p.is_deleted

union all
select 'requests', r.id
from public.requests r
join public.profiles rq on rq.id = r.requester_id
left join public.profiles hp on hp.id = r.helper_id
where not r.moderated and not rq.is_deleted and not coalesce(hp.is_deleted, false)

union all
select 'feedbacks', f.id
from public.feedbacks f
join public.profiles fu on fu.id = f.from_user_id
join public.profiles tu on tu.id = f.to_user_id
where not f.moderated and not fu.is_deleted and not tu.is_deleted

union all
select 'forum_posts', fp.id
from public.forum_posts fp
join public.profiles a on a.id = fp.author_id
where not fp.moderated and not a.is_deleted

union all
select 'forum_comments', fc.id
from public.forum_comments fc
join public.profiles a  on a.id  = fc.author_id
join public.forum_posts fp on fp.id = fc.post_id
join public.profiles pa on pa.id = fp.author_id
where not fc.moderated and not a.is_deleted and not pa.is_deleted

union all
select 'media', m.id
from public.media m
join public.profiles o on o.id = m.owner_id
where not m.moderated and not o.is_deleted

union all
select 'request_messages', rm.id
from public.request_messages rm
join public.profiles s on s.id = rm.sender_id
where not rm.moderated and not s.is_deleted

union all
select 'lit_quotes', q.id
from public.lit_quotes q
join public.profiles a on a.id = q.author_id
where not q.moderated and not a.is_deleted

union all
select 'lit_tags', t.id
from public.lit_tags t
join public.profiles a on a.id = t.created_by
where not t.moderated and not a.is_deleted

union all
select 'lit_analyses', la.id
from public.lit_analyses la
join public.profiles a on a.id = la.author_id
where not la.moderated and not a.is_deleted

union all
select 'lit_intro_versions', iv.id
from public.lit_intro_versions iv
join public.profiles a on a.id = iv.edited_by
where not iv.moderated and not a.is_deleted

union all
select 'lit_analysis_comments', c.id
from public.lit_analysis_comments c
join public.profiles a on a.id = c.author_id
where not c.moderated and not a.is_deleted

union all
select 'request_comments', rc.id
from public.request_comments rc
join public.profiles a on a.id = rc.author_id
where not rc.moderated and not a.is_deleted

union all
select 'lit_works', w.id
from public.lit_works w
where not w.moderated;
