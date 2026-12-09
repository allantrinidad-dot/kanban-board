begin;

-- A board roster exposes display names without widening profile or email access.
create function kanban_private.card_assignees(target_board_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select members.user_id, profiles.name
  from public.board_members as members
  join public.users as profiles on profiles.id = members.user_id
  where members.board_id = target_board_id
    and kanban_private.has_board_role(target_board_id, array['owner', 'editor', 'viewer'])
  order by profiles.name, members.user_id;
$$;

create function public.card_assignees(target_board_id uuid)
returns table (user_id uuid, name text)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from kanban_private.card_assignees(target_board_id);
$$;

revoke execute on function kanban_private.card_assignees(uuid),
  public.card_assignees(uuid) from public, anon, authenticated;
grant execute on function kanban_private.card_assignees(uuid),
  public.card_assignees(uuid) to authenticated;

create function public.save_board_card(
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
    -- Serialize appends to the same destination across application sessions.
    perform pg_advisory_xact_lock(hashtextextended('kanban-card-column:' || target_column_id::text, 0));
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

revoke execute on function public.save_board_card(uuid, uuid, text, text, uuid, date, uuid)
  from public, anon, authenticated;
grant execute on function public.save_board_card(uuid, uuid, text, text, uuid, date, uuid)
  to authenticated;

notify pgrst, 'reload schema';
commit;
