-- 0010_security_hardening.sql
-- Closes audit findings:
--   1. Fix PL/pgSQL FOUND overwrite bug in redeem_group_invite_code (rate limiting)
--   2. Drop legacy un-rate-limited accept_group_invite_code and unused email invite RPCs
--   3. Restrict table privileges & drop direct households UPDATE / group_invite_codes SELECT policies
--   4. Revoke EXECUTE from PUBLIC and anon on all SECURITY DEFINER functions
--   5. Enforce JSONB object/size caps (512 KB) and profiles.display_name length cap (80 chars)
--   6. Eliminate account deletion TOCTOU race and purge residual invitation email PII

-- 1. Drop legacy / unused RPCs that bypass rate limiting or have NULL-comparison edge cases.
drop function if exists public.accept_group_invite_code(text);
drop function if exists public.accept_household_invitation(uuid);
drop function if exists public.create_household_invitation(uuid, text);

-- 2. Fix FOUND overwrite bug in redeem_group_invite_code(raw_code text).
create or replace function public.redeem_group_invite_code(raw_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  invite public.group_invite_codes%rowtype;
  attempt public.group_invite_attempts%rowtype;
  attempt_found boolean := false;
  normalized text;
  next_attempts integer;
  lock_until timestamptz;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  select * into attempt
  from public.group_invite_attempts
  where user_id = auth.uid()
  for update;
  attempt_found := found;

  if attempt_found and attempt.locked_until is not null and attempt.locked_until > now() then
    return jsonb_build_object(
      'status', 'locked',
      'retry_after_seconds', ceil(extract(epoch from (attempt.locked_until - now())))::integer
    );
  end if;

  normalized := regexp_replace(coalesce(raw_code, ''), '[^0-9]', '', 'g');
  if char_length(normalized) = 8 then
    select * into invite
    from public.group_invite_codes
    where code_hash = encode(extensions.digest(normalized, 'sha256'), 'hex')
      and used_at is null
      and expires_at > now()
    for update;
  end if;

  if invite.id is null then
    if not attempt_found or attempt.window_started_at < now() - interval '15 minutes' then
      next_attempts := 1;
      lock_until := null;
      insert into public.group_invite_attempts(user_id, failed_attempts, window_started_at, locked_until)
      values (auth.uid(), next_attempts, now(), null)
      on conflict (user_id) do update
        set failed_attempts = next_attempts,
            window_started_at = now(),
            locked_until = null;
    else
      next_attempts := attempt.failed_attempts + 1;
      lock_until := case when next_attempts >= 5 then now() + interval '15 minutes' else null end;
      update public.group_invite_attempts
      set failed_attempts = next_attempts,
          locked_until = lock_until
      where user_id = auth.uid();
    end if;

    if lock_until is not null then
      return jsonb_build_object(
        'status', 'locked',
        'retry_after_seconds', 900
      );
    end if;

    return jsonb_build_object('status', 'invalid');
  end if;

  insert into public.household_members(household_id, user_id, role)
  values (invite.household_id, auth.uid(), 'member')
  on conflict do nothing;

  update public.group_invite_codes
  set used_at = now(), used_by = auth.uid()
  where id = invite.id;

  delete from public.group_invite_attempts where user_id = auth.uid();

  return jsonb_build_object(
    'status', 'ok',
    'household_id', invite.household_id
  );
end;
$$;

-- 3. Harden delete_current_account against TOCTOU races and purge residual email PII.
create or replace function public.delete_current_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  owned_with_others integer;
  current_email text;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  select lower(email) into current_email
  from auth.users
  where id = auth.uid();

  -- Lock owned households to prevent concurrent invite redemption mid-deletion.
  perform 1
  from public.households h
  join public.household_members hm on hm.household_id = h.id
  where hm.user_id = auth.uid()
    and hm.role = 'owner'
  for update of h;

  select count(*) into owned_with_others
  from public.household_members owner_membership
  where owner_membership.user_id = auth.uid()
    and owner_membership.role = 'owner'
    and exists (
      select 1 from public.household_members other_membership
      where other_membership.household_id = owner_membership.household_id
        and other_membership.user_id <> auth.uid()
    );

  if owned_with_others > 0 then
    raise exception 'Transfer or remove group members before deleting account';
  end if;

  -- Invalidate open invite codes for solo-owned households before deleting them.
  delete from public.group_invite_codes gic
  using public.household_members hm
  where gic.household_id = hm.household_id
    and hm.user_id = auth.uid()
    and hm.role = 'owner';

  -- Delete households where the user is the only member. Cascades remove household_data and codes.
  delete from public.households h
  using public.household_members hm
  where h.id = hm.household_id
    and hm.user_id = auth.uid()
    and hm.role = 'owner'
    and not exists (
      select 1 from public.household_members other_membership
      where other_membership.household_id = h.id
        and other_membership.user_id <> auth.uid()
    );

  -- Purge any residual email invitations addressed to the deleted account.
  if current_email is not null then
    delete from public.household_invitations
    where lower(email::text) = current_email;
  end if;

  -- Detach remaining historical references in households the user participated in.
  update public.household_data set updated_by = null where updated_by = auth.uid();
  update public.household_invitations set invited_by = null where invited_by = auth.uid();
  update public.group_invite_codes set created_by = null where created_by = auth.uid();
  update public.group_invite_codes set used_by = null where used_by = auth.uid();
  update public.households set created_by = null where created_by = auth.uid();

  delete from public.group_invite_attempts where user_id = auth.uid();
  delete from public.household_members where user_id = auth.uid();
  delete from public.user_data where user_id = auth.uid();
  delete from public.profiles where id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

-- 4. Keep OAuth metadata triggers safe with the 80-char display_name limit.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_name text;
begin
  next_name := left(
    coalesce(
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), '')
    ),
    80
  );
  insert into public.profiles (id, display_name)
  values (new.id, next_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.handle_user_metadata_updated()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_name text;
begin
  next_name := left(
    coalesce(
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''),
      nullif(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), '')
    ),
    80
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

