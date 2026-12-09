begin;

create function kanban_private.seed_default_board_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.columns (board_id, title, position)
  values (new.id, 'To Do', 0),
         (new.id, 'In Progress', 1),
         (new.id, 'Done', 2);
  return new;
end;
$$;

revoke execute on function kanban_private.seed_default_board_columns()
  from public, anon, authenticated;

-- PostgreSQL runs triggers of the same kind in name order. The existing
-- create_board_owner_membership trigger must run first so column RLS allows the insert.
create trigger seed_default_board_columns
after insert on public.boards
for each row execute function kanban_private.seed_default_board_columns();

commit;
