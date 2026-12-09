import { supabase } from '../lib/supabase.js'

export const titleLimit = 240
const fields = 'id,column_id,title,description,assignee_id,due_date,position'
const dueDatePattern = /^\d{4}-\d{2}-\d{2}$/
const dueDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})

async function loadCards(boardId, signal) {
  const pageSize = 500
  const cards = []
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('cards').select(fields).eq('board_id', boardId)
      .order('position').order('id').range(offset, offset + pageSize - 1).abortSignal(signal)
    if (error) throw error
    cards.push(...data)
    if (data.length < pageSize) return cards
  }
}

export async function loadBoardTasks(boardId, signal) {
  const [cards, roster] = await Promise.all([
    loadCards(boardId, signal),
    supabase.rpc('card_assignees', { target_board_id: boardId }).abortSignal(signal),
  ])
  if (roster.error) throw roster.error
  return { cards, roster: roster.data }
}

export async function saveTask(boardId, taskId, values) {
  const { data, error } = await supabase.rpc('save_board_card', {
    target_board_id: boardId,
    target_card_id: taskId,
    target_column_id: values.columnId,
    card_title: values.title,
    card_description: values.description,
    card_assignee_id: values.assigneeId,
    card_due_date: values.dueDate,
  }).select(fields).single()
  if (error) throw error
  return data
}

export async function deleteTask(boardId, id) {
  const { error } = await supabase.from('cards').delete().eq('board_id', boardId).eq('id', id)
    .select('id').single()
  if (error) throw error
}

export function assigneeName(member) {
  return member.name.trim() || 'Board member · ' + member.user_id.slice(0, 8)
}

export function formatDueDate(value) {
  const date = new Date(value + 'T00:00:00Z')
  return Number.isNaN(date.valueOf()) ? value : dueDateFormatter.format(date)
}

export function isOverdue(value) {
  if (!value || !dueDatePattern.test(value)) return false
  const today = new Date()
  const localDate = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map(part => String(part).padStart(2, '0')).join('-')
  return value < localDate
}

export async function moveTask(boardId, drag, source, target) {
  const { data, error } = await supabase.rpc('move_board_card', {
    target_board_id: boardId,
    target_card_id: drag.id,
    source_column_id: drag.sourceColumnId,
    target_column_id: drag.columnId,
    expected_source: source,
    expected_target: target,
    target_index: drag.index,
  })
  if (error) throw error
  if (!data?.length) throw new Error('No card positions were saved')
  return data
}
