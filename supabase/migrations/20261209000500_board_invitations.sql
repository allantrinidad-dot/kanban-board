begin;

create table kanban_private.board_invitations (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) <= 254),
  role text not null check (role in ('editor', 'viewer')),
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  check (expires_at > created_at),
  check (accepted_at is null or revoked_at is null)
);

alter table kanban_private.board_invitations enable row level security;
revoke all on kanban_private.board_invitations from public, anon, authenticated;

create index board_invitations_board_idx on kanban_private.board_invitations(board_id);
create unique index board_invitations_one_pending
on kanban_private.board_invitations(board_id, email)
where accepted_at is null and revoked_at is null;

create function kanban_private.require_board_owner(target_board_id uuid)
returns void language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.boards where id = target_board_id and owner_id = (select auth.uid())
  ) then
    raise exception 'Only the board owner can manage invitations' using errcode = '42501';
  end if;
end;
$$;

create function kanban_private.create_board_invitation(target_board_id uuid, invited_email text, invited_role text)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  normalized_email text := lower(btrim(invited_email));
  -- Two independent random UUIDs provide 244 random bits.
  secret_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  perform kanban_private.require_board_owner(target_board_id);

  if normalized_email is null or char_length(normalized_email) > 254
    or normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    or invited_role is null or invited_role not in ('editor', 'viewer') then
    raise exception 'Enter a valid email and choose Editor or Viewer' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kanban-board-sharing:' || target_board_id::text, 0));

  if exists (
    select 1 from public.board_members as member
    join public.users as profile on profile.id = member.user_id
    where member.board_id = target_board_id and lower(profile.email) = normalized_email
  ) then
    raise exception 'That email already belongs to a board member' using errcode = 'PT409';
  end if;

  update kanban_private.board_invitations as invitation
  set revoked_at = clock_timestamp()
  where invitation.board_id = target_board_id and invitation.email = normalized_email
    and invitation.accepted_at is null and invitation.revoked_at is null
    and invitation.expires_at <= clock_timestamp();

  return query
  insert into kanban_private.board_invitations as invitation (board_id, email, role, token_hash)
  values (target_board_id, normalized_email, invited_role, sha256(convert_to(secret_token, 'UTF8')))
  returning invitation.id, secret_token, invitation.expires_at;
end;
$$;

create function kanban_private.list_board_invitations(target_board_id uuid)
returns table (id uuid, email text, role text, expires_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform kanban_private.require_board_owner(target_board_id);
  return query
  select invitation.id, invitation.email, invitation.role, invitation.expires_at
  from kanban_private.board_invitations as invitation
  where invitation.board_id = target_board_id
    and invitation.accepted_at is null and invitation.revoked_at is null
  order by invitation.created_at desc, invitation.id;
end;
$$;

create function kanban_private.revoke_board_invitation(target_board_id uuid, invitation_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform kanban_private.require_board_owner(target_board_id);
  perform pg_advisory_xact_lock(hashtextextended('kanban-board-sharing:' || target_board_id::text, 0));

  update kanban_private.board_invitations as invitation
  set revoked_at = clock_timestamp()
  where invitation.board_id = target_board_id and invitation.id = invitation_id
    and invitation.revoked_at is null and invitation.accepted_at is null;
  if not found then
    raise exception 'The invitation is no longer pending' using errcode = 'PT409';
  end if;
end;
$$;

create function kanban_private.accept_board_invitation(invitation_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  claimant uuid := auth.uid();
  invitation_hash bytea;
  target_board uuid;
  invitation kanban_private.board_invitations;
  confirmed_email text;
begin
  if claimant is null or invitation_token is null or invitation_token !~ '^[0-9a-f]{64}$' then
    raise exception 'Invitation unavailable' using errcode = 'PT410';
  end if;

  invitation_hash := sha256(convert_to(invitation_token, 'UTF8'));
  select board_id into target_board from kanban_private.board_invitations where token_hash = invitation_hash;
  if not found then
    raise exception 'Invitation unavailable' using errcode = 'PT410';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kanban-board-sharing:' || target_board::text, 0));
  select * into invitation from kanban_private.board_invitations
  where token_hash = invitation_hash for update;

  if not found or invitation.accepted_at is not null or invitation.revoked_at is not null
    or invitation.expires_at <= clock_timestamp() then
    raise exception 'Invitation unavailable' using errcode = 'PT410';
  end if;

  select lower(btrim(users.email)) into confirmed_email
  from auth.users
  where users.id = claimant and users.email_confirmed_at is not null and not users.is_anonymous;

  if confirmed_email is distinct from invitation.email then
    raise exception 'Use the confirmed account that matches this invitation' using errcode = 'PT403';
  end if;

  insert into public.board_members (board_id, user_id, role)
  values (invitation.board_id, claimant, invitation.role)
  on conflict (board_id, user_id) do nothing;

  update kanban_private.board_invitations set accepted_at = clock_timestamp() where id = invitation.id;
  return invitation.board_id;
end;
$$;

create function public.create_board_invitation(target_board_id uuid, invited_email text, invited_role text)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language sql security invoker set search_path = ''
as $$ select * from kanban_private.create_board_invitation(target_board_id, invited_email, invited_role); $$;

create function public.list_board_invitations(target_board_id uuid)
returns table (id uuid, email text, role text, expires_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from kanban_private.list_board_invitations(target_board_id); $$;

create function public.revoke_board_invitation(target_board_id uuid, invitation_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select kanban_private.revoke_board_invitation(target_board_id, invitation_id); $$;

create function public.accept_board_invitation(invitation_token text)
returns uuid language sql security invoker set search_path = ''
as $$ select kanban_private.accept_board_invitation(invitation_token); $$;

revoke execute on function kanban_private.require_board_owner(uuid),
  kanban_private.create_board_invitation(uuid, text, text), kanban_private.list_board_invitations(uuid),
  kanban_private.revoke_board_invitation(uuid, uuid), kanban_private.accept_board_invitation(text),
  public.create_board_invitation(uuid, text, text), public.list_board_invitations(uuid),
  public.revoke_board_invitation(uuid, uuid), public.accept_board_invitation(text)
from public, anon, authenticated;

grant execute on function
  kanban_private.create_board_invitation(uuid, text, text), kanban_private.list_board_invitations(uuid),
  kanban_private.revoke_board_invitation(uuid, uuid), kanban_private.accept_board_invitation(text),
  public.create_board_invitation(uuid, text, text), public.list_board_invitations(uuid),
  public.revoke_board_invitation(uuid, uuid), public.accept_board_invitation(text)
to authenticated;

notify pgrst, 'reload schema';
commit;
