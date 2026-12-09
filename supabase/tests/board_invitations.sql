-- Run in a local test database after all migrations. All fixtures roll back.
begin;

insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at, is_anonymous)
values
  ('bca80000-0000-4000-8000-000000000001', 'invite-owner@example.invalid', '{}', now(), false),
  ('bca80000-0000-4000-8000-000000000002', 'invite-member@example.invalid', '{}', now(), false),
  ('bca80000-0000-4000-8000-000000000003', 'invite-other@example.invalid', '{}', null, false);

create function pg_temp.invite_account(id uuid)
returns void language sql as $$
  select set_config('request.jwt.claim.sub', id::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true);
$$;

create function pg_temp.invite_error(statement text, expected_state text)
returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate <> expected_state then raise; end if;
    return;
  end;
  raise exception 'Expected SQLSTATE %', expected_state;
end;
$$;

set local role authenticated;
select pg_temp.invite_account('bca80000-0000-4000-8000-000000000001');
with saved as (insert into public.boards (name) values ('Invitation fixture') returning id)
select set_config('kanban_test.invite_board', id::text, true) from saved;

select set_config('kanban_test.expires_token', token, true)
from public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'Invite-Member@EXAMPLE.INVALID', 'editor');

select pg_temp.invite_error($q$select public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'invite-member@example.invalid', 'viewer')$q$, '23505');
select pg_temp.invite_error($q$select public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'invite-other@example.invalid', 'owner')$q$, '22023');
select pg_temp.invite_error($q$select token_hash from kanban_private.board_invitations$q$, '42501');

reset role;
do $$
declare
  raw_token text := current_setting('kanban_test.expires_token');
begin
  if not exists (
    select 1 from kanban_private.board_invitations
    where board_id = current_setting('kanban_test.invite_board')::uuid
      and token_hash = sha256(convert_to(raw_token, 'UTF8'))
      and expires_at > created_at + interval '6 days'
  ) then
    raise exception 'Expected only the token digest and a valid expiration';
  end if;
end;
$$;

update kanban_private.board_invitations
set created_at = now() - interval '8 days', expires_at = now() - interval '1 day'
where token_hash = sha256(convert_to(current_setting('kanban_test.expires_token'), 'UTF8'));

set local role authenticated;
select pg_temp.invite_account('bca80000-0000-4000-8000-000000000002');
select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.expires_token'))$q$, 'PT410');
select pg_temp.invite_error($q$select public.list_board_invitations(current_setting('kanban_test.invite_board')::uuid)$q$, '42501');

select pg_temp.invite_account('bca80000-0000-4000-8000-000000000001');
select set_config('kanban_test.revoked_token', created.token, true),
       set_config('kanban_test.revoke_id', created.invitation_id::text, true)
from public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'invite-member@example.invalid', 'viewer') as created;

select public.revoke_board_invitation(current_setting('kanban_test.invite_board')::uuid, current_setting('kanban_test.revoke_id')::uuid);
select set_config('kanban_test.active_token', token, true)
from public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'invite-member@example.invalid', 'editor');
select set_config('kanban_test.unconfirmed_token', token, true)
from public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'invite-other@example.invalid', 'viewer');

select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.active_token'))$q$, 'PT403');
select pg_temp.invite_account('bca80000-0000-4000-8000-000000000003');
select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.unconfirmed_token'))$q$, 'PT403');

select pg_temp.invite_account('bca80000-0000-4000-8000-000000000002');
select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.revoked_token'))$q$, 'PT410');
do $$
declare
  target uuid := current_setting('kanban_test.invite_board')::uuid;
  joined uuid;
begin
  joined := public.accept_board_invitation(current_setting('kanban_test.active_token'));
  if joined is distinct from target
     or not exists (select 1 from public.board_members where board_id = target and user_id = auth.uid() and role = 'editor')
     or not exists (select 1 from public.boards where id = target) then
    raise exception 'Invitation did not grant the expected board access';
  end if;
end;
$$;
select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.active_token'))$q$, 'PT410');
select pg_temp.invite_error($q$select public.create_board_invitation(current_setting('kanban_test.invite_board')::uuid, 'invite-other@example.invalid', 'editor')$q$, '42501');

select pg_temp.invite_account('bca80000-0000-4000-8000-000000000001');
delete from public.board_members
where board_id = current_setting('kanban_test.invite_board')::uuid and role = 'editor';

select pg_temp.invite_account('bca80000-0000-4000-8000-000000000002');
select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.active_token'))$q$, 'PT410');
do $$
begin
  if exists (select 1 from public.boards where id = current_setting('kanban_test.invite_board')::uuid) then
    raise exception 'Removed member retained board visibility';
  end if;
end;
$$;

reset role;
set local role anon;
select pg_temp.invite_error($q$select public.accept_board_invitation(current_setting('kanban_test.active_token'))$q$, '42501');
reset role;
rollback;
select 'Invitation hashing, expiry, acceptance, revocation, and privacy passed' as result;
