export const invitationPath = '/invite'
const storageKey = 'kanban-board-invitation'
const tokenFormat = /^[0-9a-f]{64}$/
let currentTabToken = ''

export function captureInvitationLink() {
  if (window.location.pathname !== invitationPath || !window.location.hash) return
  const token = window.location.hash.slice(1)
  window.history.replaceState(null, '', invitationPath)
  clearInvitation()
  if (!tokenFormat.test(token)) return

  currentTabToken = token
  try {
    sessionStorage.setItem(storageKey, token)
  } catch {
    // The link still works for an already signed-in recipient in this tab.
  }
}

export function pendingInvitation() {
  if (currentTabToken) return currentTabToken
  try {
    const token = sessionStorage.getItem(storageKey)
    return tokenFormat.test(token ?? '') ? token : ''
  } catch {
    return ''
  }
}

export function clearInvitation() {
  currentTabToken = ''
  try {
    sessionStorage.removeItem(storageKey)
  } catch {
    // The tab may have browser storage disabled.
  }
}

export function boardInvitationLink(token) {
  return new URL(invitationPath + '#' + token, window.location.origin).href
}
