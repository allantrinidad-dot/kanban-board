-- Run in a local test database after all migrations. Fixtures roll back.
begin;

insert into auth.users (id, email, raw_user_meta_data)
values
  ('bca70000-0000-4000-8000-000000000001', 'ordering-owner@example.invalid', '{}'),
  ('bca70000-0000-4000-8000-000000000002', 'ordering-member@example.invalid', '{}');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'bca70000-0000-4000-8000-000000000001', true);

do $$
declare
  board uuid;
  source uuid;
  destination uuid;
  member uuid := 'bca70000-0000-4000-8000-000000000002';
  first_card uuid;
  second_card uuid;
  destination_card uuid;
  result uuid[];
begin
  insert into public.boards (name) values ('Ordering fixture') returning id into board;
  select id into source from public.columns where board_id = board and position = 0;
  select id into destination from public.columns where board_id = board and position = 1;
  select id into first_card from public.save_board_card(board, source, 'First', '', null, null);
  select id into second_card from public.save_board_card(board, source, 'Second', '', null, null);
  select id into destination_card from public.save_board_card(board, destination, 'Destination', '', null, null);

  perform public.move_board_card(board, second_card, source, source,
    array[first_card, second_card], array[first_card, second_card], 0);

  select array_agg(id order by position) into result from public.cards where column_id = source;
  if result is distinct from array[second_card, first_card] then
    raise exception 'Within-column reorder failed';
  end if;

  begin
    update public.cards set position = 0 where id = first_card;
    raise exception 'Expected duplicate position to fail';
  exception when unique_violation then
    null;
  end;

  begin
    perform public.move_board_card(board, first_card, source, destination,
      array[first_card, second_card], array[destination_card], 0);
    raise exception 'Expected stale ordering to fail';
  exception when serialization_failure then
    null;
  end;

  insert into public.board_members (board_id, user_id, role) values (board, member, 'editor');
  perform set_config('request.jwt.claim.sub', member::text, true);

  perform public.move_board_card(board, first_card, source, destination,
    array[second_card, first_card], array[destination_card], 0);

  select array_agg(id order by position) into result from public.cards where column_id = destination;
  if result is distinct from array[first_card, destination_card]
     or (select position from public.cards where id = second_card) is distinct from 0 then
    raise exception 'Cross-column move did not save both lists';
  end if;

  perform set_config('request.jwt.claim.sub', 'bca70000-0000-4000-8000-000000000001', true);
  update public.board_members set role = 'viewer' where board_id = board and user_id = member;
  perform set_config('request.jwt.claim.sub', member::text, true);

  begin
    perform public.move_board_card(board, first_card, destination, source,
      array[first_card, destination_card], array[second_card], 0);
    raise exception 'Expected viewer move to fail';
  exception when insufficient_privilege then
    null;
  end;

  select array_agg(id order by position) into result from public.cards where column_id = destination;
  if result is distinct from array[first_card, destination_card] then
    raise exception 'Rejected move changed persisted positions';
  end if;
end;
$$;

reset role;
rollback;
select 'Atomic card ordering, conflicts, and permissions passed' as result;
