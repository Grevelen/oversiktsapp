-- 0009_household_realtime_and_leave.sql
-- Explicit authenticated SELECT grants for household tables, idempotent Realtime
-- publication on household_data, and member self-leave RPC for Økonomisk familie.

grant usage on schema public to authenticated;
grant select on table public.households to authenticated;
grant select on table public.household_members to authenticated;
grant select on table public.household_data to authenticated;

alter table public.household_data enable row level security;
drop policy if exists data_select_member on public.household_data;
create policy data_select_member
on public.household_data
for select
to authenticated
using (public.is_household_member(household_id));

do $$
begin
  alter publication supabase_realtime add table public.household_data;
exception
  when duplicate_object then null;
end $$;

create or replace function public.leave_household(target_household uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if not public.is_household_member(target_household) then
    raise exception 'Not a member of this family';
  end if;
  if public.is_household_owner(target_household) then
    raise exception 'Owner cannot leave; delete the family instead';
  end if;

  delete from public.household_members
  where household_id = target_household
    and user_id = auth.uid()
    and role <> 'owner';
end;
$$;

grant execute on function public.leave_household(uuid) to authenticated;
