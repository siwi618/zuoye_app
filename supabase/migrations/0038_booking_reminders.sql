-- 0038_booking_reminders.sql
-- Room booking reminders: each on-site member of a booking (member_ids; the booker is not one)
-- who has an email address is reminded 24 hours, 5 hours and 1 hour before it starts.
--
-- The Worker calls booking_take_reminders() every 10 minutes. For every booking starting within
-- 24 hours it works out which reminder is due (60, 300 or 1440 minutes ahead: the smallest that
-- covers the time left) and, for each member not yet sent that one or a later one, records it
-- as sent and returns what the email needs. So a booking made 3 hours ahead sends the 5-hour
-- reminder at once, then the 1-hour one; a member added later gets the next one due.
-- Moving a booking to another time or room forgets what was sent, so the members hear again.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

create table public.room_booking_reminders (
  booking_id  uuid        not null references public.room_bookings(id) on delete cascade,
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  lead_min    int         not null check (lead_min in (60, 300, 1440)),
  sent_at     timestamptz not null default now(),
  primary key (booking_id, user_id, lead_min)
);

alter table public.room_booking_reminders enable row level security;

-- A booking moved to another time or room: the members are reminded afresh.
create or replace function public.room_booking_moved()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.starts_at is distinct from old.starts_at or new.room is distinct from old.room then
    delete from public.room_booking_reminders where booking_id = new.id;
  end if;
  return new;
end;
$$;

create trigger room_booking_moved
  after update on public.room_bookings
  for each row execute function public.room_booking_moved();

-- The reminders due now, marked as sent: one row per member and booking, with the member's
-- email and name and what the email says.
create or replace function public.booking_take_reminders()
returns table (
  email text, display_name text, booker_name text, title text, room text,
  starts_at timestamptz, ends_at timestamptz, lead_min int
)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select b.id, m.uid,
           case when b.starts_at <= now() + interval '60 minutes' then 60
                when b.starts_at <= now() + interval '300 minutes' then 300
                else 1440 end as lead_min
    from public.room_bookings b
    cross join lateral unnest(b.member_ids) as m(uid)
    where b.starts_at > now() and b.starts_at <= now() + interval '24 hours'
  ),
  fresh as (
    insert into public.room_booking_reminders (booking_id, user_id, lead_min)
    select d.id, d.uid, d.lead_min from due d
    where exists (select 1 from public.profiles p where p.id = d.uid)
      and not exists (
        select 1 from public.room_booking_reminders r
        where r.booking_id = d.id and r.user_id = d.uid and r.lead_min <= d.lead_min
      )
    on conflict do nothing
    returning booking_id, user_id, lead_min
  )
  select u.email::text, p.display_name, b.booker_name, b.title, b.room,
         b.starts_at, b.ends_at, f.lead_min
  from fresh f
  join public.room_bookings b on b.id = f.booking_id
  join public.profiles p on p.id = f.user_id
  join auth.users u on u.id = f.user_id
  where u.email is not null and u.email <> '';
$$;

-- Only the Worker (service role) may call it.
revoke execute on function public.booking_take_reminders() from public, anon, authenticated;

commit;
