begin;

-- Board deletion still removes its cards. Deleting a column alone cannot
-- cascade to cards, even when another request is adding or moving a card.
alter table public.cards
  drop constraint cards_board_id_column_id_fkey,
  add constraint cards_board_id_fkey
    foreign key (board_id) references public.boards (id) on delete cascade,
  add constraint cards_board_id_column_id_fkey
    foreign key (board_id, column_id) references public.columns (board_id, id);

revoke delete on public.columns from public, anon, authenticated;

create function public.delete_board_column(target_board_id uuid, target_column_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not kanban_private.has_board_role(target_board_id, array['owner']) then
    raise exception 'Only the board owner can delete columns' using errcode = '42501';
  end if;

  -- Serialize with other column deletions and existing card save/move functions.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('kanban-card-board:' || target_board_id::text, 0)
  );

  perform 1 from public.columns
  where board_id = target_board_id and id = target_column_id
  for update;
  if not found then
    raise exception 'The column is unavailable' using errcode = 'P0002';
  end if;

  if not exists (
    select 1 from public.columns where board_id = target_board_id and id <> target_column_id
  ) then
    raise exception 'A board must keep at least one column' using errcode = 'PT409';
  end if;

  if exists (
    select 1 from public.cards where board_id = target_board_id and column_id = target_column_id
  ) then
    raise exception 'Move or remove all tasks before deleting this column' using errcode = '23503';
  end if;

  delete from public.columns where board_id = target_board_id and id = target_column_id;
end;
$$;

revoke execute on function public.delete_board_column(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_board_column(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
