-- 0039_unique_display_names.sql
-- No two accounts share a display name: 「王芳」, 「王芳 」 and 「WANG fang」/「wang FANG」 count as
-- the same (case and surrounding spaces ignored). Soft-deleted accounts don't hold their name.
--
-- The sign-up form and renaming ask first (display_name_taken), so people are told to pick
-- another. Two sign-ups racing for the same free name would otherwise fail the second one with
-- a bare database error, so the new-user trigger falls back to the name with a number after it
-- (王芳2, 王芳3, ...).
--
-- Checked before writing this: no duplicates among current accounts (2026-12-12).
--
-- Wrapped in one transaction: if any statement fails, nothing is changed.

begin;

create unique index profiles_display_name_key
  on public.profiles (lower(btrim(display_name)))
  where not is_deleted;

-- Whether a name is taken by an account other than p_except (the caller, when renaming).
create or replace function public.display_name_taken(p_name text, p_except uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where lower(btrim(display_name)) = lower(btrim(p_name))
      and not is_deleted
      and id is distinct from p_except
  );
$$;

-- Only the backend (service role) may call it.
revoke execute on function public.display_name_taken(text, uuid) from public, anon, authenticated;

-- Auto-create the profile when a user signs up (0001), now with a free name.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text := btrim(coalesce(
    nullif(btrim(new.raw_user_meta_data->>'display_name'), ''),
    split_part(new.email, '@', 1)
  ));
  n int := 1;
  clash text;
begin
  loop
    begin
      insert into public.profiles (id, display_name)
      values (new.id, case when n = 1 then base else left(base, 46) || n end);
      return new;
    exception when unique_violation then
      get stacked diagnostics clash = constraint_name;
      -- Only a taken name is retried; any other clash is a real error.
      if clash is distinct from 'profiles_display_name_key' or n >= 999 then
        raise;
      end if;
      n := n + 1;
    end;
  end loop;
end;
$$;

commit;
