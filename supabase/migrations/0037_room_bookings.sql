-- 场地预约 (2026-12): the big meeting room, the small meeting room and the dance studio.
--
-- Anyone signed in books a room, first come first served, no approval: a title, a start and an
-- end (any 5 minutes between 7:30 and 22:00 Beijing, the same day — checked by the backend), who
-- booked it and how to reach them (shown to everyone, so whoever finds the time taken can ask),
-- and members: people on the site (they see it among their bookings) and plain names.
-- 「本月每周 X」 books the same time on the same weekday each week up to the month's end: one row
-- each, sharing series_id, so each one can be changed or cancelled on its own or with the ones
-- after it. Two bookings of one room never overlap: the exclusion constraint holds even when two
-- people book at the same moment. The booker changes or cancels their own; the student council
-- president can cancel anyone's, with a reason the booker is emailed (by the backend).
-- Reads and writes go through the backend with the service role, so the table has no policies.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

create extension if not exists btree_gist with schema extensions;

create table public.room_bookings (
  id            uuid        primary key default gen_random_uuid(),
  series_id     uuid,       -- shared by the weeks of one 「本月每周 X」; null for a single booking
  room          text        not null check (room in ('large', 'small', 'dance')),
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  title         text        not null check (char_length(btrim(title)) between 1 and 60),
  booker_name   text        not null check (char_length(btrim(booker_name)) between 1 and 30),
  contact       text        not null check (char_length(btrim(contact)) between 1 and 60),
  member_ids    uuid[]      not null default '{}' check (cardinality(member_ids) <= 30),
  member_names  text[]      not null default '{}' check (cardinality(member_names) <= 30),
  created_by    uuid        not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '15 hours'),
  constraint room_bookings_no_overlap
    exclude using gist (room with =, tstzrange(starts_at, ends_at) with &&)
);

create index room_bookings_starts_idx on public.room_bookings (starts_at);
create index room_bookings_creator_idx on public.room_bookings (created_by, starts_at);
create index room_bookings_members_idx on public.room_bookings using gin (member_ids);
create index room_bookings_series_idx on public.room_bookings (series_id, starts_at)
  where series_id is not null;

alter table public.room_bookings enable row level security;

commit;
