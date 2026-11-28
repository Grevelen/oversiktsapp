-- Overs: account deletion FK safety, cryptographically secure invite codes,
-- brute-force rate limiting, and explicit table permissions.

-- 1. Make historical user-reference FKs safe when a user deletes their account.
alter table public.households alter column created_by drop not null;
alter table public.household_invitations alter column invited_by drop not null;
alter table public.group_invite_codes alter column created_by drop not null;

alter table public.households
  drop constraint if exists households_created_by_fkey,
  add constraint households_created_by_fkey
    foreign key (created_by) references auth.users(id) on delete set null;

alter table public.household_invitations
  drop constraint if exists household_invitations_invited_by_fkey,
  add constraint household_invitations_invited_by_fkey
    foreign key (invited_by) references auth.users(id) on delete set null;

alter table public.household_data
  drop constraint if exists household_data_updated_by_fkey,
  add constraint household_data_updated_by_fkey
    foreign key (updated_by) references auth.users(id) on delete set null;

alter table public.group_invite_codes
  drop constraint if exists group_invite_codes_created_by_fkey,
  add constraint group_invite_codes_created_by_fkey
    foreign key (created_by) references auth.users(id) on delete set null;

alter table public.group_invite_codes
  drop constraint if exists group_invite_codes_used_by_fkey,
  add constraint group_invite_codes_used_by_fkey
    foreign key (used_by) references auth.users(id) on delete set null;

-- 2. Rate-limiting state for group invite code redemption (no direct client access).
create table if not exists public.group_invite_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz
);

alter table public.group_invite_attempts enable row level security;
revoke all on table public.group_invite_attempts from anon, authenticated;

-- 3. Update delete_current_account to clear references cleanly before deleting auth.users.
create or replace function public.delete_current_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare owned_with_others integer;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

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

  -- Delete groups where the user is the only member. Cascades remove group data and codes.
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

  -- Detach remaining historical references in groups the user participated in.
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

-- 4. Cryptographically secure uniform 8-digit invite code generation.
create or replace function public.create_group_invite_code(target_household uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  raw_code text;
  hashed_code text;
  bytes bytea;
  rand_int bigint;
begin
  if not public.is_household_owner(target_household) then
    raise exception 'Only owner can invite';
  end if;

  delete from public.group_invite_codes
  where household_id = target_household and used_at is null;

  loop
    bytes := extensions.gen_random_bytes(4);
    rand_int :=
      (get_byte(bytes, 0)::bigint << 24) |
      (get_byte(bytes, 1)::bigint << 16) |
      (get_byte(bytes, 2)::bigint << 8)  |
      get_byte(bytes, 3)::bigint;

    -- Rejection sampling for exact uniformity across 00000000..99999999.
    continue when rand_int >= 4200000000;

    raw_code := lpad((rand_int % 100000000)::text, 8, '0');
    hashed_code := encode(extensions.digest(raw_code, 'sha256'), 'hex');
    exit when not exists (
      select 1 from public.group_invite_codes where code_hash = hashed_code
    );
  end loop;

  insert into public.group_invite_codes(household_id, code_hash, created_by)
  values (target_household, hashed_code, auth.uid());

  return raw_code;
end;
$$;

-- 5. Rate-limited invite redemption that persists failed attempts without rollback.
-- Returns JSONB: { status: 'ok', household_id } | { status: 'invalid' } | { status: 'locked', retry_after_seconds }.
create or replace function public.redeem_group_invite_code(raw_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  invite public.group_invite_codes%rowtype;
  attempt public.group_invite_attempts%rowtype;
  normalized text;
  next_attempts integer;
  lock_until timestamptz;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;

  select * into attempt
  from public.group_invite_attempts
  where user_id = auth.uid()
  for update;

  if found and attempt.locked_until is not null and attempt.locked_until > now() then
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
    if not found or attempt.window_started_at < now() - interval '15 minutes' then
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

grant execute on function public.delete_current_account() to authenticated;
grant execute on function public.create_group_invite_code(uuid) to authenticated;
grant execute on function public.redeem_group_invite_code(text) to authenticated;

-- 6. Tighten anon permissions across all app tables.
revoke all on table public.profiles from anon;
revoke all on table public.households from anon;
revoke all on table public.household_members from anon;
revoke all on table public.household_invitations from anon;
revoke all on table public.household_data from anon;
revoke all on table public.group_invite_codes from anon;
revoke all on table public.user_data from anon;
