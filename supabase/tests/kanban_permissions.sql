-- Run the whole file together as postgres. Persistence fixtures are committed, read in a new transaction, then removed.
begin;

insert into auth.users (id, email, raw_user_meta_data)
values
  ('bca10000-0000-4000-8000-000000000001', 'kanban-owner@example.invalid', '{"name":"Owner fixture"}'),
  ('bca10000-0000-4000-8000-000000000002', 'kanban-teammate@example.invalid', '{"name":"Teammate fixture"}');

update auth.users set email = 'kanban-updated@example.invalid'
where id = 'bca10000-0000-4000-8000-000000000001';

create function pg_temp.expect_rows(statement text, expected bigint)
returns void language plpgsql as $$
declare
  actual bigint;
begin
  execute statement;
  get diagnostics actual = row_count;
  if actual <> expected then
    raise exception 'Expected % rows, got % for %', expected, actual, statement;
  end if;
end;
$$;

create function pg_temp.expect_error(statement text, expected_state text)
returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate <> expected_state then raise; end if;
    return;
  end;
  raise exception 'Expected SQLSTATE % for %', expected_state, statement;
end;
$$;

create function pg_temp.use_account(test_user uuid)
returns void language sql as $$
  select set_config('request.jwt.claim.sub', test_user::text, true);
  select set_config('request.jwt.claims', json_build_object('sub', test_user, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.use_account('bca10000-0000-4000-8000-000000000001');

select pg_temp.expect_rows($q$select id from public.users
  where email = 'kanban-updated@example.invalid' and name = 'Owner fixture'$q$, 1);
select pg_temp.expect_rows($q$select id from public.users
  where email = 'kanban-teammate@example.invalid'$q$, 0);
select pg_temp.expect_rows($q$update public.users set name = 'Updated fixture'
  where id = auth.uid()$q$, 1);
select pg_temp.expect_error($q$update public.users set email = 'changed@example.invalid'
  where id = auth.uid()$q$, '42501');

with saved as (insert into public.boards (name) values ('Permission fixture board') returning id)
select set_config('kanban_test.board', id::text, true) from saved;

select pg_temp.expect_rows($q$select id from public.boards where id = current_setting('kanban_test.board')::uuid$q$, 1);
select pg_temp.expect_rows($q$select user_id from public.board_members
  where board_id = current_setting('kanban_test.board')::uuid and user_id = auth.uid() and role = 'owner'$q$, 1);
select pg_temp.expect_rows($q$update public.board_members set role = 'editor'
  where board_id = current_setting('kanban_test.board')::uuid and user_id = auth.uid()$q$, 0);
select pg_temp.expect_rows($q$delete from public.board_members
  where board_id = current_setting('kanban_test.board')::uuid and user_id = auth.uid()$q$, 0);
select pg_temp.expect_error($q$update public.boards set owner_id = 'bca10000-0000-4000-8000-000000000002'
  where id = current_setting('kanban_test.board')::uuid$q$, '42501');

with saved as (
  insert into public.columns (board_id, title, position)
  values (current_setting('kanban_test.board')::uuid, 'Backlog', 3) returning id
)
select set_config('kanban_test.column', id::text, true) from saved;

with saved as (
  insert into public.columns (board_id, title, position)
  values (current_setting('kanban_test.board')::uuid, 'In progress', 7) returning id
)
select set_config('kanban_test.next_column', id::text, true) from saved;

with saved as (
  insert into public.cards (column_id, title, assignee_id, due_date, position)
  values (current_setting('kanban_test.column')::uuid, 'Permission fixture card', auth.uid(), date '2027-01-01', 5)
  returning id
)
select set_config('kanban_test.card', id::text, true) from saved;

select pg_temp.expect_error($q$update public.cards set position = -1
  where id = current_setting('kanban_test.card')::uuid$q$, '23514');
select pg_temp.expect_error($q$update public.cards set assignee_id = 'bca10000-0000-4000-8000-000000000002'
  where id = current_setting('kanban_test.card')::uuid$q$, '23503');

select pg_temp.use_account('bca10000-0000-4000-8000-000000000002');
select pg_temp.expect_rows($q$select id from public.boards where id = current_setting('kanban_test.board')::uuid$q$, 0);
select pg_temp.expect_rows($q$select id from public.columns where id = current_setting('kanban_test.column')::uuid$q$, 0);
select pg_temp.expect_rows($q$select id from public.cards where id = current_setting('kanban_test.card')::uuid$q$, 0);
select pg_temp.expect_rows($q$update public.cards set position = 8
  where id = current_setting('kanban_test.card')::uuid$q$, 0);
select pg_temp.expect_rows($q$delete from public.boards where id = current_setting('kanban_test.board')::uuid$q$, 0);
select pg_temp.expect_error($q$insert into public.board_members (board_id, user_id, role)
  values (current_setting('kanban_test.board')::uuid, auth.uid(), 'editor')$q$, '42501');

with saved as (insert into public.boards (name) values ('Other fixture board') returning id)
select set_config('kanban_test.other_board', id::text, true) from saved;
with saved as (
  insert into public.columns (board_id, title)
  values (current_setting('kanban_test.other_board')::uuid, 'Other board column') returning id
)
select set_config('kanban_test.other_column', id::text, true) from saved;

select pg_temp.use_account('bca10000-0000-4000-8000-000000000001');
select pg_temp.expect_error($q$insert into public.board_members (board_id, user_id, role)
  values (current_setting('kanban_test.board')::uuid, 'bca10000-0000-4000-8000-000000000002', 'owner')$q$, '42501');
insert into public.board_members (board_id, user_id, role)
values (current_setting('kanban_test.board')::uuid, 'bca10000-0000-4000-8000-000000000002', 'viewer');

select pg_temp.use_account('bca10000-0000-4000-8000-000000000002');
select pg_temp.expect_rows($q$select id from public.boards where id = current_setting('kanban_test.board')::uuid$q$, 1);
select pg_temp.expect_rows($q$select id from public.cards where id = current_setting('kanban_test.card')::uuid$q$, 1);
select pg_temp.expect_rows($q$update public.cards set position = 8
  where id = current_setting('kanban_test.card')::uuid$q$, 0);
select pg_temp.expect_rows($q$delete from public.cards where id = current_setting('kanban_test.card')::uuid$q$, 0);
select pg_temp.expect_rows($q$update public.board_members set role = 'editor'
  where board_id = current_setting('kanban_test.board')::uuid and user_id = auth.uid()$q$, 0);

select pg_temp.use_account('bca10000-0000-4000-8000-000000000001');
select pg_temp.expect_error($q$update public.board_members set role = 'owner'
  where board_id = current_setting('kanban_test.board')::uuid
    and user_id = 'bca10000-0000-4000-8000-000000000002'$q$, '42501');
update public.board_members set role = 'editor'
where board_id = current_setting('kanban_test.board')::uuid
  and user_id = 'bca10000-0000-4000-8000-000000000002';

select pg_temp.use_account('bca10000-0000-4000-8000-000000000002');
select pg_temp.expect_rows($q$update public.cards
  set column_id = current_setting('kanban_test.next_column')::uuid, position = 9, assignee_id = auth.uid()
  where id = current_setting('kanban_test.card')::uuid$q$, 1);
select pg_temp.expect_error($q$update public.cards set column_id = current_setting('kanban_test.other_column')::uuid
  where id = current_setting('kanban_test.card')::uuid$q$, '23503');
select pg_temp.expect_rows($q$update public.columns set position = 4
  where id = current_setting('kanban_test.next_column')::uuid$q$, 0);
select pg_temp.expect_error($q$select public.delete_board_column(
  current_setting('kanban_test.board')::uuid, current_setting('kanban_test.next_column')::uuid)$q$, '42501');

select pg_temp.use_account('bca10000-0000-4000-8000-000000000001');
select pg_temp.expect_rows($q$select id from public.cards
  where id = current_setting('kanban_test.card')::uuid
    and column_id = current_setting('kanban_test.next_column')::uuid
    and position = 9 and due_date = date '2027-01-01'
    and assignee_id = 'bca10000-0000-4000-8000-000000000002'$q$, 1);
select pg_temp.expect_rows($q$delete from public.board_members
  where board_id = current_setting('kanban_test.board')::uuid
    and user_id = 'bca10000-0000-4000-8000-000000000002'$q$, 1);
select pg_temp.expect_rows($q$select id from public.cards
  where id = current_setting('kanban_test.card')::uuid and assignee_id is null$q$, 1);
select pg_temp.expect_rows($q$select id from public.columns
  where id = current_setting('kanban_test.next_column')::uuid and position = 7$q$, 1);

select pg_temp.use_account('bca10000-0000-4000-8000-000000000002');
select pg_temp.expect_rows($q$select id from public.cards where id = current_setting('kanban_test.card')::uuid$q$, 0);

select pg_temp.use_account('bca10000-0000-4000-8000-000000000001');
select pg_temp.expect_rows($q$delete from public.boards
  where id = current_setting('kanban_test.board')::uuid$q$, 1);

reset role;
select pg_temp.expect_rows($q$select id from public.cards
  where id = current_setting('kanban_test.card')::uuid$q$, 0);
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select pg_temp.expect_error($q$select id from public.users$q$, '42501');
select pg_temp.expect_error($q$select id from public.boards$q$, '42501');
select pg_temp.expect_error($q$select board_id from public.board_members$q$, '42501');
select pg_temp.expect_error($q$select id from public.columns$q$, '42501');
select pg_temp.expect_error($q$select id from public.cards$q$, '42501');

-- Commit one card and read it as the second account in a new transaction.
reset role;
set local role authenticated;
select pg_temp.use_account('bca10000-0000-4000-8000-000000000001');

with saved as (insert into public.boards (name) values ('Kanban persistence fixture') returning id)
select set_config('kanban_test.persistence_board', id::text, true) from saved;

insert into public.board_members (board_id, user_id, role)
values (current_setting('kanban_test.persistence_board')::uuid, 'bca10000-0000-4000-8000-000000000002', 'viewer');

with saved as (
  insert into public.columns (board_id, title, position)
  values (current_setting('kanban_test.persistence_board')::uuid, 'Saved column', 6)
  returning id
)
insert into public.cards (column_id, title, position, assignee_id)
select id, 'Saved card', 9, auth.uid() from saved;

commit;

begin;
create temporary table kanban_test_result (persisted boolean not null);
grant insert on kanban_test_result to authenticated;
set local role authenticated;
select pg_temp.use_account('bca10000-0000-4000-8000-000000000002');

insert into pg_temp.kanban_test_result
select count(*) = 1
from public.boards
join public.columns on columns.board_id = boards.id
join public.cards on cards.column_id = columns.id
where boards.owner_id = 'bca10000-0000-4000-8000-000000000001'
  and boards.name = 'Kanban persistence fixture'
  and columns.title = 'Saved column' and columns.position = 6
  and cards.title = 'Saved card' and cards.position = 9
  and cards.assignee_id = 'bca10000-0000-4000-8000-000000000001';

reset role;
delete from auth.users
where id in ('bca10000-0000-4000-8000-000000000001', 'bca10000-0000-4000-8000-000000000002')
  and email in ('kanban-updated@example.invalid', 'kanban-teammate@example.invalid');
commit;

select case when persisted then 'Kanban permissions and persistence passed'
  else 'Kanban permissions passed, but persistence verification failed' end as result
from pg_temp.kanban_test_result;
