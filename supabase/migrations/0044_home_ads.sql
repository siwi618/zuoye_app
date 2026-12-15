-- 0044 主页广告位 (2026-12-15)
--
-- Banners at the top of the home page, of two sorts:
--   * system ads, run by the site with no review: the month's champion (added here by a trigger
--     when the month is settled, shown the first 7 days of the next month) and new-feature notices
--     (inserted by hand in the SQL Editor when a feature ships; template at the bottom);
--   * ads people post: for now the student council's events (from 活动指南), reviewed by the
--     president or vice the first time; someone with 2 approved since their last takedown goes up
--     without review (services/ads.py).
-- Who has seen or closed (✕) each ad, who cheered it (「想去」 / 「祝贺」) and reports are kept
-- per person, so ✕ holds on every device and the site can tell when most people close one.
-- Reads and writes go through the backend with the service role, so the tables have no policies.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

create table public.home_ads (
  id              uuid        primary key default gen_random_uuid(),
  kind            text        not null check (kind in ('event', 'champion', 'notice')),
  -- Who it is for, for 「同一组织同时最多 N 条」: 'council', or 'system' for the site's own.
  org             text        not null default 'system' check (org in ('system', 'council')),
  guide_event_id  uuid        references public.guide_events(id) on delete cascade,
  champion_month  date        references public.monthly_champions(month) on delete cascade,
  -- Events show their event's title; champions their champion's name.
  title           text        not null default '' check (char_length(title) <= 40),
  line            text        not null default '' check (char_length(line) <= 60),
  -- Only pages on the site: a path, never another site.
  link            text        check (link ~ '^/([^/]|$)'),
  -- One of the fixed colour sets (frontend lib/adPalettes.ts); nobody types colours.
  palette         text        not null default 'coral'
                    check (palette in ('festive', 'sport', 'coral', 'ocean', 'dusk', 'platinum')),
  -- Beijing dates. An event's ad ends with its event (open_to), so show_to is only for the rest.
  show_from       date        not null,
  show_to         date,
  -- pending → approved / rejected; approved → hidden (3 reports, until a leader looks) or
  -- removed (taken down by a leader); withdrawn by whoever posted it.
  status          text        not null default 'pending'
                    check (status in ('pending', 'approved', 'rejected', 'hidden', 'removed', 'withdrawn')),
  created_by      uuid        references public.profiles(id) on delete set null,
  reviewed_by     uuid        references public.profiles(id) on delete set null,
  reviewed_at     timestamptz,
  review_note     text        not null default '' check (char_length(review_note) <= 200),
  -- When the president and vice were emailed about it (once: pending a day, or hidden by reports).
  reminded_at     timestamptz,
  created_at      timestamptz not null default now(),
  check (kind <> 'event' or (guide_event_id is not null and org = 'council')),
  check (kind <> 'champion' or champion_month is not null),
  check (kind = 'event' or show_to is not null),
  check (show_to is null or show_to >= show_from)
);

create index home_ads_status_idx on public.home_ads (status, show_from);
create index home_ads_creator_idx on public.home_ads (created_by, created_at desc);
-- One live ad per event, one ad per champion month.
create unique index home_ads_event_live_idx on public.home_ads (guide_event_id)
  where status in ('pending', 'approved', 'hidden');
create unique index home_ads_champion_idx on public.home_ads (champion_month)
  where kind = 'champion';

alter table public.home_ads enable row level security;

create table public.home_ad_seen (
  ad_id         uuid        not null references public.home_ads(id) on delete cascade,
  user_id       uuid        not null references public.profiles(id) on delete cascade,
  seen_at       timestamptz not null default now(),
  dismissed_at  timestamptz,  -- ✕: not shown to them again
  primary key (ad_id, user_id)
);
alter table public.home_ad_seen enable row level security;

create table public.home_ad_cheers (
  ad_id       uuid        not null references public.home_ads(id) on delete cascade,
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (ad_id, user_id)
);
alter table public.home_ad_cheers enable row level security;

create table public.home_ad_reports (
  ad_id       uuid        not null references public.home_ads(id) on delete cascade,
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  reason      text        not null check (char_length(btrim(reason)) between 1 and 200),
  created_at  timestamptz not null default now(),
  primary key (ad_id, user_id)
);
alter table public.home_ad_reports enable row level security;

-- When a month is settled with a champion, they go up on the home page for the first 7 days of
-- the next month (Ken, 2026-12-15).
create or replace function public.home_ads_add_champion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null then
    insert into public.home_ads (kind, org, champion_month, palette, link, show_from, show_to, status)
    values (
      'champion', 'system', new.month, 'platinum', '/leaderboard',
      (new.month + interval '1 month')::date,
      (new.month + interval '1 month' + interval '6 days')::date,
      'approved'
    )
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger monthly_champions_home_ad
  after insert on public.monthly_champions
  for each row execute function public.home_ads_add_champion();

-- The Worker asks every 10 minutes: ads waiting for a leader (pending a day, or hidden by reports)
-- not yet emailed about are marked as emailed, and the president's and vice's addresses come back
-- with how many and the oldest. Nothing comes back when there's nothing new.
create or replace function public.home_ads_take_reminders()
returns table (email text, display_name text, waiting int, oldest timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
  first_at timestamptz;
begin
  with due as (
    update public.home_ads set reminded_at = now()
    where reminded_at is null
      and (status = 'hidden' or (status = 'pending' and created_at <= now() - interval '24 hours'))
    returning created_at
  )
  select count(*)::int, min(created_at) into n, first_at from due;
  if n = 0 then
    return;
  end if;
  perform public.council_expire();
  return query
    select u.email::text, p.display_name, n, first_at
    from public.council_terms t
    join public.profiles p on p.id = t.user_id
    join auth.users u on u.id = t.user_id
    where t.ended_at is null and t.role in ('president', 'vice') and u.email is not null;
end;
$$;

revoke execute on function public.home_ads_add_champion() from public, anon, authenticated;
revoke execute on function public.home_ads_take_reminders() from public, anon, authenticated;

commit;

-- ===================================================================================
-- 新功能公告 template (run by hand in the SQL Editor when a feature ships; no review).
-- Change the four lines marked ←; palette one of festive / sport / coral / ocean / dusk.
--
-- insert into public.home_ads (kind, org, title, line, link, palette, show_from, show_to, status)
-- values (
--   'notice', 'system',
--   '请求广场可以发投票了',              -- ← title, at most 40 characters
--   '单选、多选都行，投完一键出统计图',  -- ← one line, at most 60
--   '/plaza?type=poll',                  -- ← where 「去试试」 goes: a path on the site
--   'coral',
--   (now() at time zone 'Asia/Shanghai')::date,       -- shown from today (Beijing)
--   (now() at time zone 'Asia/Shanghai')::date + 6,   -- ← for 7 days
--   'approved'
-- );
-- ===================================================================================
