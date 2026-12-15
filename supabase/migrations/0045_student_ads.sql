-- 0045 主页广告位: students promote their own polls and discussions (2026-12-15)
--
-- Rules (Ken, 2026-12-15):
--   anyone signed in may promote a poll or discussion they posted, from the post's own page;
--   at most 2 a month per person (Beijing calendar month; ones the AI turned down don't count);
--   up for at most 7 days (a poll's ends when the poll closes);
--   at most 2 students' ads on the home page at once: the rest wait their turn, and an ad's days
--     only start counting when it gets a place (started_at);
--   order on the home page: the site's own > the council's > clubs' (later) > students';
--   review: the AI looks first (services/ad_review.py): clearly fine → up at once; clearly not →
--     turned down with its reason, which the student sees; unsure (or the AI can't be reached) →
--     waits for anyone on the student council. 3 reports hide one until the council looks; the
--     council can take one down, or put back one the AI turned down.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

alter table public.home_ads drop constraint home_ads_kind_check;
alter table public.home_ads add constraint home_ads_kind_check
  check (kind in ('event', 'champion', 'notice', 'poll', 'discussion'));

alter table public.home_ads drop constraint home_ads_org_check;
alter table public.home_ads add constraint home_ads_org_check
  check (org in ('system', 'council', 'student'));

-- 'ended': a student's ad whose days are over or whose poll has closed (set by the backend), so
-- the same post can be promoted again.
alter table public.home_ads drop constraint home_ads_status_check;
alter table public.home_ads add constraint home_ads_status_check
  check (status in ('pending', 'approved', 'rejected', 'hidden', 'removed', 'withdrawn', 'ended'));

alter table public.home_ads
  add column forum_post_id uuid references public.forum_posts(id) on delete cascade,
  -- How many days it asked for (1–7), counted from when it first gets a place on the home page.
  add column days          smallint check (days between 1 and 7),
  -- When it first got a place on the home page; null while it waits its turn. show_from and
  -- show_to are moved to that day then.
  add column started_at    timestamptz,
  -- The AI's first look: pass / reject / unsure; null if it couldn't be asked.
  add column ai_verdict    text check (ai_verdict in ('pass', 'reject', 'unsure')),
  add column ai_note       text not null default '' check (char_length(ai_note) <= 200);

alter table public.home_ads add constraint home_ads_student_check check (
  (org = 'student') = (kind in ('poll', 'discussion'))
  and (org <> 'student' or (forum_post_id is not null and days is not null))
);

-- One live ad per post.
create unique index home_ads_post_live_idx on public.home_ads (forum_post_id)
  where status in ('pending', 'approved', 'hidden');
create index home_ads_org_idx on public.home_ads (org, status);

commit;
