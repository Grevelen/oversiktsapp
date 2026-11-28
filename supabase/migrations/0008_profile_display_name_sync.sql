-- 0008_profile_display_name_sync.sql
-- Ensures public.profiles stays in sync whenever a user updates their display
-- name in auth.users (e.g., Apple first login or in-app profile editing) and
-- allows authenticated users to upsert their own profile row safely.

grant select, insert, update on table public.profiles to authenticated;

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self
on public.profiles for insert
to authenticated
with check (id = auth.uid());

create or replace function public.handle_user_metadata_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_name text;
begin
  next_name := coalesce(
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), '')
  );

  if next_name is not null then
    insert into public.profiles (id, display_name, updated_at)
    values (new.id, next_name, now())
    on conflict (id) do update
      set display_name = excluded.display_name,
          updated_at = now();
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_updated on auth.users;
create trigger on_auth_user_updated
after update of raw_user_meta_data on auth.users
for each row
when (old.raw_user_meta_data is distinct from new.raw_user_meta_data)
execute function public.handle_user_metadata_updated();

-- Backfill existing profiles whose display_name is null
insert into public.profiles (id, display_name, updated_at)
select
  u.id,
  coalesce(
    nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), ''),
    nullif(trim(coalesce(u.raw_user_meta_data ->> 'name', '')), '')
  ) as display_name,
  now()
from auth.users u
on conflict (id) do update
  set display_name = coalesce(public.profiles.display_name, excluded.display_name),
      updated_at = now()
where public.profiles.display_name is null
  and excluded.display_name is not null;
