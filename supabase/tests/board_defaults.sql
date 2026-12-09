-- Run only in a local test database. The failure trigger and fixtures roll back.
begin;

insert into auth.users (id, email, raw_user_meta_data)
values ('bca50000-0000-4000-8000-000000000001', 'board-defaults@example.invalid', '{}');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'bca50000-0000-4000-8000-000000000001', true);

do $$
declare
  new_board_id uuid;
  defaults text[];
  positions integer[];
begin
  insert into public.boards (name) values ('Default columns fixture') returning id into new_board_id;

  select array_agg(title order by position), array_agg(position order by position)
  into defaults, positions
  from public.columns
  where columns.board_id = new_board_id;

  if defaults is distinct from array['To Do', 'In Progress', 'Done']
     or positions is distinct from array[0, 1, 2] then
    raise exception 'Expected three defaults in order';
  end if;
end;
$$;

reset role;

create function pg_temp.reject_done_column()
returns trigger language plpgsql as $$
begin
  if new.title = 'Done' then
    raise exception 'test failure while seeding columns' using errcode = 'PT500';
  end if;
  return new;
end;
$$;

create trigger step5_test_reject_done
before insert on public.columns
for each row execute function pg_temp.reject_done_column();

set local role authenticated;

do $$
begin
  begin
    insert into public.boards (name) values ('Atomic rollback fixture');
    raise exception 'Expected the default-column insert to fail';
  exception when sqlstate 'PT500' then
    null;
  end;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from public.boards where owner_id = 'bca50000-0000-4000-8000-000000000001') <> 1
     or (select count(*) from public.board_members where user_id = 'bca50000-0000-4000-8000-000000000001') <> 1
     or (select count(*) from public.columns
         join public.boards on boards.id = columns.board_id
         where boards.owner_id = 'bca50000-0000-4000-8000-000000000001') <> 3 then
    raise exception 'Failed board insert left partially written data';
  end if;
end;
$$;

rollback;
select 'Default columns and atomic rollback passed' as result;