-- 5. Enforce DB-level JSONB payload format/size limits (512 KB) and display_name length.
update public.profiles
set display_name = left(display_name, 80)
where display_name is not null and char_length(display_name) > 80;

alter table public.profiles
  drop constraint if exists profiles_display_name_length,
  add constraint profiles_display_name_length
    check (display_name is null or char_length(display_name) <= 80);

alter table public.user_data
  drop constraint if exists user_data_payload_valid,
  add constraint user_data_payload_valid
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 524288);

alter table public.household_data
  drop constraint if exists household_data_payload_valid,
  add constraint household_data_payload_valid
    check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 524288);

-- 6. Drop overly broad / unused policies and lock down direct table privileges.
drop policy if exists households_update_owner on public.households;
drop policy if exists group_codes_select_owner on public.group_invite_codes;
drop policy if exists invitations_select_owner on public.household_invitations;

revoke all on all tables in schema public from anon, authenticated;

grant usage on schema public to authenticated;
grant select on table public.user_data to authenticated;
grant select on table public.households to authenticated;
grant select on table public.household_members to authenticated;
grant select on table public.household_data to authenticated;
grant select, insert (id, display_name, updated_at), update (display_name, updated_at)
  on table public.profiles to authenticated;

-- 7. Revoke EXECUTE from PUBLIC & anon on every SECURITY DEFINER function and grant narrowly.
revoke all on function public.is_household_member(uuid) from public, anon;
revoke all on function public.is_household_owner(uuid) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_metadata_updated() from public, anon, authenticated;
revoke all on function public.create_household(text, jsonb) from public, anon;
revoke all on function public.update_household_data(uuid, jsonb, bigint) from public, anon;
revoke all on function public.rename_household(uuid, text) from public, anon;
revoke all on function public.get_group_members(uuid) from public, anon;
revoke all on function public.remove_group_member(uuid, uuid) from public, anon;
revoke all on function public.delete_household(uuid) from public, anon;
revoke all on function public.bootstrap_user_data(jsonb) from public, anon;
revoke all on function public.update_user_data(jsonb, bigint) from public, anon;
revoke all on function public.create_group_invite_code(uuid) from public, anon;
revoke all on function public.redeem_group_invite_code(text) from public, anon;
revoke all on function public.delete_current_account() from public, anon;
revoke all on function public.leave_household(uuid) from public, anon;

grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_household_owner(uuid) to authenticated;
grant execute on function public.create_household(text, jsonb) to authenticated;
grant execute on function public.update_household_data(uuid, jsonb, bigint) to authenticated;
grant execute on function public.rename_household(uuid, text) to authenticated;
grant execute on function public.get_group_members(uuid) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.delete_household(uuid) to authenticated;
grant execute on function public.bootstrap_user_data(jsonb) to authenticated;
grant execute on function public.update_user_data(jsonb, bigint) to authenticated;
grant execute on function public.create_group_invite_code(uuid) to authenticated;
grant execute on function public.redeem_group_invite_code(text) to authenticated;
grant execute on function public.delete_current_account() to authenticated;
grant execute on function public.leave_household(uuid) to authenticated;
