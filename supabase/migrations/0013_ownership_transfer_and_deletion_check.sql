-- Overs – Ownership transfer for shared budgets (safe account deletion & administration)
-- Run in Supabase SQL Editor after 0012_member_email_minimization.sql.

create or replace function public.transfer_household_ownership(
  target_household uuid,
  new_owner uuid
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if new_owner is null or new_owner = auth.uid() then
    raise exception 'Cannot transfer ownership to self';
  end if;

  -- Lock the household row to prevent concurrent membership or deletion races.
  perform 1
  from public.households h
  where h.id = target_household
  for update;

  if not found then
    raise exception 'Budget not found';
  end if;

  if not public.is_household_owner(target_household) then
    raise exception 'Only owner can transfer ownership';
  end if;

  if not exists (
    select 1
    from public.household_members hm
    where hm.household_id = target_household
      and hm.user_id = new_owner
      and hm.role = 'member'
  ) then
    raise exception 'Target user is not a member of this budget';
  end if;

  update public.household_members
  set role = 'owner'
  where household_id = target_household
    and user_id = new_owner;

  update public.household_members
  set role = 'member'
  where household_id = target_household
    and user_id = auth.uid();
end;
$$;

revoke all on function public.transfer_household_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_household_ownership(uuid, uuid) to authenticated;
