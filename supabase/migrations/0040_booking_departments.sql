-- 0040_booking_departments.sql
-- 场地预约 by department (the teachers asked, 2026-12-12): each booking says which department's
-- meeting it is: IB, A-Level or SIFLS. It belongs to the meeting, not the account (a teacher may
-- book for more than one). Bookings made before have none (null) and show no department.
--
-- booking_take_reminders() also returns it, for the reminder emails. A function's columns can't
-- be changed in place, so it is dropped and made again (same body, one more column), and only
-- the Worker (service role) may call it, as before.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

alter table public.room_bookings
  add column department text check (department in ('ib', 'alevel', 'sifls'));

drop function public.booking_take_reminders();

create function public.booking_take_reminders()
returns table (
  email text, display_name text, booker_name text, title text, room text,
  starts_at timestamptz, ends_at timestamptz, lead_min int, department text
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
         b.starts_at, b.ends_at, f.lead_min, b.department
  from fresh f
  join public.room_bookings b on b.id = f.booking_id
  join public.profiles p on p.id = f.user_id
  join auth.users u on u.id = f.user_id
  where u.email is not null and u.email <> '';
$$;

-- Only the Worker (service role) may call it.
revoke execute on function public.booking_take_reminders() from public, anon, authenticated;

commit;
