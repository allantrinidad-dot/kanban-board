begin;

-- Give older cards distinct positions while retaining their displayed order.
with ordered as (
  select id, (row_number() over (partition by column_id order by position, id) - 1)::integer as position
  from public.cards
)
update public.cards as card
set position = ordered.position
from ordered
where card.id = ordered.id and card.position <> ordered.position;

-- A whole reorder can swap slots within one statement. Check the final slots.
alter table public.cards
  add constraint cards_unique_column_position unique (column_id, position) deferrable initially immediate;

-- The existing form and dropdown share the same transaction lock as dragging.
create or replace function public.save_board_card(
  target_board_id uuid,
  target_column_id uuid,
  card_title text,
  card_description text,
  card_assignee_id uuid,
  card_due_date date,
  target_card_id uuid default null
)
returns public.cards
language plpgsql
security invoker
set search_path = ''
as $$
declare
  existing public.cards;
  saved public.cards;
  next_position integer;
begin
  if not kanban_private.has_board_role(target_board_id, array['owner', 'editor']) then
    raise exception 'Card editing is not permitted' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kanban-card-board:' || target_board_id::text, 0));

  if not exists (
    select 1 from public.columns
    where board_id = target_board_id and id = target_column_id
  ) then
    raise exception 'The destination column is unavailable' using errcode = 'P0002';
  end if;

  if target_card_id is not null then
    select * into existing
    from public.cards
    where id = target_card_id and board_id = target_board_id
    for update;
    if not found then
      raise exception 'The card is unavailable' using errcode = 'P0002';
    end if;
  end if;

  if target_card_id is null or existing.column_id <> target_column_id then
    select coalesce(max(position) + 1, 0) into next_position
    from public.cards
    where column_id = target_column_id;
  else
    next_position := existing.position;
  end if;

  if target_card_id is null then
    insert into public.cards (column_id, title, description, assignee_id, due_date, position)
    values (target_column_id, btrim(card_title), coalesce(card_description, ''), card_assignee_id, card_due_date, next_position)
    returning * into saved;
  else
    update public.cards
    set column_id = target_column_id,
        title = btrim(card_title),
        description = coalesce(card_description, ''),
        assignee_id = card_assignee_id,
        due_date = card_due_date,
        position = next_position
    where id = target_card_id and board_id = target_board_id
    returning * into saved;

    if not found then
      raise exception 'The card is unavailable' using errcode = 'P0002';
    end if;
  end if;

  return saved;
end;
$$;

create function public.move_board_card(
  target_board_id uuid,
  target_card_id uuid,
  source_column_id uuid,
  target_column_id uuid,
  expected_source uuid[],
  expected_target uuid[],
  target_index integer
)
returns table (id uuid, column_id uuid, "position" integer)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  source_order uuid[];
  target_order uuid[];
begin
  if not kanban_private.has_board_role(target_board_id, array['owner', 'editor']) then
    raise exception 'Card editing is not permitted' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kanban-card-board:' || target_board_id::text, 0));

  if not exists (select 1 from public.columns where board_id = target_board_id and columns.id = source_column_id)
     or not exists (select 1 from public.columns where board_id = target_board_id and columns.id = target_column_id) then
    raise exception 'A column is unavailable' using errcode = 'P0002';
  end if;

  -- Protect the snapshotted rows from direct edits or deletion during the update.
  perform 1 from public.cards as card
  where card.board_id = target_board_id and card.column_id in (source_column_id, target_column_id)
  order by card.id for update;

  select coalesce(array_agg(card.id order by card.position, card.id), '{}'::uuid[])
  into source_order
  from public.cards as card
  where card.board_id = target_board_id and card.column_id = source_column_id;

  select coalesce(array_agg(card.id order by card.position, card.id), '{}'::uuid[])
  into target_order
  from public.cards as card
  where card.board_id = target_board_id and card.column_id = target_column_id;

  if source_order is distinct from expected_source
     or target_order is distinct from expected_target
     or array_position(source_order, target_card_id) is null then
    raise exception 'Card order changed. Refresh before moving the card again.' using errcode = '40001';
  end if;

  source_order := array_remove(source_order, target_card_id);
  target_order := array_remove(target_order, target_card_id);

  if target_index is null or target_index < 0 or target_index > cardinality(target_order) then
    raise exception 'The drop position is unavailable' using errcode = '22023';
  end if;

  target_order := coalesce(target_order[1:target_index], '{}'::uuid[])
    || target_card_id
    || coalesce(target_order[target_index + 1:cardinality(target_order)], '{}'::uuid[]);

  return query
  with placements as (
    select item.card_id, source_column_id as destination, (item.ordinal - 1)::integer as next_position
    from unnest(source_order) with ordinality as item(card_id, ordinal)
    where source_column_id <> target_column_id
    union all
    select item.card_id, target_column_id, (item.ordinal - 1)::integer
    from unnest(target_order) with ordinality as item(card_id, ordinal)
  )
  update public.cards as card
  set column_id = placements.destination, position = placements.next_position
  from placements
  where card.id = placements.card_id and card.board_id = target_board_id
  returning card.id, card.column_id, card.position;
end;
$$;

revoke execute on function public.move_board_card(uuid, uuid, uuid, uuid, uuid[], uuid[], integer)
  from public, anon, authenticated;
grant execute on function public.move_board_card(uuid, uuid, uuid, uuid, uuid[], uuid[], integer)
  to authenticated;

notify pgrst, 'reload schema';
commit;
