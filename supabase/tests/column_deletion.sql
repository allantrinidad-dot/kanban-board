-- Run in an isolated test database. Every fixture is rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('bca60000-0000-4000-8000-000000000001', 'column-owner@example.invalid', '{}'),
  ('bca60000-0000-4000-8000-000000000002', 'column-teammate@example.invalid', '{}');

create function pg_temp.check_column_delete(expected text)
returns void language plpgsql as $$
begin
  begin
    perform public.delete_board_column(
      current_setting('column_test.board')::uuid,
      current_setting('column_test.target')::uuid
    );
  exception when others then
    if sqlstate <> expected then raise; end if;
    return;
  end;
  if expected <> '00000' then
    raise exception 'Expected column deletion to fail with %', expected;
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);

do $$
declare
  target_board uuid;
  first_column uuid;
  middle_column uuid;
begin
  insert into public.boards (name) values ('Column deletion fixture') returning id into target_board;
  select id into first_column from public.columns where board_id = target_board and position = 0;
  select id into middle_column from public.columns where board_id = target_board and position = 1;
  insert into public.cards (column_id, title) values (first_column, 'Keep this task');
  perform set_config('column_test.board', target_board::text, true);
  perform set_config('column_test.target', first_column::text, true);
  perform pg_temp.check_column_delete('23503');
  perform set_config('column_test.target', middle_column::text, true);

  begin
    delete from public.columns where id = middle_column;
    raise exception 'Direct column delete unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  insert into public.board_members (board_id, user_id, role)
  values (target_board, 'bca60000-0000-4000-8000-000000000002', 'editor');
end;
$$;

select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000002', true);
select pg_temp.check_column_delete('42501');
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);
update public.board_members set role = 'viewer' where user_id = 'bca60000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000002', true);
select pg_temp.check_column_delete('42501');
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);
delete from public.board_members where user_id = 'bca60000-0000-4000-8000-000000000002';
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000002', true);
select pg_temp.check_column_delete('42501');
set local role anon;
select pg_temp.check_column_delete('42501');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);

select pg_temp.check_column_delete('00000');
select pg_temp.check_column_delete('P0002');

do $$
declare
  target_board uuid := current_setting('column_test.board')::uuid;
begin
  if (select array_agg(position order by position) from public.columns where board_id = target_board)
      is distinct from array[0, 2] then
    raise exception 'Surviving column positions changed';
  end if;

  perform set_config('column_test.target', (select id::text from public.columns
    where board_id = target_board and position = 2), true);
  perform pg_temp.check_column_delete('00000');
  perform set_config('column_test.target', (select id::text from public.columns
    where board_id = target_board), true);
  perform pg_temp.check_column_delete('PT409');

  if (select count(*) from public.cards where board_id = target_board and title = 'Keep this task') <> 1 then
    raise exception 'The task was lost';
  end if;

  delete from public.boards where id = target_board;
end;
$$;

reset role;
do $$
begin
  if exists (select 1 from public.cards where board_id = current_setting('column_test.board')::uuid) then
    raise exception 'Board deletion stopped cascading to its tasks';
  end if;
end;
$$;

rollback;
select 'Column deletion permissions, task protection, ordering, and board cascade passed' as result;
