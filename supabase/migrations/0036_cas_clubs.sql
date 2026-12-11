-- CAS (2026-12): 校内社团, run by the school's CAS teacher, the 「CAS 负责人」.
--
-- CAS 负责人: one person at a time (the CAS teacher), set and removed by the student council
-- president on the 学生会 page; not a council member (no say over 活动指南) and not tied to a
-- term — they stay until the president removes them (the teacher leaves). An appointment row in
-- appointments, with its badge:
--   「CAS 负责人」 cas_lead            — while appointed
--   「前任 CAS 负责人」 cas_lead_past  — kept once removed
-- (Placeholder names: Ken names them later.) appointments takes other roles later (鱼果).
--
-- Clubs: anyone applies to found a club (name, one line, intro, its CAS strands — C / A / S, at
-- least one — and a logo); the CAS lead approves (the applicant becomes its 社长) or rejects it
-- with a reason the applicant sees. The lead also fills in what the school decides — the advisor
-- (指导老师), when it meets and where — changes a club's 社长 and closes it (停办); a closed club
-- stays on the site under 往届社团. While a club is waiting or running:
--   * no other waiting or running club has the same name (case and outer spaces ignored);
--   * its 社长 has no other waiting or running club (one club per person, until Ken hears
--     otherwise from the school: dropping clubs_one_president_idx lifts it).
-- An application waiting 3 days or more gets the lead a reminder email, at most one a day: the
-- Worker calls cas_take_reminder() each morning.
-- Reads and writes go through the backend with the service role, so the tables have no policies.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

insert into public.badges (key, sort_order) values
  ('cas_lead', 17),
  ('cas_lead_past', 18);

-- =========================================================
-- Appointments (CAS 负责人)
-- =========================================================
create table public.appointments (
  id            bigint      generated always as identity primary key,
  role          text        not null check (role in ('cas_lead')),
  user_id       uuid        not null references public.profiles(id) on delete cascade,
  appointed_by  uuid        references public.profiles(id) on delete set null,
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  reminded_on   date        -- Beijing date of the last reminder email (CAS lead)
);

create unique index appointments_cas_lead_idx on public.appointments (role)
  where ended_at is null and role = 'cas_lead';

alter table public.appointments enable row level security;

-- The current CAS lead, or null.
create or replace function public.cas_lead()
returns uuid
language sql
stable
as $$
  select user_id from public.appointments
  where role = 'cas_lead' and ended_at is null
  limit 1;
$$;

-- The president makes a user the CAS lead: 'ok', 'not_allowed' (the caller is not the
-- president), 'unknown' (no such user) or 'taken' (there is one already: remove them first).
create or replace function public.cas_set_lead(p_user uuid, p_lead uuid)
returns text
language plpgsql
as $$
begin
  if public.council_role(p_user) is distinct from 'president' then
    return 'not_allowed';
  end if;
  if not exists (select 1 from public.profiles where id = p_lead and not is_deleted) then
    return 'unknown';
  end if;
  if public.cas_lead() is not null then
    return 'taken';
  end if;
  insert into public.appointments (role, user_id, appointed_by) values ('cas_lead', p_lead, p_user);
  insert into public.user_badges (user_id, badge) values (p_lead, 'cas_lead')
  on conflict (user_id, badge) do update set granted_at = now();
  return 'ok';
end;
$$;

-- The president removes the CAS lead, who keeps 「前任 CAS 负责人」. False if the caller is not the
-- president; true otherwise (also when there was no lead).
create or replace function public.cas_remove_lead(p_user uuid)
returns boolean
language plpgsql
as $$
declare
  a public.appointments;
begin
  if public.council_role(p_user) is distinct from 'president' then
    return false;
  end if;
  update public.appointments set ended_at = now()
  where role = 'cas_lead' and ended_at is null
  returning * into a;
  if a.id is null then
    return true;
  end if;
  delete from public.user_badges where user_id = a.user_id and badge = 'cas_lead';
  insert into public.user_badges (user_id, badge) values (a.user_id, 'cas_lead_past')
  on conflict (user_id, badge) do update set granted_at = now();
  return true;
end;
$$;

-- =========================================================
-- Clubs
-- =========================================================
create table public.clubs (
  id             uuid        primary key default gen_random_uuid(),
  name           text        not null check (char_length(btrim(name)) between 1 and 30),
  tagline        text        not null check (char_length(btrim(tagline)) between 1 and 40),
  intro          text        not null default '' check (char_length(intro) <= 2000),
  cas_types      text[]      not null
                 check (cardinality(cas_types) between 1 and 3 and cas_types <@ array['C', 'A', 'S']),
  logo_id        uuid        references public.media(id) on delete set null,
  status         text        not null default 'pending'
                 check (status in ('pending', 'active', 'rejected', 'archived')),
  president_id   uuid        references public.profiles(id) on delete set null,  -- the applicant while waiting
  applied_by     uuid        references public.profiles(id) on delete set null,
  note           text        not null default '' check (char_length(note) <= 300),  -- to the CAS lead only
  reject_reason  text        check (char_length(reject_reason) <= 300),
  -- Set by the CAS lead (the school decides them), shown on the club.
  advisor        text        not null default '' check (char_length(advisor) <= 40),
  schedule       text        not null default '' check (char_length(schedule) <= 60),
  place          text        not null default '' check (char_length(place) <= 40),
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  decided_by     uuid        references public.profiles(id) on delete set null,
  archived_at    timestamptz
);

create unique index clubs_name_open_idx on public.clubs (lower(btrim(name)))
  where status in ('pending', 'active');
create unique index clubs_one_president_idx on public.clubs (president_id)
  where status in ('pending', 'active');
create index clubs_status_idx on public.clubs (status, created_at);

alter table public.clubs enable row level security;

-- Each morning: the CAS lead's reminder, if one is due — some application has waited 3 days or
-- more and none was sent today (Beijing). Marks it sent and returns the lead's email and name,
-- how many applications wait and since when the oldest; no row otherwise.
create or replace function public.cas_take_reminder()
returns table (email text, display_name text, waiting int, oldest timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.appointments;
  today date := (now() at time zone 'Asia/Shanghai')::date;
begin
  select * into a from public.appointments
  where role = 'cas_lead' and ended_at is null
  for update;
  if a.id is null or a.reminded_on is not distinct from today then
    return;
  end if;
  if not exists (
    select 1 from public.clubs
    where status = 'pending' and created_at <= now() - interval '3 days'
  ) then
    return;
  end if;
  update public.appointments set reminded_on = today where id = a.id;
  return query
    select u.email::text, p.display_name,
           (select count(*)::int from public.clubs where status = 'pending'),
           (select min(created_at) from public.clubs where status = 'pending')
    from auth.users u
    join public.profiles p on p.id = u.id
    where u.id = a.user_id;
end;
$$;

-- Only the backend (service role) and the Worker may call them.
revoke execute on function public.cas_lead() from public, anon, authenticated;
revoke execute on function public.cas_set_lead(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.cas_remove_lead(uuid) from public, anon, authenticated;
revoke execute on function public.cas_take_reminder() from public, anon, authenticated;

commit;
