import { supabase } from '../lib/supabase.js'

export const boardNameLimit = 120
const boardFields = 'id,name,owner_id'
const columnFields = 'id,title,position'

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function loadBoards(signal) {
  return unwrap(await supabase.from('boards').select(boardFields).order('name').order('id').abortSignal(signal))
}

export async function loadBoard(id, userId, signal) {
  return unwrap(await supabase.from('boards')
    .select(boardFields + ',columns(' + columnFields + '),board_members(role)')
    .eq('id', id)
    .eq('board_members.user_id', userId)
    .order('position', { referencedTable: 'columns' })
    .order('id', { referencedTable: 'columns' })
    .abortSignal(signal)
    .maybeSingle())
}

export async function createBoard(name) {
  return unwrap(await supabase.from('boards').insert({ name }).select(boardFields).single())
}

export async function renameBoard(id, name) {
  return unwrap(await supabase.from('boards').update({ name }).eq('id', id).select(boardFields).single())
}

export async function deleteBoard(id) {
  unwrap(await supabase.from('boards').delete().eq('id', id).select('id').single())
}

export async function createColumn(boardId, title, position) {
  return unwrap(await supabase.from('columns')
    .insert({ board_id: boardId, title, position })
    .select(columnFields)
    .single())
}

export async function renameColumn(boardId, columnId, title) {
  return unwrap(await supabase.from('columns')
    .update({ title })
    .eq('board_id', boardId)
    .eq('id', columnId)
    .select(columnFields)
    .single())
}

export async function deleteColumn(boardId, columnId) {
  unwrap(await supabase.rpc('delete_board_column', {
    target_board_id: boardId,
    target_column_id: columnId,
  }))
}
