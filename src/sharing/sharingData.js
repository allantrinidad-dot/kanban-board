import { supabase } from '../lib/supabase.js'

function unwrap({ data, error }) {
  if (error) throw error
  return data
}

export async function loadSharing(boardId, signal) {
  const [members, names, invitations] = await Promise.all([
    supabase.from('board_members').select('user_id,role').eq('board_id', boardId).abortSignal(signal),
    supabase.rpc('card_assignees', { target_board_id: boardId }).abortSignal(signal),
    supabase.rpc('list_board_invitations', { target_board_id: boardId }).abortSignal(signal),
  ])
  const roles = new Map(unwrap(members).map(member => [member.user_id, member.role]))
  const roster = unwrap(names).filter(member => roles.has(member.user_id))
    .map(member => ({ ...member, role: roles.get(member.user_id) }))
    .sort((left, right) => Number(right.role === 'owner') - Number(left.role === 'owner') || left.name.localeCompare(right.name))
  return { roster, invitations: unwrap(invitations) }
}

export async function createInvitation(boardId, email, role) {
  return unwrap(await supabase.rpc('create_board_invitation', {
    target_board_id: boardId, invited_email: email, invited_role: role,
  }).single())
}

export async function revokeInvitation(boardId, invitationId) {
  unwrap(await supabase.rpc('revoke_board_invitation', {
    target_board_id: boardId, invitation_id: invitationId,
  }))
}

export async function acceptInvitation(token) {
  return unwrap(await supabase.rpc('accept_board_invitation', { invitation_token: token }))
}

export async function changeMember(boardId, member, role) {
  const rows = supabase.from('board_members')
  const query = role ? rows.update({ role }) : rows.delete()
  unwrap(await query.eq('board_id', boardId).eq('user_id', member.user_id).eq('role', member.role)
    .select('user_id').single())
}

export function roleLabel(role) {
  return role === 'owner' ? 'Owner' : role === 'editor' ? 'Editor' : 'Viewer'
}
