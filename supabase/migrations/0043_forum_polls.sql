-- 0043 请求广场: polls (投票).
--
-- A poll is a forum post (kind = 'poll') with options and ballots attached, so comments, likes,
-- views, search and moderation all work as on discussions. Rules (Ken 12-14):
--   single choice, or multiple choice up to max_choices; 2–10 options of at most 40 characters
--   closes_at is set by the author, at most 3 months ahead (checked by the backend); the author
--     can end it early (ended_early_at); nothing about it can be changed after posting
--   one ballot per person, never changed; not anonymous: results show who chose what
--   results: voters and the author see them at once, everyone else once the poll has closed
--   the author can delete the poll only while nobody has voted (checked by the backend)
--   a voter who deletes their account still counts: their ballot stays (user_id set null if the
--     profile row itself is ever removed) and the list shows them as a deleted account
--
-- forum_posts.poll_text holds the option labels, one per line, so the moderation sweep re-checks
-- them along with the title and body. Discussions keep requiring a body; a poll's is optional.
--
-- Read and written only through the backend (service role): RLS on, no policies. Votes go through
-- forum_poll_vote(), which checks the rules and moves the counts in one transaction.

alter table public.forum_posts
  add column kind text not null default 'discussion' check (kind in ('discussion', 'poll')),
  add column poll_text text;

alter table public.forum_posts drop constraint if exists forum_posts_body_check;
alter table public.forum_posts add constraint forum_posts_body_check
  check (char_length(body) <= 5000 and (kind = 'poll' or char_length(body) >= 1));

create index forum_posts_kind_idx on public.forum_posts (kind, created_at desc);

create table public.forum_polls (
  post_id         uuid        primary key references public.forum_posts(id) on delete cascade,
  multi           boolean     not null,
  max_choices     integer     not null check (max_choices between 1 and 10),
  closes_at       timestamptz not null,
  ended_early_at  timestamptz,
  voter_count     integer     not null default 0,
  created_at      timestamptz not null default now(),
  check (multi or max_choices = 1)
);

create index forum_polls_closes_idx on public.forum_polls (closes_at);

create table public.forum_poll_options (
  id          uuid      primary key default gen_random_uuid(),
  post_id     uuid      not null references public.forum_polls(post_id) on delete cascade,
  position    smallint  not null,
  label       text      not null check (char_length(label) between 1 and 40),
  vote_count  integer   not null default 0,
  unique (post_id, position)
);

-- One row per voter: the options they chose.
create table public.forum_poll_ballots (
  id          uuid        primary key default gen_random_uuid(),
  post_id     uuid        not null references public.forum_polls(post_id) on delete cascade,
  user_id     uuid        references public.profiles(id) on delete set null,
  option_ids  uuid[]      not null check (cardinality(option_ids) between 1 and 10),
  created_at  timestamptz not null default now(),
  unique (post_id, user_id)
);

create index forum_poll_ballots_user_idx on public.forum_poll_ballots (user_id);

alter table public.forum_polls        enable row level security;
alter table public.forum_poll_options enable row level security;
alter table public.forum_poll_ballots enable row level security;

-- Cast a ballot. Errors (the backend turns them into messages):
--   poll_not_found, poll_closed, poll_bad_choice, and unique_violation (23505) for a second ballot.
create or replace function public.forum_poll_vote(p_post_id uuid, p_user_id uuid, p_option_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  poll public.forum_polls;
  n integer := coalesce(cardinality(p_option_ids), 0);
begin
  -- Locks the poll, so ballots and an early end on the same poll queue up.
  select * into poll from public.forum_polls where post_id = p_post_id for update;
  if not found then
    raise exception 'poll_not_found';
  end if;
  if poll.ended_early_at is not null or poll.closes_at <= now() then
    raise exception 'poll_closed';
  end if;
  if n < 1 or n > poll.max_choices
     or n <> (select count(distinct x) from unnest(p_option_ids) as x)
     or n <> (select count(*) from public.forum_poll_options
              where post_id = p_post_id and id = any(p_option_ids)) then
    raise exception 'poll_bad_choice';
  end if;

  insert into public.forum_poll_ballots (post_id, user_id, option_ids)
  values (p_post_id, p_user_id, p_option_ids);
  update public.forum_poll_options set vote_count = vote_count + 1 where id = any(p_option_ids);
  update public.forum_polls set voter_count = voter_count + 1 where post_id = p_post_id;
end;
$$;

revoke execute on function public.forum_poll_vote(uuid, uuid, uuid[]) from public, anon, authenticated;
