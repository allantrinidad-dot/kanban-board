begin;

create schema kanban_private;
revoke all on schema kanban_private from public, anon, authenticated;
grant usage on schema kanban_private to authenticated;

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text not null default '' check (char_length(name) <= 120)
);

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  owner_id uuid not null default auth.uid() references public.users (id) on delete cascade
);

create table public.board_members (
  board_id uuid not null references public.boards (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor', 'viewer')),
  primary key (board_id, user_id)
);

create table public.columns (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  position integer not null default 0 check (position >= 0),
  unique (board_id, id)
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null,
  column_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 240),
  description text not null default '',
  assignee_id uuid,
  due_date date,
  position integer not null default 0 check (position >= 0),
  foreign key (board_id, column_id)
    references public.columns (board_id, id) on delete cascade,
  foreign key (board_id, assignee_id)
    references public.board_members (board_id, user_id) on delete set null (assignee_id)
);

create index boards_owner_id_idx on public.boards (owner_id);
create index board_members_user_id_idx on public.board_members (user_id, board_id);
create unique index board_members_one_owner_idx on public.board_members (board_id) where role = 'owner';
create index columns_board_position_idx on public.columns (board_id, position, id);
create index cards_column_position_idx on public.cards (column_id, position, id);
create index cards_board_assignee_idx on public.cards (board_id, assignee_id) where assignee_id is not null;

create function kanban_private.sync_auth_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, name)
  values (new.id, new.email, left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger sync_kanban_auth_profile
after insert or update of email on auth.users
for each row execute function kanban_private.sync_auth_profile();

insert into public.users (id, email, name)
select id, email, left(btrim(coalesce(raw_user_meta_data ->> 'name', '')), 120)
from auth.users
on conflict (id) do update set email = excluded.email;

create function kanban_private.add_board_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.board_members (board_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger create_board_owner_membership
after insert on public.boards
for each row execute function kanban_private.add_board_owner();

create function kanban_private.set_card_board()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select columns.board_id into new.board_id
  from public.columns
  where columns.id = new.column_id;
  if new.board_id is null then
    raise exception 'Card column is unavailable' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger set_card_board_before_insert
before insert on public.cards
for each row execute function kanban_private.set_card_board();

-- The caller can check only their own membership. Keeping this helper outside the
-- exposed API schema avoids recursive policies on board_members.
create function kanban_private.has_board_role(target_board_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.board_members
    where board_id = target_board_id
      and user_id = (select auth.uid())
      and role = any (allowed_roles)
  );
$$;

revoke execute on function kanban_private.sync_auth_profile(),
  kanban_private.add_board_owner(), kanban_private.set_card_board(),
  kanban_private.has_board_role(uuid, text[]) from public, anon, authenticated;
grant execute on function kanban_private.has_board_role(uuid, text[]) to authenticated;

alter table public.users enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.columns enable row level security;
alter table public.cards enable row level security;

revoke all on public.users, public.boards, public.board_members, public.columns, public.cards
  from public, anon, authenticated;
grant select on public.users, public.boards, public.board_members, public.columns, public.cards
  to authenticated;
grant update (name) on public.users to authenticated;
grant insert (name), update (name), delete on public.boards to authenticated;
grant insert (board_id, user_id, role), update (role), delete on public.board_members to authenticated;
grant insert (board_id, title, position), update (title, position), delete on public.columns to authenticated;
grant insert (column_id, title, description, assignee_id, due_date, position),
  update (column_id, title, description, assignee_id, due_date, position), delete on public.cards to authenticated;

create policy users_read_self on public.users
for select to authenticated using (id = (select auth.uid()));

create policy users_update_own_name on public.users
for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy boards_read_authorized on public.boards
for select to authenticated using (
  owner_id = (select auth.uid())
  or kanban_private.has_board_role(id, array['editor', 'viewer'])
);

create policy boards_insert_self_owned on public.boards
for insert to authenticated with check (owner_id = (select auth.uid()));

create policy boards_update_owner on public.boards
for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy boards_delete_owner on public.boards
for delete to authenticated using (owner_id = (select auth.uid()));

create policy board_members_read_authorized on public.board_members
for select to authenticated using (
  kanban_private.has_board_role(board_id, array['owner', 'editor', 'viewer'])
);

create policy board_members_insert_by_owner on public.board_members
for insert to authenticated with check (
  role in ('editor', 'viewer') and kanban_private.has_board_role(board_id, array['owner'])
);

create policy board_members_update_by_owner on public.board_members
for update to authenticated
using (role in ('editor', 'viewer') and kanban_private.has_board_role(board_id, array['owner']))
with check (role in ('editor', 'viewer') and kanban_private.has_board_role(board_id, array['owner']));

create policy board_members_delete_by_owner on public.board_members
for delete to authenticated using (
  role in ('editor', 'viewer') and kanban_private.has_board_role(board_id, array['owner'])
);

create policy columns_read_authorized on public.columns
for select to authenticated using (
  kanban_private.has_board_role(board_id, array['owner', 'editor', 'viewer'])
);

create policy columns_insert_owner on public.columns
for insert to authenticated with check (kanban_private.has_board_role(board_id, array['owner']));

create policy columns_update_owner on public.columns
for update to authenticated
using (kanban_private.has_board_role(board_id, array['owner']))
with check (kanban_private.has_board_role(board_id, array['owner']));

create policy columns_delete_owner on public.columns
for delete to authenticated using (kanban_private.has_board_role(board_id, array['owner']));

create policy cards_read_authorized on public.cards
for select to authenticated using (
  kanban_private.has_board_role(board_id, array['owner', 'editor', 'viewer'])
);

create policy cards_insert_editors on public.cards
for insert to authenticated with check (kanban_private.has_board_role(board_id, array['owner', 'editor']));

create policy cards_update_editors on public.cards
for update to authenticated
using (kanban_private.has_board_role(board_id, array['owner', 'editor']))
with check (kanban_private.has_board_role(board_id, array['owner', 'editor']));

create policy cards_delete_editors on public.cards
for delete to authenticated using (kanban_private.has_board_role(board_id, array['owner', 'editor']));

notify pgrst, 'reload schema';
commit;
