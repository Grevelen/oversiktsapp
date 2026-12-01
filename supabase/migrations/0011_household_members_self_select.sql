-- Restrict direct SELECT on household_members to the authenticated user's own rows.
-- Member rosters are fetched via SECURITY DEFINER RPC get_group_members(target_household).

drop policy if exists members_select_member on public.household_members;

create policy members_select_self
on public.household_members
for select
to authenticated
using (user_id = auth.uid());
