-- Run as postgres in a local test database. Fixtures are rolled back.
begin;

insert into auth.users (id, email, raw_user_meta_data)
values
  ('bca60000-0000-4000-8000-000000000001', 'card-owner@example.invalid', '{"name":"Card owner"}'),
  ('bca60000-0000-4000-8000-000000000002', 'card-member@example.invalid', '{"name":"Card member"}');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);

with saved as (insert into public.boards (name) values ('Card workflow fixture') returning id)
select set_config('kanban_test.card_board', id::text, true) from saved;

do $$
declare
  target_board uuid := current_setting('kanban_test.card_board')::uuid;
  source_column uuid;
  destination_column uuid;
  member_id uuid := 'bca60000-0000-4000-8000-000000000002';
  first_card public.cards;
  saved public.cards;
begin
  select id into source_column from public.columns where board_id = target_board and position = 0;
  select id into destination_column from public.columns where board_id = target_board and position = 1;

  begin
    perform public.save_board_card(target_board, source_column, 'Invalid assignment', '', member_id, null);
    raise exception 'Expected nonmember assignment to fail';
  exception when foreign_key_violation then
    null;
  end;

  insert into public.board_members (board_id, user_id, role) values (target_board, member_id, 'editor');

  select * into first_card
  from public.save_board_card(target_board, source_column, ' First card ', 'Description', member_id, date '2027-01-02');
  perform public.save_board_card(target_board, destination_column, 'Existing card', '', null, null);
  if first_card.title is distinct from 'First card' or first_card.position is distinct from 0 then
    raise exception 'The card was not saved in its initial position';
  end if;

  perform set_config('request.jwt.claim.sub', member_id::text, true);
  select * into saved
  from public.save_board_card(target_board, destination_column, 'Moved card', 'Description', member_id, date '2027-01-02', first_card.id);

  if saved.position is distinct from 1 or saved.column_id is distinct from destination_column
     or saved.assignee_id is distinct from member_id or saved.due_date is distinct from date '2027-01-02' then
    raise exception 'Editor move did not append the card with its metadata';
  end if;

  if (select count(*) from public.card_assignees(target_board)) <> 2
     or exists (select 1 from public.users where name = 'Card owner') then
    raise exception 'Roster access changed profile privacy';
  end if;

  perform set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);
  update public.board_members set role = 'viewer' where board_id = target_board and user_id = member_id;
  perform set_config('request.jwt.claim.sub', member_id::text, true);

  begin
    perform public.save_board_card(target_board, destination_column, 'Forbidden', '', null, null, first_card.id);
    raise exception 'Expected viewer write to fail';
  exception when insufficient_privilege then
    null;
  end;

  if (select count(*) from public.cards where id = first_card.id) <> 1 then
    raise exception 'Viewer could not read an authorized card';
  end if;

  perform set_config('request.jwt.claim.sub', 'bca60000-0000-4000-8000-000000000001', true);
  delete from public.board_members where board_id = target_board and user_id = member_id;
  if (select assignee_id from public.cards where id = first_card.id) is not null then
    raise exception 'Revoked membership left a stale assignment';
  end if;

  perform set_config('request.jwt.claim.sub', member_id::text, true);
  if exists (select 1 from public.cards where id = first_card.id)
     or exists (select 1 from public.card_assignees(target_board)) then
    raise exception 'Former member retained card or roster visibility';
  end if;
end;
$$;

reset role;
rollback;
select 'Card save, movement, assignment, and privacy passed' as result;
