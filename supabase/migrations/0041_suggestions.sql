-- 0041_suggestions.sql
-- 意见箱 (Ken, 2026-12-12): anyone, signed in or not, tells the site what's wrong or what they'd
-- like — about the website only. The site maintainers (at most 3; an appointment that is handed
-- on, not tied to one person or to the student council) read them, set where each stands and
-- reply; a reply reaches the sender with a red dot and an email.
--
-- 匿名 is truly anonymous: the row keeps no account (user_id null), so no one, maintainers
-- included, can tell who sent it, and it can't be answered. Not signed in = anonymous.
--
-- Limits (至多 3 a day per device for anonymous ones, and some per network and per account) are
-- counted in suggestion_quota, which holds only hashed keys and day counts and is never linked to
-- a suggestion, so counting doesn't undo the anonymity. Rows older than a couple of days go.
--
-- Screenshots (at most one) go to a private bucket; maintainers see them through short-lived
-- signed links made by the backend.
--
-- The first maintainer is the student council president at the time this runs: Ken, who made
-- the site. Maintainers add and remove each other; the last one can't be removed.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

-- ---- maintainers: a second kind of appointment (0036) ------------------------------------------
alter table public.appointments drop constraint appointments_role_check;
alter table public.appointments
  add constraint appointments_role_check check (role in ('cas_lead', 'site_maintainer'));

create unique index appointments_site_maintainer_idx on public.appointments (user_id)
  where ended_at is null and role = 'site_maintainer';

insert into public.appointments (role, user_id)
select 'site_maintainer', user_id from public.council_terms
where role = 'president' and ended_at is null and user_id is not null;

create or replace function public.is_site_maintainer(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.appointments
    where role = 'site_maintainer' and ended_at is null and user_id = p_user
  );
$$;

-- A maintainer adds one: 'ok', or not_allowed / unknown / already / full (3 already).
create or replace function public.site_maintainer_add(p_by uuid, p_user uuid)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('site_maintainer'));
  if not public.is_site_maintainer(p_by) then return 'not_allowed'; end if;
  if not exists (select 1 from public.profiles where id = p_user and not is_deleted) then
    return 'unknown';
  end if;
  if public.is_site_maintainer(p_user) then return 'already'; end if;
  if (select count(*) from public.appointments
      where role = 'site_maintainer' and ended_at is null) >= 3 then
    return 'full';
  end if;
  insert into public.appointments (role, user_id, appointed_by)
  values ('site_maintainer', p_user, p_by);
  return 'ok';
end;
$$;

-- A maintainer removes one (themselves included): 'ok', or not_allowed / unknown / last.
create or replace function public.site_maintainer_remove(p_by uuid, p_user uuid)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('site_maintainer'));
  if not public.is_site_maintainer(p_by) then return 'not_allowed'; end if;
  if not public.is_site_maintainer(p_user) then return 'unknown'; end if;
  if (select count(*) from public.appointments
      where role = 'site_maintainer' and ended_at is null) <= 1 then
    return 'last';
  end if;
  update public.appointments set ended_at = now()
  where role = 'site_maintainer' and ended_at is null and user_id = p_user;
  return 'ok';
end;
$$;

-- ---- suggestions -------------------------------------------------------------------------------
create table public.suggestions (
  id            bigint      generated always as identity primary key,
  kind          text        not null check (kind in ('bug', 'idea', 'other')),
  body          text        not null check (char_length(btrim(body)) between 1 and 2000),
  page          text        check (char_length(page) <= 200),    -- where it was sent from
  device        text        check (char_length(device) <= 120),  -- e.g. 'Safari · iPad'
  screenshot    text,                                            -- path in the suggestions bucket
  user_id       uuid        references public.profiles(id) on delete set null,  -- null = 匿名
  status        text        not null default 'new'
                            check (status in ('new', 'doing', 'done', 'declined')),
  reply         text        check (char_length(reply) <= 1000),
  replied_by    uuid        references public.profiles(id) on delete set null,
  replied_at    timestamptz,
  unseen        boolean     not null default false,  -- the sender hasn't seen the latest change
  moderated     boolean     not null default false,  -- checked by the moderation service
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index suggestions_status_idx on public.suggestions (status, created_at desc);
create index suggestions_user_idx on public.suggestions (user_id, created_at desc)
  where user_id is not null;

alter table public.suggestions enable row level security;  -- no policies: backend only

-- ---- limits ------------------------------------------------------------------------------------
create table public.suggestion_quota (
  key   text not null,  -- a hash: of the device, the network or the account
  day   date not null,
  n     int  not null default 0,
  primary key (key, day)
);

alter table public.suggestion_quota enable row level security;  -- no policies: backend only

-- Counts one more for each key today (Beijing), all or none: true if every key is still under
-- its limit, false (and nothing counted) if any is at it. The rows are locked while checking, so
-- two at once can't both slip under a limit.
create or replace function public.suggestion_take_quota(p_keys text[], p_limits int[])
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Shanghai')::date;
  i int;
  used int;
begin
  delete from public.suggestion_quota where day < today - 1;
  for i in 1 .. coalesce(array_length(p_keys, 1), 0) loop
    insert into public.suggestion_quota (key, day, n) values (p_keys[i], today, 0)
    on conflict do nothing;
    select n into used from public.suggestion_quota
    where key = p_keys[i] and day = today for update;
    if used >= p_limits[i] then
      return false;
    end if;
  end loop;
  update public.suggestion_quota set n = n + 1 where day = today and key = any (p_keys);
  return true;
end;
$$;

-- ---- the morning summary -----------------------------------------------------------------------
-- For the Worker, once a day: each maintainer's email and name, and how many came in the last
-- day and how many are still new. Nothing when none came in.
create or replace function public.suggestions_digest()
returns table (email text, display_name text, came int, waiting int)
language sql
security definer
set search_path = ''
as $$
  with c as (
    select count(*)::int as came from public.suggestions
    where created_at > now() - interval '24 hours'
  ),
  w as (select count(*)::int as waiting from public.suggestions where status = 'new')
  select u.email::text, p.display_name, c.came, w.waiting
  from public.appointments a
  join public.profiles p on p.id = a.user_id
  join auth.users u on u.id = a.user_id
  cross join c cross join w
  where a.role = 'site_maintainer' and a.ended_at is null and c.came > 0
    and u.email is not null and u.email <> '';
$$;

revoke execute on function public.suggestions_digest() from public, anon, authenticated;
revoke execute on function public.suggestion_take_quota(text[], int[]) from public, anon, authenticated;
revoke execute on function public.site_maintainer_add(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.site_maintainer_remove(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.is_site_maintainer(uuid) from public, anon, authenticated;

-- ---- screenshots -------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('suggestions', 'suggestions', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

commit;
