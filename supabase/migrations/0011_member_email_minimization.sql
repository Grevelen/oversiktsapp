-- 0011_member_email_minimization.sql
-- GDPR Art. 5(1)(c) data minimization: only expose another shared budget
-- member's email address when they have not set a display_name (and always
-- return a member's own email for their own row).

create or replace function public.get_group_members(target_household uuid)
returns table(user_id uuid, email text, display_name text, role public.household_role, joined_at timestamptz)
language sql
stable
security definer
set search_path = public, auth
as $$
  select
    hm.user_id,
    case
      when hm.user_id = auth.uid() then u.email::text
      when nullif(trim(coalesce(p.display_name, '')), '') is null then u.email::text
      else null
    end as email,
    nullif(trim(coalesce(p.display_name, '')), '') as display_name,
    hm.role,
    hm.joined_at
  from public.household_members hm
  join auth.users u on u.id = hm.user_id
  left join public.profiles p on p.id = hm.user_id
  where hm.household_id = target_household
    and public.is_household_member(target_household)
  order by case when hm.role = 'owner' then 0 else 1 end, hm.joined_at;
$$;

revoke all on function public.get_group_members(uuid) from public, anon;
grant execute on function public.get_group_members(uuid) to authenticated;
