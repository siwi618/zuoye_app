-- 0046 词根礁催更 (2026-12-15)
--
-- On 词根礁's bookcase, the books still being written carry a 「🔥 催更」 button: everyone can urge the
-- one they most want next, once per book (a second press takes it back), and everyone sees how
-- many are waiting for each. Kept per account, so it follows people across devices and nobody can
-- push a book up alone. Which books can be urged is checked by the backend (services/rootreef.py);
-- the book ids are the ones in public/games/rootreef/shelf.js.
-- Reads and writes go through the backend with the service role, so the table has no policies.
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

create table public.rootreef_wants (
  book        text        not null check (book ~ '^[a-z]{2,20}$'),
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (book, user_id)
);

create index rootreef_wants_user_idx on public.rootreef_wants (user_id);

alter table public.rootreef_wants enable row level security;

-- How many are waiting for each book, for the backend to read in one go.
create view public.rootreef_want_counts as
  select book, count(*)::int as n from public.rootreef_wants group by book;

revoke all on public.rootreef_want_counts from anon, authenticated;

commit;
